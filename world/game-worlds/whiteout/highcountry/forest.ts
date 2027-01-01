import * as THREE from "three";
import { nearestRoad, roadAt, sites } from "../district";
import { ease, hash, isFrozenLake, nearCut, noise, sampleGround, tailDistance, tailSection } from "./relief";
import { outcrop, spruce } from "./sculpt";
import { atlasSampling, cloudLayer } from "./geology";

type NaturalFeature = {
  x: number; y: number; z: number; r: number; shade: number;
  kind: "spruce" | "stone"; width: number; height: number;
  angle: number; tint: number;
};
const hamlets = Object.values(sites);
function clearance(x: number, z: number, margin: number) {
  if (x > -41 - margin && x < 60 + margin && z > -235 - margin && z < -170 + margin) return false;
  if (x > -397 && x < -264 && z > -285 && z < -22) return false;
  if (x > -58 && x < -11 && z > -113 && z < 60) return false;
  // Leave the cable right of way clear, especially on the low approach.
  if (x > -165 && x < 75 && Math.abs(z - (x * 1.115 - 265)) < 13 + margin) return false;
  if (tailDistance(x,z) < margin + 2.3 || isFrozenLake(x, z)) return false;
  for (const site of hamlets) {
    if ((site.x - x) ** 2 + (site.z - z) ** 2 < (35 + margin) ** 2) return false;
  }
  if (!nearCut(x,z)) return true;
  const foot = nearestRoad(x, z);
  const aroundTown = foot.id === "village" || foot.id === "depot";
  return foot.distance > (aroundTown ? 32 : 16) + margin;
}

