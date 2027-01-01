"use client";

import {
  AmbientLight,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  MathUtils,
  Vector3,
  type Camera,
  type ColorRepresentation,
  type Scene,
} from "three";
import { installColumn } from "./atmosphere/aerial";
import { createRadiance, reflectedDirection, weatherResponse } from "./atmosphere/radiance";
import { createSky } from "./atmosphere/sky";
import { shadowSizeFor, type WorldQuality } from "./quality";

interface AtmosphereStyle {
  /** World-space direction from the subject toward the sun. */
  sunDirection: readonly [number, number, number];
  sunColor: ColorRepresentation;
  sunIntensity: number;
  skyColor: ColorRepresentation;
  horizonColor: ColorRepresentation;
  cloudColor: ColorRepresentation;
  /** Fraction of sky covered, from clear (0) to solid (1). */
  cloudCover: number;
  fillColor: ColorRepresentation;
  fillIntensity: number;
  groundColor: ColorRepresentation;
  /** Inverse metres, exponential squared falloff. */
  fogDensity: number;
  /** Half-width in metres of the moving shadow camera. */
  shadowRadius: number;
}

export const atmospherePresets = {
  day: {
    sunDirection: [0.56, 0.8, 0.34], sunColor: 0xfff1d9, sunIntensity: 3.2,
    skyColor: 0x357fb6, horizonColor: 0xc0dcee, cloudColor: 0xfffcf4, cloudCover: 0.33,
    fillColor: 0xc8dfff, fillIntensity: 1.25, groundColor: 0xc0ad92,
    fogDensity: 0.0021, shadowRadius: 24,
  },
  crown: {
    // Raking light across the west arcade and brass joints. Cover the full stepping span.
    sunDirection: [60, 78, 39], sunColor: 0xffe6c8, sunIntensity: 3.82,
    skyColor: 0x147fa9, horizonColor: 0xcfe3e7, cloudColor: 0xfff7e9, cloudCover: 0.21,
    fillColor: 0x7891bc, fillIntensity: 1.04, groundColor: 0xe2c8b6,
    fogDensity: 0.00335, shadowRadius: 64,
  },
  whiteout: {
    // The last warm light skims the left ridge. Keep snow in open shade blue under the lamps.
    sunDirection: [-0.48, 0.22, -0.85], sunColor: 0xffad76, sunIntensity: 1.05,
    skyColor: 0x233a60, horizonColor: 0x687fa1, cloudColor: 0x6685b3, cloudCover: 0.81,
    fillColor: 0xabc4ff, fillIntensity: 1.12, groundColor: 0xd2bbcc,
    fogDensity: 0.00135, shadowRadius: 46,
  },
  dusk: {
    sunDirection: [0.42, 0.12, -0.9], sunColor: 0xff9562, sunIntensity: 1.8,
    skyColor: 0x292f59, horizonColor: 0xc099a1, cloudColor: 0x947594, cloudCover: 0.4,
    fillColor: 0x9bb5f7, fillIntensity: 0.95, groundColor: 0xab7a76,
    fogDensity: 0.0028, shadowRadius: 25,
  },
  overcast: {
    sunDirection: [-0.34, 0.67, -0.64], sunColor: 0xfff2e0, sunIntensity: 0.83,
    skyColor: 0x6e8396, horizonColor: 0xb1bfca, cloudColor: 0xc3cdd4, cloudCover: 0.96,
    fillColor: 0xd3e6ff, fillIntensity: 1.87, groundColor: 0x96999a,
    fogDensity: 0.0036, shadowRadius: 32,
  },
} as const satisfies Record<string, AtmosphereStyle>;

export interface AtmosphereOptions extends Partial<AtmosphereStyle> {
  preset?: keyof typeof atmospherePresets;
  /** Mutable world-space position, read after the title interpolates its hero. */
  focus?: Vector3;
  sky?: boolean;
  lights?: boolean;
  fog?: boolean;
  shadows?: boolean;
  /** Provide indirect reflections for PBR surfaces when adding sky and lights. */
  environment?: boolean;
  /** Allow a separate reflection probe when a title supplies its own visible sky. */
  reflectionProbe?: boolean;
  /** Light returned from the sunlit side of the valley, relative to sky fill. Zero disables it. */
  bounceRatio?: number;
}

