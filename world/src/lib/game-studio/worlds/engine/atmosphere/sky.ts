"use client";

import {
  BufferGeometry,
  type Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  type Scene,
  type Vector3,
} from "three";

export interface SkyLight {
  direction: Vector3;
  sunColor: Color;
  sunIntensity: number;
  skyColor: Color;
  horizonColor: Color;
  groundColor: Color;
  cloudColor: Color;
  cloudCover: number;
}

/** Bake five octaves of periodic value noise into a 16 KiB tile, shared across cloud layers. */
function weatherTile() {
  const size = 128;
  const noise = new Uint8Array(size * size);
  const tile = new Uint8Array(noise.length);
  let seed = 0x79a20bc;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed >>> 24;
  }
  const weights = [0.46, 0.26, 0.15, 0.09, 0.04];
  for (let octave = 0; octave < weights.length; octave++) {
    const cells = 8 << octave;
    const mask = cells - 1;
    const step = cells / size;
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y * step);
      const lower = row * cells;
      const upper = ((row + 1) & mask) * cells;
      const dy = y * step - row;
      const v = dy * dy * (3 - 2 * dy);
      for (let x = 0; x < size; x++) {
        const left = Math.floor(x * step);
        const right = (left + 1) & mask;
        const dx = x * step - left;
        const u = dx * dx * (3 - 2 * dx);
        const a = noise[lower + left] * (1 - u) + noise[lower + right] * u;
        const b = noise[upper + left] * (1 - u) + noise[upper + right] * u;
        tile[y * size + x] += Math.round(weights[octave] * (a * (1 - v) + b * v));
      }
    }
  }
  const texture = new DataTexture(tile, size, size, RedFormat);
  texture.name = "World cloud density";
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One far-depth triangle, independent of the camera's near/far settings or world dimensions.
// Back-project a ray for each vertex so reflections and off-axis cameras see the same sky.
const vertexShader = /* glsl */ `
  varying vec3 vRay;
  void main() {
    vec3 ray = (inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0)).xyz;
    vRay = ray * mat3(viewMatrix);
    #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position = vec4(position.xy, 0.0, 1.0);
    #else
      gl_Position = vec4(position.xy, 1.0, 1.0);
    #endif
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vRay;
  uniform vec3 sunDirection, sunColor, zenith, horizon, cloudColor;
  uniform float drift, cover, detail;
  uniform sampler2D weather;

  void main() {
    vec3 ray = normalize(vRay);
    float height = max(ray.y, 0.0);
    float distanceToSun = length(ray - sunDirection);
    float spread = distanceToSun * distanceToSun;
    float evening = 1.0 - smoothstep(0.08, 0.46, sunDirection.y);
    float band = (height - sunDirection.y) * 12.0;
    float gap = evening * exp2(-band * band - 2.9 * spread);
    float aureole = 0.19 / (1.0 + 23.0 * spread) + 0.42 / (1.0 + 520.0 * spread);
    // Clear, dry air loses the low warm band faster than moist air. The shallow
    // forward lobe stays on the sun-bearing side of a camera turn.
    float dry = (1.0 - cover) * (1.0 - evening);
    vec3 sky = mix(zenith, horizon, exp2(-(7.8 + dry * 7.1) * height));
    sky = mix(sky, sky * sunColor, gap);
    sky += sunColor * (aureole + 0.79 * gap + dry * 0.085 / (1. + 3. * spread));

    // Intersect two curved layers so the cloud banks compress toward the horizon
    // without stretching the texture across grazing rays.
    vec2 wind = vec2(drift, 0.27 * drift);
    vec2 uv = ray.xz * (0.22 / (height + sqrt(height * height + .016)));
    uv += vec2(0.34, 0.63) + wind;
    mat2 shear = mat2(0.6, 0.8, -0.8, 0.6);
    float body = texture2D(weather, uv).r;
    float density = body;
    float relief = 0.0;
    float wisps = 0.0;
    if (detail > 0.5) {
      vec2 fold = shear * uv * 3.73 + vec2(0., drift * .57);
      float curls = texture2D(weather, fold).r - .5;
      density += curls * .42;
      // Occlusion along the light direction shades the belly while the raised
      // shoulder of each billow catches the sun.
      vec2 travel = (sunDirection.xz - ray.xz * sunDirection.y) * .036;
      float occluder = texture2D(weather, uv + travel).r;
      relief = clamp(4.2 * (body - occluder) + .84 * curls, -.6, .65);
      if (detail > 1.5) {
        vec2 high = shear * ray.xz * (.38 / (height + sqrt(height * height + .063)));
        vec2 strands = (high + wind * .48) * vec2(.58, 2.8);
        float thread = texture2D(weather, strands).r;
        float fray = texture2D(weather, 11.1 * uv + 1.3 * fold - .41 * drift).r - .5;
        density += .19 * fray;
        wisps = smoothstep(.55, .79, thread + .22 * fray);
      }
    }
    float edge = mix(.68, .32, cover) - dry * .05 * (1. - smoothstep(.08, .30, height));
    float cloud = smoothstep(edge - .048, edge + .06, density);
    cloud = mix(cloud * smoothstep(0.0, 0.08, cover), 1.0, smoothstep(0.94, 1.0, cover));
    float altitude = smoothstep(.012, .12, height);
    sky = mix(sky, cloudColor, .20 * wisps * altitude * smoothstep(.0, .19, cover));
    cloud *= altitude * (1.0 - 0.66 * gap);
    float lining = max(0.0, .63 + relief - 2.9 * (density - edge));
    vec3 shade = mix(zenith, horizon, .35);
    vec3 vapour = mix(shade, cloudColor, .59 + .55 * relief);
    vapour += sunColor * lining * (.09 + .34 * dry + .45 * gap + aureole);
    sky = mix(sky, vapour, cloud);

    float aa = max(0.0002, fwidth(distanceToSun) * 0.62);
    float disk = 1.0 - smoothstep(0.0055 - aa, 0.0055 + aa, distanceToSun);
    sky += sunColor * (2.6 * disk * (1.0 - cloud));
    // Three applies fog after tone mapping. Match its display-referred horizon exactly.
    gl_FragColor = vec4(mix(horizon, sky, smoothstep(0.0, 0.042, height)), 1.0);
    #include <colorspace_fragment>
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837))));
    gl_FragColor.rgb += (grain - 0.5) / 255.0;
  }
`;

export function createSky(scene: Scene, light: SkyLight) {
  const weather = weatherTile();
  const uniforms = {
    weather: { value: weather },
    sunDirection: { value: light.direction },
    sunColor: { value: light.sunColor },
    zenith: { value: light.skyColor },
    horizon: { value: light.horizonColor },
    cloudColor: { value: light.cloudColor },
    cover: { value: light.cloudCover },
    detail: { value: 2 },
    drift: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: "World sky", uniforms, vertexShader, fragmentShader,
    toneMapped: false, depthWrite: false, fog: false,
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new Mesh(geometry, material);
  sky.name = "World sky";
  sky.frustumCulled = false;
  sky.raycast = () => {};
  // Let opaque surfaces reject covered sky fragments before shading, then draw transparent effects.
  sky.renderOrder = 1_000_000;
  scene.add(sky);
  return {
    setDetail(detail: number) {
      uniforms.detail.value = detail;
    },
    setCloudCover(cover: number) {
      uniforms.cover.value = cover;
    },
    update(seconds: number) {
      sky.visible = !scene.background;
      uniforms.drift.value = 0.00049 * seconds;
    },
    dispose() {
      sky.removeFromParent();
      weather.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}
