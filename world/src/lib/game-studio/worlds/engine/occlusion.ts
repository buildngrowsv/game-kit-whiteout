"use client";

import {
  BufferGeometry, Float32BufferAttribute, Mesh, NearestFilter, NoBlending,
  OrthographicCamera, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget,
  type DepthTexture, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from "three";
import type { WorldQuality } from "./quality";

// RGBA8 keeps this available without floating-point framebuffer extensions.
// R is sky visibility. GB hold positive eye depth at 1/512 m precision.
// A holds two signed 4-bit slopes. Reciprocal eye depth is affine on a
// planar surface, even on paving running away from the camera. Predict
// depth along that plane instead of widening the filter across a contour.
const depthCodec = /* glsl */ `
  float worldAODepth(vec4 value) {
    return dot(value.gb, vec2(256., 1.) * (255. / 512.));
  }
  vec2 worldAOSlope(float packedSlope) {
    float code = round(packedSlope * 255.);
    vec2 n = vec2(mod(code, 16.), floor(code / 16.)) - 7.;
    return n * abs(n) / 1600.;
  }
`;

/** Include after the full-resolution depthMap uniform. viewDepth is positive -viewZ in metres.
 * Apply the returned visibility to linear colour before tone mapping. */
export const occlusionGLSL = /* glsl */ `
  ${depthCodec}
  float worldAmbientVisibility(sampler2D aoMap, vec2 uv, float viewDepth) {
    if (viewDepth >= 100.) return 1.;
    ivec2 size = textureSize(aoMap, 0);
    // The representative depth is the upper right pixel of each 2x2.
    // The last column or row can be only one pixel wide after a resize.
    vec2 full = vec2(textureSize(depthMap, 0));
    vec2 at = floor(uv * full);
    vec2 origin = floor((at - 1.) * .5);
    ivec2 base = ivec2(origin);
    vec2 delta = at - (origin * 2. + 1.);
    vec2 stepSize = min(vec2(2.), full - 2. - origin * 2.);
    vec2 f = delta / max(stepSize, vec2(1.));
    ivec2 hi = size - 1;
    vec4 a = texelFetch(aoMap, clamp(base, ivec2(0), hi), 0);
    vec4 b = texelFetch(aoMap, clamp(base + ivec2(1,0), ivec2(0), hi), 0);
    vec4 c = texelFetch(aoMap, clamp(base + ivec2(0,1), ivec2(0), hi), 0);
    vec4 d = texelFetch(aoMap, clamp(base + ivec2(1,1), ivec2(0), hi), 0);
    vec4 z = vec4(worldAODepth(a), worldAODepth(b), worldAODepth(c), worldAODepth(d));
    vec4 plane = vec4(dot(worldAOSlope(a.a), delta),
      dot(worldAOSlope(b.a), delta - vec2(stepSize.x, 0.)),
      dot(worldAOSlope(c.a), delta - vec2(0., stepSize.y)),
      dot(worldAOSlope(d.a), delta - stepSize));
    vec4 tolerance = .006 + viewDepth * (.0028 + .14 * abs(plane));
    vec4 error = (z - viewDepth * (1. - plane)) / tolerance;
    vec4 support = max(1. - error * error, 0.);
    vec4 bilinear = vec4(1.-f.x, f.x, 1.-f.x, f.x) * vec4(1.-f.y, 1.-f.y, f.y, f.y);
    vec4 weight = support * support * bilinear;
    // Subpixel wires and silhouettes with no matching depth stay unoccluded.
    return (.001 + dot(weight, vec4(a.r, b.r, c.r, d.r))) / (.001 + dot(weight, vec4(1.)));
  }
`;

const vertexShader = /* glsl */ `
  void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;

const horizonShader = /* glsl */ `
  uniform highp sampler2D sceneDepth;
  uniform vec2 nearAndRatio;
  uniform vec4 ray;
  uniform bool detailed;

  vec3 pointAt(ivec2 pixel, ivec2 hi) {
    pixel = clamp(pixel, ivec2(0), hi);
    float raw = texelFetch(sceneDepth, pixel, 0).r;
    // A cleared pixel is open sky even with a short indoor camera frustum.
    float z = raw >= 1. ? 128. : nearAndRatio.x / mix(1., nearAndRatio.y, raw);
    return vec3((vec2(pixel) + .5) * ray.xy + ray.zw, -1.) * z;
  }

  float horizon(ivec2 pixel, ivec2 hi, vec3 centre, vec3 normal, vec2 offset, float bias, float falloff) {
    vec3 delta = pointAt(pixel + ivec2(round(offset)), hi) - centre;
    float d2 = dot(delta, delta);
    float cosine = (dot(delta, normal) - bias) * inversesqrt(max(d2, 1.e-8));
    return max(0., cosine - .075) * max(0., 1. - d2 * falloff);
  }

  void main() {
    ivec2 halfPixel = ivec2(gl_FragCoord.xy);
    ivec2 hi = textureSize(sceneDepth, 0) - 1;
    ivec2 p = min(2 * halfPixel + 1, hi);
    vec3 centre = pointAt(p, hi);
    float z = -centre.z;
    if (z >= 100.) {
      gl_FragColor = vec4(1., 1., 1., 0.);
      return;
    }

    // Use the neighbour on the same surface at a contour, rather than a
    // derivative spanning two objects. The derivatives face the eye.
    vec3 left = centre - pointAt(p - ivec2(1,0), hi);
    vec3 right = pointAt(p + ivec2(1,0), hi) - centre;
    vec3 bottom = centre - pointAt(p - ivec2(0,1), hi);
    vec3 top = pointAt(p + ivec2(0,1), hi) - centre;
    bool useLeft = p.x > 0 && (p.x == hi.x || abs(left.z) < abs(right.z));
    bool useBottom = p.y > 0 && (p.y == hi.y || abs(bottom.z) < abs(top.z));
    vec3 dx = useLeft ? left : right;
    vec3 dy = useBottom ? bottom : top;
    vec3 face = cross(dx, dy);
    vec3 normal = face * inversesqrt(max(1.e-25, dot(face, face)));
    vec2 change = -vec2(dx.z, dy.z);
    vec2 gradient = change / (z + change * vec2(useLeft ? -1. : 1., useBottom ? -1. : 1.));
    // Square-root companding resolves shallow angles on the road and the
    // close vertical seams of a sill in the same single-byte channel.
    vec2 code = 7. + sign(gradient) * min(vec2(7.), round(40. * sqrt(abs(gradient))));
    float slope = dot(code, vec2(1., 16.)) / 255.;
    float metres = z * ray.y;
    float radius = min(2.8, .70 + z * .045);
    float footprint = clamp(radius / metres, 5., 96.);
    radius = min(radius, footprint * metres * 2.4);
    float bias = .0015 + .14 * metres;
    float falloff = 1. / (radius * radius);

    // Four interleaved, fixed orientations. Adjacent pixels cover 24 azimuths
    // after filtering. No random texture, frame counter or temporal history.
    int phase = (halfPixel.x & 1) + ((halfPixel.y & 1) * 2);
    const vec2 start[4] = vec2[4](vec2(1., 0.), vec2(.8660254, .5),
      vec2(.7071068, .7071068), vec2(.9659258, .2588190));
    const float stride[4] = float[4](.81, 1.07, .96, 1.16);
    vec2 direction = start[phase];
    float reach = footprint * stride[phase];
    float amount = 0.;
    for (int i = 0; i < 6; ++i) {
      // Along a ray, a second sample behind the same blocker must not count twice.
      float h = horizon(p, hi, centre, normal, direction * max(1.5, reach * .033), bias, falloff);
      if (detailed) h = max(h, horizon(p, hi, centre, normal, direction * max(3., reach * .23), bias, falloff));
      h = max(h, horizon(p, hi, centre, normal, direction * (detailed ? .74 : .48) * reach, bias, falloff));
      amount += h;
      direction = mat2(.5, .8660254, -.8660254, .5) * direction;
    }
    // Give broad, shallow occluders more weight while preserving bounced
    // light in the wheel wells. A sliver with no coplanar neighbour has
    // an unreliable normal and must not paint an outline around the sky.
    float confidence = 1. - smoothstep(.028, .085, max(abs(change.x), abs(change.y)) / z);
    float obscured = min(.43, (1.65 * amount) / (6. + 2.35 * amount));
    float visibility = 1. - obscured * confidence * (1. - smoothstep(45., 100., z));
    float encoded = floor(z * 512. + .5);
    gl_FragColor = vec4(visibility, floor(encoded / 256.) / 255., mod(encoded, 256.) / 255., slope);
  }
`;

const filterShader = /* glsl */ `
  ${depthCodec}
  uniform highp sampler2D rawOcclusion;
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    ivec2 hi = textureSize(rawOcclusion, 0) - 1;
    vec4 centre = texelFetch(rawOcclusion, p, 0);
    float z = worldAODepth(centre);
    if (z >= 100.) {
      gl_FragColor = centre;
      return;
    }
    vec2 slope = worldAOSlope(centre.a);
    float sum = 4. * centre.r;
    float weight = 4.;
    for (int y = -1; y <= 1; ++y) {
      for (int x = -1; x <= 1; ++x) {
        if (x == 0 && y == 0) continue;
        vec4 v = texelFetch(rawOcclusion, clamp(p + ivec2(x,y), ivec2(0), hi), 0);
        float plane = 2. * dot(slope, vec2(x,y));
        float tolerance = .009 + z * (.0038 + .17 * abs(plane));
        float error = (z - worldAODepth(v) * (1. - plane)) / tolerance;
        float confidence = max(0., 1. - error * error);
        float w = confidence * confidence * (x == 0 || y == 0 ? 2. : 1.);
        sum += w * v.r;
        weight += w;
      }
    }
    gl_FragColor = vec4(sum / weight, centre.gba);
  }
