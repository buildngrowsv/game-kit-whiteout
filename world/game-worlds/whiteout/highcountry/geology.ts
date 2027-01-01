import * as THREE from "three";
import { hash, lerp } from "./relief";

// Four periodic fields in one small mipmapped texture: eroded rock, bedding,
// fractured ice and wind-packed granules. A second pass samples the same
// fields along rotated geological axes to keep neighbouring exposures distinct.
function mineralMap() {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  function layer(x: number, y: number, count: number) {
    const a = x * count, b = y * count;
    const i = Math.floor(a), j = Math.floor(b);
    const u = a - i, v = b - j;
    const ix = i & (count - 1), iz = j & (count - 1);
    const nx = (i + 1) & (count - 1), nz = (j + 1) & (count - 1);
    const f = u * u * (3 - 2 * u);
    return lerp(lerp(hash(ix, iz), hash(nx, iz), f), lerp(hash(ix, nz), hash(nx, nz), f), v * v * (3 - 2 * v));
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const off = (i + j * n) * 4;
      const x = i / n, y = j / n;
      const a = layer(x, y, 4), b = layer(x, y, 8), c = layer(x, y, 16);
      const d = layer(x, y, 32), e = layer(x, y, 64), f = layer(x, y, 128);
      const grit = hash(i, j, 27);
      data[off] = a * 85 + b * 56 + c * 45 + d * 32 + e * 18 + f * 13 + grit * 6;
      data[off + 1] = 255 * Math.abs(2 * layer(x + a * .04, y + .08 * b + .02 * f, 8) - 1);
      const fault = layer(x + c * .02 + grit * .002, y + .016 * d, 4);
      data[off + 2] = 255 * Math.max(0, 1 - 42 * Math.abs(fault - .51));
      data[off + 3] = c * 40 + d * 42 + e * 53 + f * 48 + grit * 72;
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.name = "Striations · serac seams · ice grain";
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Ground contact stays visible beyond the range of the car's shadow frustum.
// Store the canopy shade directly in world space at a metre per texel.
export type Cover = { x: number; z: number; shade: number };
function canopyMap(cover: Cover[]) {
  const w = 1536, h = 2688;
  const data = new Uint8Array(w * h);
  for (const tree of cover) {
    const r = tree.shade;
    const x = tree.x + 801, z = tree.z + 1738;
    for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(h - 1, z + 2.2 * r); j++) {
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + 1.55 * r); i++) {
        const u = (i - x) / r, v = (j - z) / r;
        const d = Math.max(0, 1 - u*u - v*v);
        const sun = Math.max(0, 1 - (u*.87-v*.49)**2 * 2.2 - (u*.49+v*.87-.98)**2*.57);
        if (d === 0 && sun === 0) continue;
        const k = i + j * w;
        data[k] += (244 - data[k]) * Math.min(1, d*d + sun*sun*.42);
      }
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  texture.name = "Subcanopy ambient occlusion";
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One original albedo atlas in sRGB. Mirror each inset tile independently,
// and feed the continuous (pre-wrap) gradient to the sampler. This keeps
// mip selection stable on the fold and leaves a gutter for anisotropy.
export const atlasSampling = /* glsl */ `
  uniform sampler2D uCirque;
  const vec2 GNEISS = vec2(.0,.5);
  const vec2 BARK = vec2(.5,.5);
  const vec2 RIME = vec2(.0,.0);
  const vec2 FIR = vec2(.5,.0);
  vec3 tileSample(vec2 st, vec2 origin) {
    vec2 uv = .018 + .464*abs(fract(st*.5)*2.-1.) + origin;
    vec2 du = dFdx(st)*.464, dv = dFdy(st)*.464;
    float scale = min(1.,.013 / max(.0000001, max(length(du),length(dv))));
    return textureGrad(uCirque,uv,du*scale,dv*scale).rgb;
  }
  float body(vec3 sampleColor) { return dot(sampleColor,vec3(.27,.61,.12)); }
  // Differential of the relief along both surface tangents. Works across
  // bark seams and slanted, mirrored rock projections without UV tangents.
  vec3 reliefNormal(vec3 N, vec3 surfacePoint, float relief) {
    vec3 X = normalize(dFdx(surfacePoint)), Y = normalize(dFdy(surfacePoint));
    vec3 u = cross(Y,N), v = cross(N,X);
    float det = dot(X,u);
    vec3 gradient = dFdx(relief)*u + dFdy(relief)*v;
    return normalize(N - sign(det)*gradient/max(.22,abs(det)));
  }
`;
const alpineFields = /* glsl */ `
  varying vec3 vMassif;
  uniform sampler2D uMinerals;
  uniform sampler2D uCanopy;
  uniform float uSnowLine;
  uniform float uCirrusClock;
`;

const surface = /* glsl */ `
  vec3 P = vMassif;
  vec3 terrainNormal = inverseTransformDirection(normal, viewMatrix);
  float up = terrainNormal.y;
  float height = P.y;
  // Wind across the plateau. The channels erode at different scales.
  vec2 gust = mat2(0.83, -0.55, 0.55, 0.83) * P.xz;
  vec4 strata = texture2D(uMinerals, vec2(P.x*.004 + P.z*.003, P.y*.006 - P.x*.001));
  vec4 field = texture2D(uMinerals, P.xz * .0059 + strata.ra*.042);
  vec4 grain = texture2D(uMinerals, gust * vec2(.046, .145));
  vec4 bedX = texture2D(uMinerals, vec2(P.z * .034, P.y*.087 + P.z*.009) + strata.ra*.08);
  vec4 bedZ = texture2D(uMinerals, vec2(P.x * .037, P.y*.071 - P.x*.012) - strata.ra*.06);
  vec4 bed = mix(bedX, bedZ, smoothstep(.21, .92, abs(terrainNormal.z)));
  vec4 micro = texture2D(uMinerals, (P.xz + vec2(P.y*.37, P.y*.71)) * .37);
  vec4 gully = texture2D(uMinerals, vec2(P.x*.026 + P.z*.018 - P.y*.0041,
                    P.y*.0079 + P.z*.0063) + (strata.ra -.5)*vec2(.106,.048));
  vec4 facets = texture2D(uMinerals, vec2(P.x*.048 - P.z*.043 + P.y*.011,
                    P.y*.027 + P.x*.019) + (gully.ra - .5)*vec2(.086,.147));
  float cover = texture2D(uCanopy, clamp((P.xz + vec2(801.5,1738.5)) / vec2(1536.,2688.),0.,1.)).r;
  float nearIce = (1. - smoothstep(-29.0, -28.82, height)) * smoothstep(.885, .998, up);
  float shear = (gully.r-.51)*.49 + (facets.r-.46)*.32 + (bed.r-.48)*.27 + (micro.a-.48)*.14;
  float flake = grain.r*.55 + grain.a*.19 + field.r*.26;
  float cold = smoothstep(-62., 16., height-uSnowLine + 38.*(field.r-.5) + 10.*(flake-.5));
  float alpine = smoothstep(19.,102.,height);
  float closeUp = 1. - smoothstep(36.,122.,length(vViewPosition));
  vec3 weights = abs(terrainNormal);
  weights *= weights * weights;
  weights /= max(.00001,weights.x+weights.y+weights.z);
  vec2 xRock = vec2(P.z - .35*P.y,P.y + .35*P.z);
  vec2 zRock = vec2(P.x + .53*P.y,P.y - .53*P.x);
  vec2 carve = (strata.ar-.5)*.114 + (gully.gr-.5)*.029;
  vec3 schist = weights.x*tileSample(xRock*.0092 + carve,GNEISS)
    + weights.z*tileSample(zRock*.0073 - carve,GNEISS)
    + weights.y*tileSample(gust*.0069 + carve,GNEISS);
  vec3 chip = weights.x*tileSample(xRock*.271 + .016*bed.ra,GNEISS)
    + weights.z*tileSample(zRock*.36 - .018*bed.ra,GNEISS)
    + weights.y*tileSample(gust*.271 + .017*bed.ra,GNEISS);
  vec3 crystals = tileSample(gust*.479 + .047*grain.rg, RIME);
  float fracture = smoothstep(.056,.273,body(schist));
  float stripping = (fracture-.5) * .46 * smoothstep(.25,.95,1.2-up);
  float ledge = 1.084 - .508*cold + shear*.81 + .041*alpine - stripping;
  float powder = smoothstep(ledge - .145, ledge + .17, up + (grain.r-.5)*.29);
  // Horizontal pockets sheltered by the branches retain blow-in. Leave
  // bare cleaves on the steeper parts of the same slope.
  float drift = smoothstep(.72,.954,up) * smoothstep(.32,.9,cover) * closeUp;
  powder = max(powder, drift * (.68 + .28*grain.r)*smoothstep(.08,.49,cold));
  float runnel = smoothstep(.53, .81, gully.g * .34 + facets.r * .66);
  powder = mix(powder, powder * (.86 + .14 * runnel), alpine * (1. - smoothstep(.71,1.,up)));
  // Fine cracks on a fractured cleave. Cool slate in shade, pale quartz on
  // the lip. A second exposure of the rock appears where the snow retreats.
  float quartz = smoothstep(.61,.92,bed.g) * smoothstep(.43,.73,strata.r);
  float seam = smoothstep(.018, .18, bed.g);
  vec3 slate = mix(vec3(.019,.026,.040), vec3(.159,.183,.21),
                    smoothstep(.13,.87, bed.r*.48 + strata.r*.36 + micro.a*.16));
  slate *= (.54 + .49*seam + .49*quartz) * (.63 + .49*grain.a + .23*facets.g);
  slate = mix(slate, vec3(.071,.067,.062)*(.47 + grain.a), (1.-cold)*smoothstep(.71,.97,up));
  float sastrugi = .444 + .52*flake + .23*micro.a + .16*gully.r;
  float shelter = cover * (.92 + .16*grain.r) * (1. - .32*drift*powder);
  sastrugi *= 1. - .26 * (1.-smoothstep(.06,.24,grain.g)) * grain.r;
  vec3 snow = mix(vec3(.51,.625,.779), vec3(.916,.946,.991), cold) * sastrugi;
  vec3 cleaveSurface = mix(schist,chip,closeUp);
  slate = mix(slate, cleaveSurface*vec3(.47,.585,.77), .69);
  snow *= mix(vec3(1.), .46 + crystals*.88,closeUp);
  snow *= mix(1.,.89+.27*fracture,alpine);
  vec3 moraine = mix(slate, snow, powder);
  moraine *= .84 + .21*gully.r + .17*facets.r;
  moraine *= 1. - alpine * (1.-smoothstep(.05,.48,facets.g))*.29;
  // Dark pressure ice with two generations of frost veins. A bank of opaque
  // wind crust accumulates asymmetrically over the lee end of the reservoir.
  float crack = max(field.b, grain.b * .52);
  float crust = smoothstep(.49,.735, field.r*.65 + flake*.35 + .09*crack);
  vec3 ice = mix(vec3(.027,.078,.129),vec3(.176,.306,.42),grain.r*.37 + field.r*.63);
  ice += vec3(.29,.43,.46) * crack;
  ice = mix(ice, snow, crust*.79);
  diffuseColor.rgb = mix(moraine, ice, nearIce) * (1.0 - .81*shelter);
  float stoneRough = .59 + .29*seam + .074*facets.a;
  float snowRough = .76 - .19*grain.a + .11*body(crystals)*closeUp;
  roughnessFactor = mix(mix(stoneRough,snowRough,powder),.14 + .47*crust + .13*grain.a,nearIce);
  vec3 slopeDetail = (vec3(bed.a, bed.r, bed.g) - .46) * mix(.39, .112, powder)
    + (vec3(grain.g, micro.r, grain.a) - .49) * .145 + (micro.agr - .47) * .136
    + (facets.arg - .49) * mix(.08,.54,alpine);
  slopeDetail = mix(slopeDetail, vec3(grain.a-.5,0.,grain.r-.5)*.037,nearIce);
  normal = normalize(normal + mat3(viewMatrix) * slopeDetail);
  normal = reliefNormal(normal,-vViewPosition,
    (1.-nearIce) * mix(1.37*body(cleaveSurface),.51*body(crystals)*closeUp,powder));
  vec3 eye = normalize(cameraPosition - P);
  float grazing = pow(clamp(1. - dot(eye,terrainNormal), 0., 1.), 3.);
  totalEmissiveRadiance += nearIce * (1.0-crust) * grazing * vec3(.114, .155, .212);
  // The final band of alpenglow is visible only above the cloud deck.
  float rimLight = smoothstep(.08, .83, dot(terrainNormal, vec3(-.48,.22,-.85)));
  float sunset = smoothstep(309., 466., height + 67.*(strata.g-.34));
  totalEmissiveRadiance += vec3(1.18,.361,.093) * sunset * (.12 + rimLight) * (.19 + .81*powder);
`;

// Stratus gathers between the top of the forest and the glacier. Sample
// the same moving cloud layer on the sightline to tree and rock fragments.
// Rolling tongues form where wind is channelled between the southern spurs.
export const cloudLayer = /* glsl */ `
  float vapour(vec3 p) {
    vec2 horizontal = p.xz + uCirrusClock*vec2(1.34,-.48);
    vec4 drift = texture2D(uMinerals,horizontal*vec2(.00058,.00074));
    vec2 curl = horizontal * vec2(.0019,.0026) + (drift.ra-.5)*.13;
    vec2 noisePair = texture2D(uMinerals,curl + vec2(.0,.0028)*p.y).ra;
    float basin = smoothstep(137.,366.,p.z) * (1.-smoothstep(659.,891.,p.z));
    float lift = 87. + (drift.r-.5)*103. + (noisePair.x-.5)*34. - basin*18.;
    float depth = 1. - smoothstep(.0,27.+39.*drift.a,abs(p.y - lift));
    float density = .16 + .56*basin;
    return depth * smoothstep(.13,.65,.58*drift.r+.42*noisePair.x) * density;
  }
  float stratus(vec3 terrain,vec3 eye) {
    vec3 ray = terrain - eye;
    float span = length(ray);
    float strength = smoothstep(204.,385.,span);
    if (strength == 0.) return 0.;
    vec3 sampleB = eye + ray*min(.97,542./span);
    vec3 sampleA = eye + ray*min(.74,358./span);
    float front = vapour(sampleA), back = vapour(sampleB);
    return strength * (front + (1. - front) * back);
  }
`;

// Exponential ground haze rolls off with altitude. Keep distant approaches
// legible in clearing weather, while the storm can still hide the summits.
const fog = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float altitude = smoothstep(45.,330.,height);
      float attenuation = mix(1.,.208,altitude);
      float veil = fogDensity*vFogDepth*attenuation;
      float layer = 1.-smoothstep(0.,59.,abs(height - 112. - (strata.r-.5)*124.));
      float wisps = texture2D(uMinerals, vec2(gust.x*.00089 + uCirrusClock*.0015, P.y*.0067 + gust.y*.00058)).r;
      float tendril = layer * smoothstep(.24,.75,wisps) * smoothstep(172.,585.,vFogDepth);
      float fogFactor = 1. - exp(-veil*veil - tendril*.825);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*vec3(.83,.87,.95), stratus(P,cameraPosition));
  #endif
`;

export function makeGeology(snowLine: number, features: Cover[], cirque: THREE.Texture) {
  cirque.colorSpace = THREE.SRGBColorSpace;
  cirque.anisotropy = 4;
  const mineral = mineralMap(), shade = canopyMap(features);
  const clock = { value: 0 };
  // Make custom maps visible to the host's shared inventory and recovery
  // traversal, including when the context is lost before the first draw.
  const material = Object.assign(new THREE.MeshStandardMaterial({
    name: "Gneiss, windslab and pressure ice",
  }), { mineralMap: mineral, canopyMap: shade, cirque });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCirque = { value: cirque };
    shader.uniforms.uMinerals = { value: mineral };
    shader.uniforms.uCanopy = { value: shade };
    shader.uniforms.uSnowLine = { value: snowLine };
    shader.uniforms.uCirrusClock = clock;
    shader.vertexShader = "varying vec3 vMassif;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvMassif = position;",
    );
    shader.fragmentShader = atlasSampling + alpineFields + cloudLayer + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + surface)
      .replace("#include <fog_fragment>", fog);
  };
  material.customProgramCacheKey = () => "whiteout.glacial";
  const stone = Object.assign(new THREE.MeshStandardMaterial({
    name: "Sheared outcrops", vertexColors: true, roughness: .83, flatShading: true,
  }), { mineralMap: mineral, cirque });
  stone.customProgramCacheKey = () => "whiteout.talus";
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.uCirque = { value: cirque };
    shader.uniforms.uMinerals = { value: mineral };
    shader.vertexShader = "varying vec3 vTalus;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vec3 fault = instanceMatrix[3].xyz;
      float dip = sin(fault.x*3.1 + fault.z*.49);
      float wedge = dot(position.xz,vec2(.081*dip,.146*cos(fault.z*1.23)));
      transformed.y += wedge * (1. - .4*position.y);
      transformed.xz += vec2(.184*dip,-.121*cos(fault.x*.64)) * position.y;
      transformed.xz *= 1. + .109*sin(position.y*6.+fault.x) + .145*wedge;
      vTalus = (instanceMatrix * vec4(transformed,1.)).xyz;`,
    );
    shader.fragmentShader = atlasSampling + "varying vec3 vTalus; uniform sampler2D uMinerals;\n" + shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      vec2 bedding = vec2(vTalus.x + .67*vTalus.z, 1.52*vTalus.y - .34*vTalus.x);
      vec4 block = texture2D(uMinerals, bedding * .14);
      vec4 chips = texture2D(uMinerals, vTalus.xz*.41 + vTalus.yy*.57);
      vec3 quartz = tileSample(bedding*vec2(.38,.18)+chips.ra*.031,GNEISS);
      vec2 faults = vec2(vTalus.z-.31*vTalus.x,vTalus.y + .22*vTalus.z);
      quartz = mix(quartz,tileSample(faults*.31,GNEISS),smoothstep(.19,.73,block.r));
      vec3 crystals = tileSample(vTalus.xz*.7 + vTalus.yy*.37,RIME);
      float exposed = 1.-smoothstep(.112,.48,diffuseColor.b + (chips.a-.5)*.19);
      float quartzVein = (1.-smoothstep(.02,.12,block.g)) * smoothstep(.41,.61,block.r);
      diffuseColor.rgb *= mix(.86 + .23*chips.a, .51 + .67*block.r + .36*chips.a, exposed);
      diffuseColor.rgb += vec3(.112,.121,.14) * exposed * quartzVein;
      diffuseColor.rgb = mix(diffuseColor.rgb*(.37+.992*crystals),diffuseColor.rgb*.31+quartz*.64,exposed);
      normal = normalize(normal + mat3(viewMatrix) * ((chips.arg - .47) * (.09 + .27*exposed)));
      normal = reliefNormal(normal,-vViewPosition,mix(body(crystals)*.65,body(quartz)*1.6,exposed));
      float runoff = exposed * (1.-smoothstep(1.,16.,vTalus.y)) *
        smoothstep(.28,.73,block.r*.61+chips.a*.54 + .21*quartzVein);
      diffuseColor.rgb *= 1. - .38*runoff;
      roughnessFactor = .556 + .112*exposed + .17*block.a + .14*body(quartz) - .434*runoff;`,
    );
  };
  return { material, stone, clock };
}
