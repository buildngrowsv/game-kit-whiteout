"use client";

import {
  BufferGeometry, DepthTexture, Float32BufferAttribute, HalfFloatType, Matrix4, Mesh,
  NoBlending, OrthographicCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget,
  type Object3D, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer,
} from "three";
import { reflectionGLSL } from "./reflection";
import { createAerial, aerialGLSL } from "../atmosphere/aerial";
import { createOcclusion, occlusionGLSL } from "../occlusion";
import type { WorldQuality } from "../quality";
import { createContact, contactGLSL } from "./contact";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    gl_Position = vec4(position.xy, 0., 1.);
    vUv = position.xy * .5 + .5;
  }`;

// Downsample linear radiance before display conversion. A smooth shoulder
// keeps isolated specular highlights from flashing as they cross a pixel.
const flare = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler2D radiance;
  uniform vec2 texel;
  vec3 bright(vec2 offset) {
    vec3 c = texture2D(radiance, vUv + offset * texel).rgb;
    float peak = max(max(c.r, c.g), c.b);
    return c * smoothstep(.85, 2.4, peak) * min(1., 10. / max(peak, .001));
  }
  void main() {
    vec3 glow = bright(vec2(-1., 1.)) + bright(vec2(1., -1.))
              + bright(vec2(-1.)) + bright(vec2(1.));
    gl_FragColor = vec4(glow * .25, 1.);
  }`;