`;

function target(name: string) {
  const buffer = new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false,
    depthBuffer: false, stencilBuffer: false,
  });
  buffer.texture.name = name;
  return buffer;
}

/** The host owns target restoration and skips this pass on the low tier.
 * Input must be an ordinary, resolved perspective depth texture. */
export function createOcclusion() {
  const raw = target("World horizons");
  const filtered = target("World ambient visibility");
  const nearAndRatio = new Vector2();
  const ray = new Vector4();
  const sceneDepth = { value: null as DepthTexture | null };
  const detailed = { value: true };
  const common = {
    vertexShader, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
  } as const;
  const gather = new ShaderMaterial({
    ...common, fragmentShader: horizonShader,
    uniforms: { sceneDepth, detailed, nearAndRatio: { value: nearAndRatio }, ray: { value: ray } },
  });
  const filter = new ShaderMaterial({
    ...common, fragmentShader: filterShader, uniforms: { rawOcclusion: { value: raw.texture } },
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const screen = new Mesh(geometry, gather);
  screen.frustumCulled = false;
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function compile(renderer: WebGLRenderer) {
    screen.material = gather;
    renderer.compile(screen, lens);
    screen.material = filter;
    renderer.compile(screen, lens);
  }

  function render(renderer: WebGLRenderer, depth: DepthTexture, camera: PerspectiveCamera, quality: WorldQuality): Texture {
    const { width = 1, height = 1 } = depth.image;
    const w = Math.ceil(width / 2), h = Math.ceil(height / 2);
    raw.setSize(w, h);
    filtered.setSize(w, h);
    sceneDepth.value = depth;
    detailed.value = quality === "high";
    nearAndRatio.set(camera.near, camera.near / camera.far);
    const p = camera.projectionMatrix.elements;
    ray.set(2 / (p[0] * width), 2 / (p[5] * height), (p[8] - 1) / p[0], (p[9] - 1) / p[5]);
    screen.material = gather;
    renderer.setRenderTarget(raw);
    renderer.render(screen, lens);
    screen.material = filter;
    renderer.setRenderTarget(filtered);
    renderer.render(screen, lens);
    return filtered.texture;
  }

  function dispose() {
    sceneDepth.value = null;
    geometry.dispose();
    gather.dispose();
    filter.dispose();
    raw.dispose();
    filtered.dispose();
  }

  return { compile, render, dispose };
}