function scatter() {
  const features: NaturalFeature[] = [];
  function plant(x: number, z: number, stone: boolean, size: number, tall: number, angle: number, tint: number, y = sampleGround(x,z)) {
    const radius = (stone ? .847 : .253) * size;
    const width = stone ? size : size * (1.35 - .38 * tint);
    features.push({ x, y, z, r: radius, shade: width * (stone ? 2.09 : 5.35),
      width, height: tall, kind: stone ? "stone" : "spruce", angle, tint });
  }
  // Wind-sheltered banks carry mature spruce. Broad strips are left open in
  // the slide path and in the exposed cut between the relay and the col.
  for (let a = -57; a < 68; a++) {
    for (let b = -167; b < 36; b++) {
      const x = (a + .12 + hash(a, b, 31) * .76) * 10;
      const z = (b + .12 + hash(a, b, 39) * .76) * 10;
      const density = .442 + .49 * noise(x / 112, z / 132) + .38 * noise(z / 47, x / 29);
      if (hash(a, b, 61) > density) continue;
      if (x > 17 && x < 150 && z > -703 && z < -606) continue;
      if (x > 100 && x < 431 && z > -972 && z < -726 && hash(a, b, 708) < .77) continue;
      if (x > 12 && x < 43 && z > -39 && z < 0) continue;
      if (x > -95 && x < -14 && z > -310 && z < -155) continue;
      if (!clearance(x, z, 1.1)) continue;
      const y = sampleGround(x, z);
      const hazard = ease(135, 225, y);
      if (hash(a, b, 12) < hazard || y < -28.7) continue;
      const steepness = Math.max(Math.abs(sampleGround(x + 2, z) - y), Math.abs(sampleGround(x, z + 2) - y)) / 2;
      if (steepness > 1.46) continue;
      const height = (.56 + hash(a, b, 14) * .83) * (1 - .42 * hazard);
      const size = height * (.75 + hash(a, b, 17) * .52);
      plant(x, z, false, size, height, hash(a, b, 53) * 6.28, .6 + .49 * hash(a, b, 481), y);
    }
  }
  // Secondary growth along the lake. The avalanche chutes carry a dense
  // young stand with occasional veteran seed trees rising out of it.
  for (let a = -135; a < -7; a++) {
    for (let b = -174; b < 36; b++) {
      const x = (a + hash(a,b,122)) * 5.7, z = (b + hash(a,b,428)) * 5.7;
      const slope = noise(x/75, z/63) + .69 * noise(x/23, z/38);
      if (slope * .57 + .36 < hash(a,b,29)) continue;
      if (x > -101 && z > -310 && z < -130) continue;
      if (!clearance(x,z,1.3)) continue;
      const altitude = sampleGround(x,z);
      if (altitude < -28.8 || altitude > 212 || altitude > 157 + hash(a,b,731)*54) continue;
      if (Math.abs(sampleGround(x+1,z)-altitude) > .99) continue;
      const tall = (.41 + hash(a,b,236)**1.5 * 1.18) * (1 - .36*ease(93,192,altitude));
      const width = tall * (.84 + .47*hash(a,b,810));
      plant(x,z,false,width,tall,hash(a,b,739)*6.28,.56 + .62*hash(a,b,738),altitude);
    }
  }
  // The upper belt extends behind the depot. Broad, diagonal avalanche
  // clearings break the edge against the farther glacial cirque.
  for (let i=-84;i<61;i++) {
    for (let j=44;j<95;j++) {
      const x = (i + hash(i,j,104))*8, z = (j + hash(i,j,192))*8;
      const grove = noise(x/103,z/61) + .59*noise((x+.45*z)/39,z/39);
      if (.47 + .81*grove < hash(i,j,323)) continue;
      const y = sampleGround(x,z);
      if (y > 131 + 74*hash(i,j,183) || y < 1) continue;
      const height = (.59 + hash(i,j,448)*.98) * (1 - .46*ease(99,202,y));
      plant(x,z,false,height*(.85+.3*hash(i,j,204)),height,hash(i,j,217)*6.28,.62+.42*hash(i,j,341),y);
    }
  }
  // A stand of young trees and windthrows above the approach frames the
  // lit gallery. Several age classes interrupt the edge of the forest.
  for (const [x, z, h, w] of [[19.4,-23,1.52,1.4],[26,-17,1.08,.95],[32,-32,1.26,1.19],[38,-15,.77,.94]]) {
    plant(x, z, false, w, h, x * .08, .88);
  }
  for (const [x,z,h,w] of [[18.6,-18,.29,.47],[20.3,-26,.72,.82],[23.8,-25.7,.36,.53],
    [19,-29.4,.28,.41],[21.8,-28,.85,.68],[21.4,-33,.48,.73],[28.8,-31.8,1.19,1.05],
    [24.6,-22.4,.58,.67],[22.8,-15.7,1.35,1.22],[27.1,-28.2,.83,.71],[32.44,-27,1.41,1.05]]) {
    plant(x,z,false,w,h,z,.92);
  }
  // Mature lake-side firs are close to the driver on the return journey.
  for (const [x,z,h,w] of [[-26,-21,1.16,1.26],[-25,-17,1.09,1.27],[-21,-12,1.19,1.25],
    [-18,-6,.73,.84],[-23,-8,.83,1.13],[-26,-2,1.22,1.31],[-19,3,1.05,1.06],
    [-32,-18,1.39,1.48],[-30,-13,1.19,1.29],[-32,3,1.36,1.29],[-32,11,1.41,1.2],
    [-27,7,1.17,1.28],[-22,12,.82,.83],[-31,16,1.11,1.08],[-23,17,.95,1.3],
    [-20,26,1.25,1.23],[-27,32,1.21,1.04],[-22,39,1.13,1.17],[-28,47,1.34,1.31],
    [-35,-24,1.87,1.41],[-38,-13,1.66,1.52],[-35,-7,1.77,1.69],[-36,2,1.52,1.46],
    [-34,-11,.84,1.1],[-28,-25,1.11,1.02],[-28,18,.62,.76],[-24,28,.72,.79]]) {
    plant(x,z,false,w,h,z,.76+.23*hash(x,z,14));
  }
  // Spruce seedlings colonise only sheltered parts of the far lip. Leave
  // the ice scours between stands open all the way to the water.
  const lip = features.filter(p => p.x < -56 && p.x > -136 && p.z < -48 && p.z > -211);
  for (const [centre,count,h] of [[-71,5,.8],[-94,9,1.13],[-110,11,1.32],[-122,7,.87],[-136,6,1.1],
    [-148,7,1.2],[-159,5,.73],[-174,12,.95]]) {
    for (let i=0;i<count;i++) {
      const z = centre + (i-count*.5)*1.99 + hash(i,centre,37);
      const x = tailSection(z).left-4.4-10.4*hash(i,centre,12);
      if (lip.some(p => (p.x-x)**2 + (p.z-z)**2 < 9)) continue;
      const height = h*(.48+.73*hash(i,centre,22));
      plant(x,z,false,height*(.89+.25*hash(i,centre,44)),height,z,.71+.28*hash(i,centre,7));
      lip.push(features[features.length-1]);
    }
  }
  // Scoured points on the outside of the channel retain tilted plates of
  // schist under the trees. The lower blocks interrupt the waterline.
  for (const centre of [-69,-84,-105,-124,-151,-159,-188]) {
    for (let i=0;i<10;i++) {
      const z = centre + (hash(i,centre,81)-.5)*12.4;
      const size = .42 + 2.13*hash(i,centre,64)**1.5;
      const x = tailSection(z).left - (i < 3 ? .36 : 1.14 + 4.98*hash(i,centre,77));
      plant(x,z,true,size,size*(.53+.47*hash(i,centre,49)),z*.26,.63+.19*hash(i,centre,14));
    }
  }

  // Fractured talus accumulates in loose, asymmetric fans, with occasional
  // outliers. The same surveyed blocks stop the vehicle from any direction.
  for (let i = 0; i < 644; i++) {
    const cx = -465 + hash(i, 5) * 981, cz = -1560 + hash(i, 6) * 1810;
    if (noise(cx / 57, cz / 83) < -.38) continue;
    const scale = .85 + hash(i, 43) ** 2 * 3.65;
    for (let j = 0; j < 4; j++) {
      const x = cx + (hash(i, j, 122) - .5) * j * 4.5;
      const z = cz + (hash(i, j, 202) - .5) * j * 5.4;
      const width = scale / (1 + j * .48);
      if (!clearance(x, z, width) || x > -92 && x < -22 && z > -302 && z < -145) continue;
      plant(x, z, true, width, width * (.58 + hash(i, j, 216) * .91),
        hash(i, j, 131) * 6.28, .67 + .58 * hash(i, j, 463));
    }
  }
  for (const [x, z, w, h] of [[24,-30,3.2,2.03],[25,-34,2.75,2.17],[20.8,-20,1.43,.94],[34,-45,6.1,7],
    [18.7,-23.7,1.06,.63],[22.8,-31,2.6,1.86],[21.6,-35.7,1.8,1.21],[17.7,-25.3,.97,.66]]) {
    plant(x, z, true, w, h, z, .88);
  }
  // Masses pull away from the cliff in steps. Their small debris thins
  // out toward the 11.4 m service corridor, which stays unobstructed.
  for (const [s,d,r,h] of [[27.8,14.8,1.3,1.61],[31.7,16.6,2.6,2.23],[36.3,17.6,2.51,2.31],
    [40.4,16.2,1.92,2.9],[42.1,19.1,3.1,4.1],[23.1,15.6,1.32,.93],[33.8,14.1,.87,.92]]) {
    const p = roadAt("valley",s,d);
    plant(p.x,p.z,true,r,h,s,.66+.21*hash(s,d));
  }
  for (let i=0;i<47;i++) {
    const s = 18+23*hash(i,53);
    const w = .1+.76*hash(i,31)**1.26;
    const d = 12.13 + 1.34*w + 2.9*hash(i,36);
    const p = roadAt("valley",s,d);
    plant(p.x,p.z,true,w,w*(.63+hash(i,43)),i,.54+.37*hash(i,46));
  }
  return features;
}

