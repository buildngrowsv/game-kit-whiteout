"use client";

import { Color, Vector4, type Camera, type DirectionalLight, type FogExp2, type Scene, type Vector3 } from "three";

interface Column {
  fog: FogExp2;
  sun: DirectionalLight;
  direction: Vector3;
  zenith: Color;
}

const columns = new WeakMap<Scene, Column>();

/** The rig owns the light, including animated weather. The resolve only borrows its values. */
export function installColumn(scene: Scene, column: Column) {
  columns.set(scene, column);
  return () => columns.delete(scene);
}

export function createAerial() {
  const eye = new Vector4();
  const sun = new Vector4();
  const diffuse = new Color(), direct = new Color(), horizon = new Color();
  return {
    uniforms: {
      airEye: { value: eye }, airSun: { value: sun }, airDiffuse: { value: diffuse },
      airDirect: { value: direct }, airHorizon: { value: horizon },
    },
    update(scene: Scene, camera: Camera) {
      const column = columns.get(scene);
      eye.w = 0;
      if (!column || scene.fog !== column.fog || !column.fog.density) return;
      const { fog, zenith, direction } = column;
      const position = camera.matrixWorld.elements;
      eye.set(position[12], position[13], position[14], fog.density);
      sun.set(direction.x, direction.y, direction.z, column.sun.visible ? Math.min(1, column.sun.intensity * .5) : 0);
      horizon.copy(fog.color);
      // Fraction of the horizon radiance lost above the basin's warm inversion.
      diffuse.setRGB(
        Math.max(0, 1 - zenith.r / Math.max(.01, horizon.r)),
        Math.max(0, 1 - zenith.g / Math.max(.01, horizon.g)),
        Math.max(0, 1 - zenith.b / Math.max(.01, horizon.b)),
      );
      direct.copy(column.sun.color).multiplyScalar(.08 + .19 * horizon.g);
    },
  };
}

// The title has already applied extinction in the material pass. Slightly shorten
// the optical path above a hot inversion, bounded by the contribution of Three's
// fog. Hand-shaded alpine peaks keep their own twilight extinction curve.
export const aerialGLSL = /* glsl */ `
  uniform vec4 airEye, airSun;
  uniform vec3 airHorizon, airDiffuse, airDirect;
  vec3 worldAirlight(vec3 colour, vec3 world, float viewDepth, float raw) {
    float optical = viewDepth * airEye.w;
    if (optical < .065 || optical > 2.4 || raw >= 1.) return colour;
    vec3 ray = world - airEye.xyz;
    float altitude = ray.y * airEye.w;
    float aloft = smoothstep(.005, .15, altitude);
    float layer = 1. - smoothstep(.012, .12, abs(altitude));
    float alignment = dot(normalize(ray), airSun.xyz);
    float forward = .08 / (1.08 - alignment);
    float transmitted = exp2(-1.4427 * optical * optical);
    // Disappear both at the clear near plane and at the sky seam.
    float fade = smoothstep(.065, .22, optical) * (1. - smoothstep(2.08, 2.4, optical));
    float reach = transmitted * fade;
    float clearing = smoothstep(.24, .7, airSun.y) * airSun.w * aloft;
    float gain = clearing * min(2.3, .78 * optical * optical) * fade;
    vec3 excess = clamp(colour - airHorizon, -airHorizon * transmitted, vec3(transmitted));
    colour += excess * gain;
    vec3 veil = min(colour, airHorizon * (1. - transmitted));
    colour -= veil * airDiffuse * ((.35 + .53 * aloft) * reach);
    float scatter = (.08 + .23 * layer + forward) * airSun.w * reach;
    return colour + airDirect * (scatter * (1. - transmitted));
  }`;
