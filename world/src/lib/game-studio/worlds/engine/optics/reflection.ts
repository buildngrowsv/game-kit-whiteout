"use client";

import { Material, ShaderChunk, type Mesh, type MeshStandardMaterial, type Scene } from "three";

/** A title marks a shared, opaque PBR receiver with userData.worldReflection
 * ("water" or "ice") before attach. Preserve its own maps, displacement,
 * weather functions, normal perturbations and terrain-dependent roughness.
 * Only tagged receivers write a negative coating in the half-float target.
 * Ordinary translucent spray attenuates the coating. Additive flares can
 * raise alpha above one on dry geometry but cannot mark that geometry wet.
 * No second world draw, auxiliary G-buffer, readback or history texture. */
export function installWetSurfaces(scene: Scene) {
  const remove = new Map<MeshStandardMaterial, () => void>();
  function attach(candidate: Material) {
    const material = candidate as MeshStandardMaterial;
    if (!material.isMeshStandardMaterial || remove.has(material) || material.transparent ||
        material.premultipliedAlpha || !material.depthWrite) return;
    const receiver = material.userData.worldReflection;
    if (receiver !== "water" && receiver !== "ice") return;
    const original = material.onBeforeCompile, key = material.customProgramCacheKey;
    // Three's default hashes the *current* hook. Cache the unwrapped hook,
    // but keep any authored (possibly time-varying) program key live.
    const signature = original.toString();
    const install: typeof original = (program, renderer) => {
      original.call(material, program, renderer);
      const output = "#include <opaque_fragment>";
      if (!program.fragmentShader.includes(output)) return;
      // Three applies scene.environmentIntensity in place of the material's
      // gain on a shared PMREM. Preserve both author controls, exactly once.
      program.uniforms.worldReceiverGain = {
        get value() { return material.envMap ? 1 : material.envMapIntensity; },
      };
      program.fragmentShader = program.fragmentShader
        .replace("#include <envmap_physical_pars_fragment>",
          "uniform float worldReceiverGain;\n" + ShaderChunk.envmap_physical_pars_fragment
            .replaceAll("envMapIntensity", "(envMapIntensity * worldReceiverGain)"))
        .replace(output, `${output}
          float coatView = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
          float coatSheen = coatView * coatView * coatView;
          float coatSmooth = 1. - smoothstep(.22, .90, roughnessFactor);
          // Carry a signed component of the title's animated normal through
          // the same scalar lobe. Grooves scatter much less than open water.
          float coatSlope = clamp(dot(normal - nonPerturbedNormal, vec3(.76, .55, .34)), -.23, .23);
          gl_FragColor.a = -coatSmooth * ${receiver === "water"
            ? "(.29 + .54 * coatSheen + .52 * coatSlope)"
            : "(.20 + .48 * coatSheen + .17 * coatSlope)"};`);
    };
    const variant = () => signature + "|wet:" + receiver +
      (key === Material.prototype.customProgramCacheKey ? "" : "|" + key.call(material));
    material.customProgramCacheKey = variant;
    material.onBeforeCompile = install;
    material.needsUpdate = true;
    remove.set(material, () => {
      if (material.onBeforeCompile === install) material.onBeforeCompile = original;
      if (material.customProgramCacheKey === variant) material.customProgramCacheKey = key;
      material.needsUpdate = true;
    });
  }
  scene.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    if (Array.isArray(mesh.material)) mesh.material.forEach(attach);
    else attach(mesh.material);
  });
  return {
    count: remove.size,
    dispose() {
      for (const reset of remove.values()) reset();
      remove.clear();
    },
  };
}