export interface Atmosphere {
  /** Only the additions owned by this atmosphere. Titles can animate these on their own clock. */
  readonly sun: DirectionalLight | null;
  readonly fill: HemisphereLight | null;
  readonly fog: FogExp2 | null;
  setCloudCover(amount: number): void;
  setQuality(tier: WorldQuality): void;
  update(camera: Camera, seconds: number): void;
  dispose(): void;
}

const active = new WeakMap<Scene, Atmosphere>();

export function hasAtmosphere(scene: Scene): boolean {
  return active.has(scene);
}

function hasGlobalLighting(scene: Scene) {
  let authored = false;
  scene.traverse((node) => {
    if (node instanceof HemisphereLight || node instanceof AmbientLight || node instanceof DirectionalLight) {
      authored = true;
    }
  });
  return authored;
}

/** Grazing light from the opposite, sunlit side. World anchored so a cut or shoulder
 * change cannot rotate the highlights. Follow the title's indoor and weather fades. */
function horizonBounce(scene: Scene, fill: HemisphereLight, direction: Vector3, ratio: number, horizon: Color) {
  if (!(ratio > 0)) return null;
  const bounce = new DirectionalLight(fill.color, fill.intensity * ratio);
  bounce.name = "World reflected light";
  bounce.position.copy(direction);
  bounce.color.lerp(fill.groundColor, .38).lerp(horizon, .59);
  scene.add(bounce, bounce.target);
  return {
    update() {
      bounce.intensity = fill.intensity * ratio;
    },
    dispose() {
      bounce.target.removeFromParent();
      bounce.removeFromParent();
      bounce.dispose();
    },
  };
}

/** Snap the orthographic window in light space, including depth for shallow angles. */
function trackSun(sun: DirectionalLight, direction: Vector3, radius: number, focus?: Vector3) {
  const { shadow, target } = sun;
  const distance = Math.max(85, 3 * radius);
  const lens = shadow.camera;
  lens.left = lens.bottom = -radius;
  lens.right = lens.top = radius;
  lens.near = 0.5;
  lens.far = distance * 2;
  lens.updateProjectionMatrix();
  if (Math.abs(direction.y) > 0.999) lens.up.set(0, 0, 1);
  const right = new Vector3().crossVectors(lens.up, direction).normalize();
  const up = new Vector3().crossVectors(direction, right);
  const forward = new Vector3();
  const centre = target.position;
  sun.position.copy(direction).multiplyScalar(distance);

  return {
    resize(size: number) {
      if (sun.castShadow === (size > 0) && (!size || shadow.mapSize.x === size)) return;
      // Three only allocates a new shadow render target when map is null.
      shadow.dispose();
      shadow.map = shadow.mapPass = null;
      sun.castShadow = size > 0;
      if (size) {
        shadow.mapSize.set(size, size);
        // Hardware PCF already interpolates neighbouring depth values. Keep its
        // extra disk tight in world units, especially on a broad crossing.
        const pitch = 2 * radius / size;
        shadow.normalBias = MathUtils.clamp(.24 * pitch, .004, .023);
        shadow.bias = -MathUtils.clamp(.055 * pitch, .0018, .004) / (lens.far - lens.near);
        shadow.radius = MathUtils.clamp(.032 / pitch, .42, 1.05);
        shadow.needsUpdate = true;
      }
    },
    update(camera: Camera) {
      if (!sun.castShadow) return;
      if (focus) {
        centre.copy(focus);
      } else {
        camera.getWorldDirection(forward);
        centre.setFromMatrixPosition(camera.matrixWorld).addScaledVector(forward, radius * 0.36);
      }
      const pitch = 2 * radius / shadow.mapSize.x;
      const x = centre.dot(right);
      const y = centre.dot(up);
      const z = centre.dot(direction);
      centre.addScaledVector(right, Math.round(x / pitch) * pitch - x);
      centre.addScaledVector(up, Math.round(y / pitch) * pitch - y);
      centre.addScaledVector(direction, Math.round(z / pitch) * pitch - z);
      sun.position.copy(centre).addScaledVector(direction, distance);
    },
  };
}

