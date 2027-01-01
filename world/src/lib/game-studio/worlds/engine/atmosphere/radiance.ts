"use client";

import {
  Color, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType,
  LinearFilter, LinearSRGBColorSpace, MathUtils, RepeatWrapping, RGBAFormat, Vector3,
  type DirectionalLight, type HemisphereLight, type Scene,
} from "three";
import type { SkyLight } from "./sky";

type Basin = "crown" | "whiteout" | "open";

// Angular profiles describe how much of the luminous sky reaches a surface.
// These values are only for reflected light. The camera never sees this map.
const basins = {
  crown:    { height: 0.085, variation: 0.043, sky: 0.16, ground: 0.16, rim: 3.9, aperture: 1.81 },
  whiteout: { height: 0.24,  variation: 0.123, sky: 0.41, ground: 0.26, rim: 4.5, aperture: 2.68 },
  open:     { height: 0.048, variation: 0.028, sky: 0.45, ground: 0.16, rim: 0.65, aperture: Math.PI },
};

const gaussian = (x: number) => Math.exp(-x * x);

/** Direction of the sunlit basin wall. Use the same aperture for the indirect
 * diffuse light and the specular highlights on glass, brass and wet surfaces. */
export function reflectedDirection(direction: Vector3, basin: Basin) {
  const angle = Math.atan2(direction.z, direction.x) + basins[basin].aperture;
  return new Vector3(Math.cos(angle), basin === "open" ? .12 : .025, Math.sin(angle));
}

/**
 * Three prefilters the incident light once into roughness levels. Keep the probe in
 * world space, including on camera cuts and quality changes. A rotating glossy surface
 * crosses the light from the ridge, open sky and ground without recapturing the scene.
 */
export function createRadiance(light: SkyLight, basin: Basin) {
  const profile = basins[basin];
  const alpine = basin === "whiteout";
  const enclosed = basin !== "open";
  const width = 256, height = width / 2;
  const pixels = new Uint16Array(width * height * 4);
  const sky = light.skyColor.clone().lerp(light.cloudColor, 0.5 * light.cloudCover);
  const earth = light.groundColor.clone().lerp(light.horizonColor, alpine ? 0.48 : 0.12);
  const glint = light.horizonColor.clone().lerp(light.sunColor, alpine ? 0.19 : 0.62);
  const pixel = new Color();
  const { direction } = light;
  const azimuth = Math.atan2(direction.z, direction.x);
  const one = DataUtils.toHalfFloat(1);
  const elevation = new Float32Array(height);
  const horizontal = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * ((y + 0.5) / height - 0.5);
    elevation[y] = Math.sin(latitude);
    horizontal[y] = Math.cos(latitude);
  }
  for (let x = 0; x < width; x++) {
    const angle = 2 * Math.PI * ((x + 0.5) / width - 0.5);
    const alignment = Math.cos(angle) * direction.x + Math.sin(angle) * direction.z;
    const lit = 0.5 + 0.5 * Math.cos(angle - azimuth - profile.aperture);
    const ridge = profile.height + profile.variation * (
      Math.sin(4 * angle) + 0.47 * Math.cos(9 * angle) + 0.25 * Math.sin(21 * angle)
    );
    const opening = 0.72 + 0.19 * Math.cos(6 * angle) + 0.09 * Math.sin(19 * angle);
    // High peaks over small solid angles model the exposed lips of the ridge.
    // A uniformly bright hemisphere would also illuminate every shaded diffuse surface.
    const reflected = profile.rim * opening * (0.11 + 0.89 * lit * lit);
    const gap = enclosed ? Math.exp(6 * (Math.cos(angle - azimuth) - 1)) : 0;
    const shaft = light.sunIntensity * gap * (alpine ? 1.7 : .95);
    // Low glints from the sunlit brine reach the turning drums below the deck.
    // Their negative elevation keeps the upward-facing road in open shade.
    const salt = basin === "crown" ? (1.2 + 3.6 * gap + 3.25 * (1 - lit) ** 2) * opening : 0;
    const cloudEdge = 0.68 + 0.09 * Math.cos(3 * angle) + 0.03 * Math.sin(10 * angle);
    const silver = opening * light.cloudCover * profile.rim * (enclosed ? .13 + .87 * lit * lit : 1);
    for (let y = 0; y < height; y++) {
      const h = elevation[y];
      const edge = h - ridge;
      const dot = alignment * horizontal[y] + h * direction.y;
      // The sun lights the opposite slope. Its bright edge above a dark horizon
      // gives a broad moving highlight on windscreens and the shoulders of the winch.
      let ridgeLight = reflected * gaussian((edge - .034) / (enclosed ? .036 : .066));
      if (h < 0) {
        const bounce = 1 + 0.8 * gaussian((h + 0.2) / 0.18) * lit;
        pixel.copy(earth).multiplyScalar(profile.ground * bounce);
        if (salt) ridgeLight += salt * gaussian((h + .115) / .046);
      } else {
        const openness = MathUtils.smoothstep(edge, -0.02, 0.03);
        const haze = Math.exp(-5 * h);
        pixel.copy(sky).lerp(light.horizonColor, haze)
          .multiplyScalar(profile.sky * (0.11 + openness * 0.89));
        // A break in high cloud further separates the cabin glass from the dark interior.
        const skylight = silver * gaussian((h - cloudEdge) / (enclosed ? .036 : .058));
        pixel.r += 0.68 * skylight;
        pixel.g += 0.82 * skylight;
        pixel.b += skylight;
        // An extended solar aureole provides soft specular response around the
        // tight direct-light highlight. Retain values above white for the PMREM.
        const halo = enclosed
          ? light.sunIntensity * (.29 * Math.exp(30 * (dot - 1)) + 6 * Math.exp(800 * (dot - 1)))
            + shaft * gaussian((edge - (alpine ? .094 : .164)) / (alpine ? .038 : .058))
          : light.sunIntensity * (.62 * Math.exp(25 * (dot - 1)) + 4 * Math.exp(480 * (dot - 1)));
        pixel.r += light.sunColor.r * halo;
        pixel.g += light.sunColor.g * halo;
        pixel.b += light.sunColor.b * halo;
      }
      const i = (y * width + x) * 4;
      pixels[i] = DataUtils.toHalfFloat(pixel.r + glint.r * ridgeLight);
      pixels[i + 1] = DataUtils.toHalfFloat(pixel.g + glint.g * ridgeLight);
      pixels[i + 2] = DataUtils.toHalfFloat(pixel.b + glint.b * ridgeLight);
      pixels[i + 3] = one;
    }
  }
  const texture = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  texture.name = "World indirect sky";
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Fade the open sky seen through a moving gap or squall with the rig, without
 * ever regenerating the PMREM or taking control of an authored environment. */
export function weatherResponse(scene: Scene, texture: DataTexture, sun: DirectionalLight, fill: HemisphereLight) {
  const original = scene.environmentIntensity;
  const clearSun = sun.intensity;
  const clearFill = fill.intensity;
  let applied = original;
  let owned = true;
  function release() {
    if (owned && scene.environmentIntensity === applied) scene.environmentIntensity = original;
    owned = false;
  }
  return {
    update() {
      if (!owned) return;
      if (scene.environment !== texture || scene.environmentIntensity !== applied) return release();
      const sunlight = clearSun > 0 ? MathUtils.clamp(sun.intensity / clearSun, 0, 1) : 1;
      const skylight = clearFill > 0 ? MathUtils.clamp(fill.intensity / clearFill, 0, 1) : 1;
      applied = original * skylight * (.73 + .27 * sunlight);
      scene.environmentIntensity = applied;
    },
    release,
  };
}