// Project a reflected segment into the depth buffer. Both ends are in
// post-divide coordinates, where hardware depth is linear along a screen ray.
// A miss retains the title's full authored IBL, shadows and local flares.
export const reflectionGLSL = /* glsl */ `
  uniform mat4 reflectionClip;
  uniform vec3 reflectionEye;
  uniform int reflectionSteps;
  float mirrorDepth(vec2 p) {
    return textureLod(depthMap, p, 0.).r;
  }
  vec3 worldReflection(vec3 base, vec3 hit, vec3 surface, float eyeDepth, float raw, float film) {
    if (film < .035 || eyeDepth > 100. || surface.y < .78) return base;
    vec3 viewRay = normalize(hit - reflectionEye);
    // Dampen quantization in derivatives of distant, nearly level water.
    vec3 n = normalize(mix(surface, vec3(0., 1., 0.), smoothstep(12., 46., eyeDepth) * .85));
    float angle = dot(-viewRay, n);
    if (angle < .028 || angle > .98) return base;
    // A smooth horizontal receiver has a predictable Fresnel lobe. Perturb
    // the ray by the residual from its real normal field. Keep slopes small
    // and continuous where a liquid crosses an edge or a compressed rut.
    float grazing = 1. - angle;
    float residual = film - (.29 + .54 * grazing * grazing * grazing);
    float deviation = clamp(residual, -.085, .085) * smoothstep(.20, .46, film);
    n.xz += deviation * (.24 * viewRay.xz + .36 * vec2(viewRay.z, -viewRay.x));
    vec3 bounce = reflect(viewRay, normalize(n));
    float reach = min(75., 9. + eyeDepth * 2.3);
    vec4 end = reflectionClip * vec4(hit + reach * bounce, 1.);
    if (end.w <= .01) return base;
    vec3 start = vec3(vUv, raw);
    vec3 delta = end.xyz * (.5 / end.w) + .5 - start;
    float from = 0., to = 0.;
    for (int i=1; i<=18; ++i) {
      if (i > reflectionSteps) break;
      float t = float(i) / float(reflectionSteps);
      t *= .37 + .63 * t;
      vec3 probe = start + delta * t;
      if (any(lessThan(probe.xy, vec2(0.))) || any(greaterThan(probe.xy, vec2(1.)))) break;
      float depth = mirrorDepth(probe.xy);
      if (probe.z > depth) { to = t; break; }
      from = t;
    }
    if (to == 0.) return base;
    for (int i=0; i<4; ++i) {
      float t = .5 * (from + to);
      vec3 samplePoint = start + delta * t;
      if (samplePoint.z > mirrorDepth(samplePoint.xy)) to = t;
      else from = t;
    }
    vec3 p = start + delta * to;
    float sampled = mirrorDepth(p.xy);
    float sceneZ = nearAndRatio.x / mix(1., nearAndRatio.y, sampled);
    float rayZ = nearAndRatio.x / mix(1., nearAndRatio.y, p.z);
    float thickness = .30 + sceneZ * .075;
    float trust = 1. - smoothstep(thickness * .32, thickness, abs(rayZ - sceneZ));
    vec2 bounds = min(p.xy, 1.-p.xy);
    trust *= smoothstep(.006, .07, min(bounds.x, bounds.y));
    // Preserve short echoes directly under the shoe or tyre. Fade a far
    // bank as the open stretch between source and receiver grows.
    trust *= smoothstep(.00045, .004, length(delta.xy * to));
    float travel = max(0., rayZ - eyeDepth);
    trust *= 1. - .66 * smoothstep(6., 28., travel);
    trust *= 1. - smoothstep(58., 100., eyeDepth);
    if (trust < .002) return base;
    // Stretch the source along the projected ray. Rough ice spreads incoming
    // light much more than a wet groove. Reject unrelated foreground actors.
    vec2 spread = delta.xy * to * (.013 + .052 * (1. - film));
    vec3 source = textureLod(radiance, p.xy, 0.).rgb * .42;
    source += textureLod(radiance, p.xy + spread, 0.).rgb * .29;
    source += textureLod(radiance, p.xy - spread, 0.).rgb * .29;
    float peak = max(source.r, max(source.g, source.b));
    source *= 1. / (1. + max(0., peak - .92) * .35);
    float weight = film * (1. + .35 * (1. - smoothstep(0., 4., travel)));
    return mix(base, source, min(.79, weight * trust));
  }`;