// Blur in quarter resolution. Keep the inner lobe tight around a filament
// and use the lower-energy outer lobe to soften the surrounding surface.
const diffusion = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler2D source;
  uniform vec2 texel;
  void main() {
    vec3 sum = texture2D(source, vUv).rgb * .25;
    vec2 offset = texel * 4.6;
    for (int i=0; i<4; ++i) {
      sum += texture2D(source, vUv + offset).rgb * .125;
      sum += texture2D(source, vUv + offset * 2.8).rgb * .0625;
      offset = vec2(-offset.y, offset.x);
    }
    gl_FragColor = vec4(sum * .047, 1.);
  }`;

const resolve = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler2D radiance, depthMap, visibilityMap, bloomMap;
  uniform vec2 texel, nearAndRatio;
  uniform mat4 clipToWorld;
  uniform bool bloomEnabled, visibilityEnabled;
  ${occlusionGLSL}
  ${contactGLSL}
  ${aerialGLSL}
  ${reflectionGLSL}

  float edgeLuma(vec3 c) {
    float y = max(0., dot(c, vec3(.2126, .7152, .0722)));
    return sqrt(y / (y + .44));
  }
  vec3 sampleAt(vec2 delta) {
    return texture2D(radiance, vUv + texel * delta).rgb;
  }
  // Estimate a tangent from four corners of a two-pixel neighbourhood.
  // Filter across stairsteps without a history buffer or a jittered lens.
  vec3 edgeResolve() {
    vec3 centre = sampleAt(vec2(0.));
    float a = edgeLuma(sampleAt(vec2(-1., -1.)));
    float b = edgeLuma(sampleAt(vec2(1., -1.)));
    float c = edgeLuma(sampleAt(vec2(-1., 1.)));
    float d = edgeLuma(sampleAt(vec2(1., 1.)));
    float y = edgeLuma(centre);
    float lo = min(y, min(min(a, b), min(c, d)));
    float hi = max(y, max(max(a, b), max(c, d)));
    if (hi - lo < .068) return centre;
    vec2 axis = vec2(a + b - c - d, b + d - a - c);
    vec2 dir = axis / max(.12, max(abs(axis.x), abs(axis.y)));
    // A line only a pixel wide may be parallel to the screen or have no
    // dominant tangent. Integrate a small cross in that case, particularly
    // for high-contrast cables and distant specular points.
    if (dot(dir, dir) < .19) {
      vec3 adjacent = sampleAt(vec2(1., 0.)) + sampleAt(vec2(-1., 0.))
                    + sampleAt(vec2(0., 1.)) + sampleAt(vec2(0., -1.));
      return centre * .68 + adjacent * .08;
    }
    vec3 soft = (sampleAt(dir * .72) + sampleAt(-dir * .72)) * .5;
    vec3 wide = .5 * soft + .25 * (sampleAt(dir * 1.78) + sampleAt(-dir * 1.78));
    float test = edgeLuma(wide);
    return mix(centre, test < lo || test > hi ? soft : wide, smoothstep(.06, .32, hi-lo) * .73);
  }
  void main() {
    float raw = texture2D(depthMap, vUv).r;
    float distanceToEye = nearAndRatio.x / mix(1., nearAndRatio.y, raw);
    vec3 colour = max(vec3(0.), edgeResolve());
    float visibility = visibilityEnabled ? worldAmbientVisibility(visibilityMap, vUv, distanceToEye) : 1.;
    vec4 point = clipToWorld * vec4(vUv * 2. - 1., raw * 2. - 1., 1.);
    vec3 world = point.xyz / point.w;
    vec3 surface = cross(dFdx(world), dFdy(world));
    surface *= inversesqrt(max(dot(surface, surface), 1.e-16));
    float upward = surface.y;
    if (reflectionSteps > 0) {
      float film = -texture2D(radiance, vUv).a;
      colour = worldReflection(colour, world, surface, distanceToEye, raw, film);
    }
    if (contactEnabled && distanceToEye < 33.) {
      // A near-vertical sidewall or a chrome bumper is not a floor.
      visibility *= mix(1., groundVisibility(world, colour), smoothstep(.1, .72, upward));
    }
    // Leave direct light sources luminous even in a tight housing.
    float bright = max(colour.r, max(colour.g, colour.b));
    colour *= mix(visibility, 1., smoothstep(1., 2.7, bright));
    // Preserve low-end chroma and tyre or textile detail through the ACES
    // toe. Keep zero black, taper the gain out before the midtones.
    colour *= 1. + .34 * (1. - smoothstep(.0, .11, bright));
    colour = worldAirlight(colour, world, distanceToEye, raw);
    if (bloomEnabled) colour += texture2D(bloomMap, vUv).rgb;
    gl_FragColor = vec4(colour, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** One linear colour/depth pass, 15 bytes per display pixel at 1080p
 * including visibility and glare, plus a small fixed caster map. */
export function createOptics() {
  const depth = new DepthTexture(1, 1, UnsignedIntType);
  const hdr = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthTexture: depth });
  const glow = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const halo = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  const occlusion = createOcclusion();
  const aerial = createAerial();
  const reflectionClip = { value: new Matrix4() }, reflectionEye = { value: new Vector3() };
  const reflectionSteps = { value: 0 };
  let contact = createContact(false);
  const texel = new Vector2(), nearAndRatio = new Vector2(), clipToWorld = new Matrix4();
  const visibilityMap = { value: null as Texture | null }, contactEnabled = { value: false };
  const visibilityEnabled = { value: false };
  const bloomEnabled = { value: false }, dimensions = new Vector2();
  const contactMap = { value: depth }, bloomMap = { value: hdr.texture };
  const contactSpan = { value: contact.span }, contactOrigin = { value: contact.anchor };
  const contactSun = { value: contact.sun };
  const common = { vertexShader, depthTest: false, depthWrite: false, blending: NoBlending } as const;
  const input = { radiance: { value: hdr.texture }, texel: { value: texel } };
  const extract = new ShaderMaterial({
    ...common, fragmentShader: flare, toneMapped: false, uniforms: input,
  });
  const scatter = new ShaderMaterial({
    ...common, fragmentShader: diffusion, toneMapped: false,
    uniforms: { source: { value: glow.texture }, texel: input.texel },
  });
  const output = new ShaderMaterial({
    ...common, fragmentShader: resolve, toneMapped: true,
    uniforms: {
      reflectionClip, reflectionEye, reflectionSteps,
      ...input, nearAndRatio: { value: nearAndRatio }, clipToWorld: { value: clipToWorld },
      visibilityMap, visibilityEnabled, contactEnabled, bloomEnabled, depthMap: { value: depth },
      contactMap, contactOrigin, contactSpan, contactSun, bloomMap, ...aerial.uniforms,
    },
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const triangle = new Mesh(geometry, output);
  triangle.frustumCulled = false;
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let prepared = false;

  // Issue all links before the first draw asks for active uniforms. The
  // driver can link these programs while the title decodes its models.
  function compile(renderer: WebGLRenderer, quality: WorldQuality) {
    if (!renderer.extensions.has("KHR_parallel_shader_compile")) return;
    const previous = renderer.getRenderTarget();
    try {
      triangle.material = output;
      renderer.compile(triangle, lens);
      if (quality === "low") return;
      renderer.setRenderTarget(glow);
      if (quality === "high") {
        triangle.material = extract;
        renderer.compile(triangle, lens);
        triangle.material = scatter;
        renderer.compile(triangle, lens);
      }
      occlusion.compile(renderer);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  function render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, quality: WorldQuality,
    casters: Object3D[], wetSurfaces: number) {
    const { x: width, y: height } = renderer.getDrawingBufferSize(dimensions);
    const previous = renderer.getRenderTarget();
    try {
      hdr.setSize(width, height);
      texel.set(1 / width, 1 / height);
      renderer.setRenderTarget(hdr);
      if (!prepared && renderer.extensions.has("KHR_parallel_shader_compile")) {
        renderer.compile(scene, camera);
        prepared = true;
      }
      renderer.render(scene, camera);
      nearAndRatio.set(camera.near, camera.near / camera.far);
      clipToWorld.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      if (casters.length > 1 && !contact.multiple) {
        contact.dispose();
        contact = createContact(true);
        contactSpan.value = contact.span;
        contactOrigin.value = contact.anchor;
        contactSun.value = contact.sun;
      }
      contactEnabled.value = contact.render(renderer, scene, camera, casters);
      contactMap.value = contactEnabled.value ? contact.height : depth;
      visibilityEnabled.value = quality !== "low";
      visibilityMap.value = visibilityEnabled.value ? occlusion.render(renderer, depth, camera, quality) : depth;
      bloomEnabled.value = quality === "high";
      bloomMap.value = bloomEnabled.value ? halo.texture : hdr.texture;
      if (bloomEnabled.value) {
        glow.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
        triangle.material = extract;
        renderer.setRenderTarget(glow);
        renderer.render(triangle, lens);
        halo.setSize(glow.width, glow.height);
        triangle.material = scatter;
        renderer.setRenderTarget(halo);
        renderer.render(triangle, lens);
      } else {
        glow.setSize(1, 1);
        halo.setSize(1, 1);
      }
      reflectionSteps.value = !wetSurfaces || quality === "low" ? 0 : quality === "high" ? 18 : 10;
      if (reflectionSteps.value) {
        reflectionClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        reflectionEye.value.setFromMatrixPosition(camera.matrixWorld);
      }
      aerial.update(scene, camera);
      renderer.setRenderTarget(previous);
      triangle.material = output;
      renderer.render(triangle, lens);
      const bytes = width * height * 12 +
        (visibilityEnabled.value ? Math.ceil(width / 2) * Math.ceil(height / 2) * 8 : 0) +
        (bloomEnabled.value ? glow.width * glow.height * 16 : 0) +
        contact.bytes;
      return { hdr: true, ambientOcclusion: visibilityEnabled.value, contact: contactEnabled.value,
        bloom: bloomEnabled.value, reflectionSteps: reflectionSteps.value, wetSurfaces, bytes };
    } finally {
      renderer.setRenderTarget(previous);
    }
  }

  function dispose() {
    visibilityMap.value = null;
    contact.dispose();
    occlusion.dispose();
    geometry.dispose();
    extract.dispose();
    scatter.dispose();
    output.dispose();
    glow.dispose();
    halo.dispose();
    hdr.dispose();
  }
  return { compile, render, dispose };
}