/** One rig per scene. Never replace authored global lights, fog, environment or background. */
export function createAtmosphere(scene: Scene, options: AtmosphereOptions = {}): Atmosphere {
  const current = active.get(scene);
  if (current) return current;

  const base = atmospherePresets[options.preset ?? "day"];
  const direction = new Vector3().fromArray(options.sunDirection ?? base.sunDirection);
  if (!(direction.lengthSq() > 0)) direction.fromArray(base.sunDirection);
  direction.normalize();
  const radiance = {
    direction,
    sunColor: new Color(options.sunColor ?? base.sunColor),
    sunIntensity: options.sunIntensity ?? base.sunIntensity,
    skyColor: new Color(options.skyColor ?? base.skyColor),
    horizonColor: scene.fog?.color ?? new Color(options.horizonColor ?? base.horizonColor),
    groundColor: new Color(options.groundColor ?? base.groundColor),
    cloudColor: new Color(options.cloudColor ?? base.cloudColor),
    cloudCover: MathUtils.clamp(options.cloudCover ?? base.cloudCover, 0, 1),
  };
  const fog = !scene.fog && options.fog !== false
    ? new FogExp2(radiance.horizonColor, options.fogDensity ?? base.fogDensity)
    : null;
  if (fog) {
    scene.fog = fog;
    radiance.horizonColor = fog.color;
  }
  const sky = !scene.background && options.sky !== false ? createSky(scene, radiance) : null;
  const addLights = options.lights !== false && !hasGlobalLighting(scene);
  const sun = addLights ? new DirectionalLight(radiance.sunColor, radiance.sunIntensity) : null;
  const fill = addLights
    ? new HemisphereLight(options.fillColor ?? base.fillColor, radiance.groundColor, options.fillIntensity ?? base.fillIntensity)
    : null;
  if (sun && fill) {
    sun.name = "World sun";
    fill.name = "World diffuse sky";
    scene.add(sun, sun.target, fill);
  }
  const tracker = sun
    ? trackSun(sun, direction, MathUtils.clamp(options.shadowRadius ?? base.shadowRadius, 0.5, 150), options.focus)
    : null;
  const probe = options.reflectionProbe ?? Boolean(sky);
  const basin = options.preset === "crown" || options.preset === "whiteout" ? options.preset : "open";
  const removeColumn = fog && sun && basin !== "open"
    ? installColumn(scene, { fog, sun, direction, zenith: radiance.skyColor })
    : null;
  const ratio = options.bounceRatio ?? (basin === "crown" ? 1.46 : basin === "whiteout" ? .77 : 0);
  const bounce = fill && Math.abs(direction.y) < .999
    ? horizonBounce(scene, fill, reflectedDirection(direction, basin), ratio, radiance.horizonColor)
    : null;
  const environment = addLights && probe && !scene.environment && options.environment !== false
    ? createRadiance(radiance, basin)
    : null;
  if (environment) scene.environment = environment;
  const weather = environment && sun && fill && basin !== "open"
    ? weatherResponse(scene, environment, sun, fill)
    : null;
  let disposed = false;
  const air: Atmosphere = {
    sun, fill, fog,
    setCloudCover(amount) {
      if (!disposed) sky?.setCloudCover(MathUtils.clamp(amount, 0, 1));
    },
    setQuality(tier) {
      if (disposed) return;
      sky?.setDetail(tier === "high" ? 2 : tier === "balanced" ? 1 : 0);
      tracker?.resize(options.shadows === false ? 0 : shadowSizeFor(tier));
    },
    update(camera, seconds) {
      if (disposed) return;
      sky?.update(seconds);
      tracker?.update(camera);
      bounce?.update();
      weather?.update();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active.delete(scene);
      removeColumn?.();
      weather?.release();
      sky?.dispose();
      bounce?.dispose();
      sun?.target.removeFromParent();
      sun?.removeFromParent();
      sun?.dispose();
      fill?.removeFromParent();
      fill?.dispose();
      if (fog && scene.fog === fog) scene.fog = null;
      if (environment && scene.environment === environment) scene.environment = null;
      environment?.dispose();
    },
  };
  air.setQuality("high");
  active.set(scene, air);
  return air;
}