// The placement list is immutable for one edition, independent of the snow
// setting and camera. Colliders remain available before the first render.
let planted: NaturalFeature[] | undefined;
export function naturalFeatures() {
  return planted ??= scatter();
}
export function naturalColliders() {
  return naturalFeatures().map(({ x, z, r }) => ({ x, z, r }));
}

export function plantHighcountry(scene: THREE.Scene, snowLine: number, clock: { value: number }, stoneMaterial: THREE.Material, entries: NaturalFeature[], cirque: THREE.Texture, mineral: THREE.Texture) {
  const snowfall = 1 - .82 * ease(-5, 84, snowLine);
  const distantMaterial = new THREE.MeshLambertMaterial({
    name: "Forested snow line", vertexColors: true, side: THREE.DoubleSide,
  });
  distantMaterial.onBeforeCompile = shader => {
    shader.uniforms.uCirrusClock = clock;
    shader.uniforms.uMinerals = {value:mineral};
    shader.vertexShader = "varying vec3 vCrown;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n vCrown = (instanceMatrix * vec4(position,1.)).xyz;");
    shader.fragmentShader = "varying vec3 vCrown; uniform float uCirrusClock; uniform sampler2D uMinerals;\n" +
      cloudLayer + shader.fragmentShader.replace("#include <fog_fragment>", `
        #include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor*vec3(.83,.87,.95), stratus(vCrown,cameraPosition));
        #endif
      `);
  };
  distantMaterial.customProgramCacheKey = () => "whiteout.canopy";
  const spruceMaterial = Object.assign(new THREE.MeshStandardMaterial({
    name: "Silver fir and spruce · winter coat", vertexColors: true, side: THREE.DoubleSide,
  }),{cirque});
  spruceMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.gustTime = clock;
    shader.uniforms.uCirque = {value:cirque};
    shader.vertexShader = "uniform float gustTime; varying vec3 vBough; varying float vLoad;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vBough = position;vLoad=1.;
      #ifdef USE_INSTANCING
        vec2 root = instanceMatrix[3].xz;
        float seed = dot(root,vec2(.7547,.417));
        float phase = dot(root,vec2(.17,.081)) + gustTime*1.73;
        float tip = smoothstep(.06,1.18,length(position.xz));
        // Wind shears the crowns and strips particular limbs. Leave the foot
        // of each trunk fixed to its surveyed contact and collision circle.
        float branchLoad = tip*sin(seed+dot(position.xz,vec2(.93,-.64))+.81*position.y);
        vLoad = .8+.26*branchLoad+.16*sin(seed);
        float exposure = sin(seed + .67*position.y);
        float twist = .21*exposure + .083*cos(1.31*position.y - .39*seed);
        transformed.xz = mat2(cos(twist),-sin(twist),sin(twist),cos(twist))*transformed.xz;
        transformed.xz *= 1.+.18*branchLoad + .106*tip*exposure;
        transformed.y -= tip*(.16+.28*branchLoad+.23*cos(seed+position.y*.53));
        // Torque varies with branch exposure. A short, higher frequency
        // response in the thin outer shoots follows the main bend.
        float flutter = tip * (.024*sin(3.31*phase+position.y*1.45)+.041*branchLoad);
        transformed.xz += vec2(position.z,-position.x) * flutter;
        transformed.y += .73*flutter;
        transformed.x += .0028*position.y*position.y*sin(seed);
        float flex = smoothstep(1.,13.,position.y);
        transformed.x += (.065*sin(phase) + .023*sin(phase*2.26))*flex;
        transformed.z += .042*cos(phase*.73)*flex;
      #endif`,
    );
    shader.fragmentShader = atlasSampling + "varying vec3 vBough; varying float vLoad;\n" + shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      float bark = smoothstep(.002,.011,diffuseColor.r - diffuseColor.g);
      float icing = smoothstep(.085,.365,diffuseColor.b);
      vec2 branch = vBough.xz + vBough.y*vec2(.49,.67);
      vec3 leafColor = tileSample(branch*1.74, FIR);
      vec3 fogSnow = tileSample(branch*1.23, RIME);
      vec2 stem = vec2(atan(vBough.z,vBough.x-.0013*vBough.y*vBough.y)*.31831,vBough.y*.817);
      vec3 trunkColor = tileSample(stem,BARK);
      vec3 detail = mix(leafColor,trunkColor,bark);
      vec3 wet = diffuseColor.rgb*(.61+detail*2.3) + detail*mix(.19,.52,bark);
      float rime = smoothstep(.56,.88,body(fogSnow)) * smoothstep(.068,.24,body(leafColor));
      wet += vec3(.064,.084,.103) * rime * vLoad * (1. - bark);
      diffuseColor.rgb = mix(wet,diffuseColor.rgb*(.41+.95*fogSnow)*max(.29,vLoad),icing);
      roughnessFactor = mix(.69 + .21*bark - .29*body(detail),.81 - .23*body(fogSnow),icing);
      normal = reliefNormal(normal, -vViewPosition, mix(body(detail)*1.37,body(fogSnow)*.55,icing));`,
    );
  };
  spruceMaterial.customProgramCacheKey = () => "whiteout.bark";
  const group = new THREE.Group();
  group.name = "La Forêt Grise · boughs and erratics";
  scene.add(group);
  const trunks = entries.filter(e => e.kind === "spruce");
  const stones = entries.filter(e => e.kind === "stone");
  function batch(geo: THREE.BufferGeometry, material: THREE.Material, count: number, shadows = false) {
    const object = new THREE.InstancedMesh(geo, material, count);
    object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    object.castShadow = shadows;
    object.receiveShadow = shadows;
    object.count = 0;
    group.add(object);
    return object;
  }
  // Bucket distant silhouettes by location so the renderer can cull them
  // behind the camera. Only near and middle ranges are regrouped on approach.
  const near = batch(spruce(0, snowfall), spruceMaterial, trunks.length, true);
  const close = batch(spruce(.5, snowfall), spruceMaterial, trunks.length);
  const middle = batch(spruce(1, snowfall), spruceMaterial, trunks.length);
  const detailedRock = batch(outcrop(0, snowfall), stoneMaterial, stones.length, true);
  const distantRock = batch(outcrop(1, snowfall), stoneMaterial, stones.length);
  const farShape = spruce(2, snowfall);
  const horizonShape = spruce(3, snowfall);
  const blocks = new Map<number, NaturalFeature[]>();
  for (const tree of trunks) {
    const k = Math.floor(tree.x / 224) * 65536 + Math.floor(tree.z / 224);
    const block = blocks.get(k);
    if (block) block.push(tree);
    else blocks.set(k, [tree]);
  }
  const groves = Array.from(blocks.values(), trees => ({
    trees, mesh: batch(farShape, distantMaterial, trees.length), nearest: Infinity,
    x: (Math.floor(trees[0].x / 224) + .5) * 224,
    z: (Math.floor(trees[0].z / 224) + .5) * 224,
  }));
  const matrix = new THREE.Matrix4(), color = new THREE.Color(), scale = new THREE.Vector3();
  function add(object: THREE.InstancedMesh, entry: NaturalFeature) {
    matrix.makeRotationY(entry.angle);
    const age = entry.kind==="spruce" ? .92+.18*Math.sin(.81*entry.x+.54*entry.z) : 1;
    matrix.scale(scale.set(entry.width, entry.height*age, entry.width * (.79 + .24 * entry.tint)));
    matrix.setPosition(entry.x, entry.y - .12, entry.z);
    object.setMatrixAt(object.count, matrix);
    object.setColorAt(object.count++, color.setScalar(entry.tint));
  }
  function upload(mesh: THREE.InstancedMesh) {
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  let lastX = Infinity, lastZ = Infinity, lastDetail = 1, lastFog = 0;
  return (x: number, z: number, detail: number, moved: boolean) => {
    const fog = scene.fog instanceof THREE.FogExp2 ? scene.fog.density : .0013;
    if (!moved && (lastX - x) ** 2 + (lastZ - z) ** 2 < 25 && detail === lastDetail && Math.abs(fog - lastFog) < .00025) return;
    lastX = x; lastZ = z; lastDetail = detail; lastFog = fog;
    const visibility = Math.min(950 * Math.sqrt(detail), 1.86 / Math.max(.001, fog)) + 100;
    near.count = close.count = middle.count = detailedRock.count = distantRock.count = 0;
    for (const grove of groves) {
      const d = Math.hypot(x - grove.x, z - grove.z);
      // Each 224 m grove extends up to 159 m from its centre.
      if (d > visibility) { grove.mesh.visible = false; grove.nearest = Infinity; continue; }
      grove.mesh.geometry = d > 570 * Math.sqrt(detail) ? horizonShape : farShape;
      if (!moved && d > 326 && grove.nearest > 326 && grove.nearest !== Infinity) {
        grove.mesh.visible = true;
        continue;
      }
      grove.nearest = d;
      grove.mesh.count = 0;
      for (const tree of grove.trees) {
        const rangeSq = (x - tree.x) ** 2 + (z - tree.z) ** 2;
        const jitter = (.84 + .21 * tree.tint) * detail;
        const individual = 15 + 10.5 * Math.min(1.45, tree.height);
        const stand = Math.abs(tree.x)<36 && tree.z>-56 && tree.z<70;
        const lip = tree.x < -21 && tree.x > -127 && tree.z < -31 && tree.z > -198;
        const meadow = tree.x > 12 && tree.x < 178 && tree.z > 86 && tree.z < 267;
        const closeLimit = stand ? 101*Math.sqrt(detail) : lip ? 107+27*detail : (30 + 19*tree.height)*jitter;
        const middleLimit = lip ? 218 : meadow ? 227*Math.sqrt(detail) : 148*jitter;
        add(rangeSq < (individual * jitter) ** 2 ? near : rangeSq < closeLimit**2 ? close :
          rangeSq < middleLimit**2 ? middle : grove.mesh, tree);
      }
      upload(grove.mesh);
    }
    for (const block of stones) {
      const d2 = (block.x - x) ** 2 + (block.z - z) ** 2;
      if (d2 < ((310 + block.width * 36) * Math.sqrt(detail)) ** 2) {
        add(d2 < ((65 + block.width * 11) * detail) ** 2 ? detailedRock : distantRock, block);
      }
    }
    upload(near); upload(close); upload(middle); upload(detailedRock); upload(distantRock);
  };
}
