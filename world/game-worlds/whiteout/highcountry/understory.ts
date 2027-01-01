import * as THREE from "three";
import { nearestRoad } from "../district";
import { hash, isFrozenLake, noise, sampleGround } from "./relief";
import { atlasSampling } from "./geology";
import { Sculpture, bark, granite, snow } from "./sculpt";
import type { Tint } from "./sculpt";

type Cell = { x: number; z: number; size: number; lod: number };
const straw: Tint = [.29, .187, .087];
const shadow: Tint = [.093, .13, .19];

// Powder melts against dark stems, leaving a low rim around a damp pocket.
// Survey the crossfall at the root so the lower ring stays inside the bank.
function rootPocket(g: Sculpture, x: number, y: number, z: number, radius: number, seed: number) {
  const along = (sampleGround(x+radius,z)-sampleGround(x-radius,z))*.5;
  const across = (sampleGround(x,z+radius)-sampleGround(x,z-radius))*.5;
  if (Math.abs(along)+Math.abs(across) > radius*.52) return;
  const hollow = g.point(x,y+.012,z,shadow,.39);
  const lip: number[] = [], rim: number[] = [], skirt: number[] = [];
  for (let i=0;i<8;i++) {
    const a = i*.7854 + hash(seed,i,276)*.295;
    const u = Math.cos(a)*(.7+.42*hash(i,seed,92));
    const v = Math.sin(a)*(.68+.51*hash(i,seed,119));
    const slope = u*along + v*across;
    const shade = .63 + .14*u + .12*v + .13*hash(i,seed,267);
    const rise = radius*(.079+.079*hash(seed,i,72));
    skirt.push(g.point(x+radius*u,y+slope-radius*.52,z+radius*v,snow,shade));
    rim.push(g.point(x+radius*u*.79,y+slope*.79+rise,z+radius*v*.79,snow,shade));
    lip.push(g.point(x+radius*u*.31,y+slope*.31+rise*.41,z+radius*v*.31,shadow,shade));
  }
  g.join(skirt,rim); g.join(rim,lip); g.cap(lip,hollow);
}

// Woody stems and forked buds of a willow growing out of a snow pocket.
function willow(g: Sculpture, x: number, y: number, z: number, seed: number, scale = 1) {
  const tint: Tint = [.117,.068,.043];
  rootPocket(g,x,y,z,scale*(.48+.21*hash(seed,41)),seed);
  function shoot(base: THREE.Vector3, tip: THREE.Vector3, r: number) {
    const axis = tip.clone().sub(base).normalize();
    const v = new THREE.Vector3(axis.y,-axis.x,0).normalize();
    const u = v.clone().cross(axis);
    const root: number[] = [], taper: number[] = [];
    for (let n=0;n<3;n++) {
      const radial = u.clone().multiplyScalar(r*Math.cos(n*2.0944)).addScaledVector(v,r*Math.sin(n*2.0944));
      const p = base.clone().add(radial), q = tip.clone().addScaledVector(radial,.43);
      root.push(g.point(p.x,p.y,p.z,tint,.55));
      taper.push(g.point(q.x,q.y,q.z,tint,1.27));
    }
    g.join(root,taper);
  }
  for (let j=0;j<8;j++) {
    const a = j*2.39996 + hash(j,seed)*.61 + hash(seed,110)*6.283;
    const l = scale*(.49 + .59*hash(seed,j,33));
    const reach = l*(.18 + hash(seed,j,27)*.61);
    const dx = Math.cos(a), dz = Math.sin(a);
    const gust = l*(.061+.19*hash(j,seed,24));
    const root = new THREE.Vector3(x + dx*.104*scale,y-.21,z + dz*.104*scale);
    const knee = new THREE.Vector3(x + reach*.64*dx,y+l*.35,z + reach*.57*dz);
    const bud = new THREE.Vector3(x + reach*dx + gust,y+l*.79,z + reach*dz + gust*.34);
    shoot(root,knee,.023*scale); shoot(knee,bud,.013*scale);
    for (let side=-1;side<=1;side+=2) {
      const base = knee.clone().lerp(bud,.29 + .21*side + .19*hash(j,seed,side*94));
      const end = base.clone().add(new THREE.Vector3(dx*.19 + side*dz*.12,.19,dz*.18 - side*dx*.127)
        .multiplyScalar(scale*(.59+.74*hash(seed,j,side*35))));
      shoot(base,end,.009*scale);
    }
  }
}

// A tuft of bent alpine sedge. Fresh tips catch the headlights; the bases
// use the shorter, cellulose-grey colour of last year's growth.
function sedge(g: Sculpture, x: number, y: number, z: number, length: number, seed: number, lod: number) {
  const stalks = lod ? 5 : 11;
  for (let i = 0; i < stalks; i++) {
    const a = i * 2.397 + seed;
    const dx = Math.sin(a), dz = Math.cos(a);
    const l = length * (.4 + .74 * hash(i, seed));
    const w = .005 + .014 * hash(i, seed, 3);
    const lean = l * (.18 + .73 * hash(i, seed, 4));
    const px = x + dx * lean * .23, pz = z + dz * lean * .23;
    const topX = px + dx * lean + .11 * l, topZ = pz + dz * lean;
    const rootA = g.point(px - dz * w, y - .25, pz + dx * w, bark);
    const rootB = g.point(px + dz * w, y - .25, pz - dx * w, bark);
    const tip = g.point(topX, y + l * .72, topZ, i % 3 ? straw : snow, .84);
    if (lod) g.faces.push(rootA, rootB, tip);
    else {
      const kx = px + dx * lean * .32, kz = pz + dz * lean * .32;
      const middleA = g.point(kx - dz * w, y + l * .56, kz + dx * w, straw, .94);
      const middleB = g.point(kx + dz * w, y + l * .56, kz - dx * w, straw, .69);
      g.faces.push(rootA, rootB, middleB, rootA, middleB, middleA, middleA, middleB, tip);
    }
  }
}

// Snow compacted by the plough fractures into clods. Their long axes follow
// the cut, unlike the gravel shed from the cliff farther up the verge.
function clod(g: Sculpture, x: number, y: number, z: number, width: number, yaw: number, seed: number, packed: boolean) {
  const n = 7;
  const lower: number[] = [], upper: number[] = [];
  const dx = Math.sin(yaw), dz = -Math.cos(yaw);
  const length = width * (.87 + hash(seed, 29) * 1.9);
  const height = width * (.44 + hash(seed, 49) * .51);
  const tint = packed ? snow : granite;
  for (let i = 0; i < n; i++) {
    const a = i * 6.283 / n;
    const r = .63 + .58 * hash(i, seed, 233);
    const f = Math.cos(a) * length * r, s = Math.sin(a) * width * r;
    const ux = dx * f - dz * s, uz = dz * f + dx * s;
    lower.push(g.point(x + ux, y - width * .65, z + uz, shadow, .44));
    upper.push(g.point(x + ux * .77, y + height * (.28 + .61 * hash(i, seed, 19)), z + uz * .74,
      tint, .41+.54*hash(i,seed,73)));
  }
  g.join(lower, upper);
  g.cap(upper, g.point(x + dx * width * .13, y + height, z + dz * width * .13, tint, 1.12));
}

export function loadHighcountryCell({ x, z, size, lod }: Cell, cirque: THREE.Texture) {
  const g = new Sculpture();
  const seed = Math.floor(hash(x, z, 87) * 2147483647);
  // The lee of the entrance fir catches a patch of willow and broken
  // crust. Anchor each individual stem and clod in the same local relief.
  if (lod === 0 && x < 21 && x+size > 14 && z < -16 && z+size > -25) {
    for (const [u,v,h] of [[14.53,-17.77,.91],[15.21,-18.11,.49],[17.77,-21.18,.53]]) {
      if (u < x || u >= x+size || v < z || v >= z+size) continue;
      willow(g,u,sampleGround(u,v),v,Math.floor(u*132),h);
    }
    for (let n=0;n<15;n++) {
      const a = 1.17 + 1.73*hash(n,259);
      const r = .51 + .71*hash(n,212);
      const u = 19.4 + Math.cos(a)*r, v = -23 + Math.sin(a)*r;
      if (u < x || u >= x+size || v < z || v >= z+size) continue;
      clod(g,u,sampleGround(u,v),v,.078+.118*hash(n,233),a+.49,174+n,n%5!==1);
    }
  }
  const count = Math.ceil(size * size / (lod === 0 ? 8.2 : lod === 1 ? 26 : 73));
  for (let i = 0; i < count; i++) {
    const px = x + hash(i, seed, 18) * size;
    const pz = z + hash(i, seed, 33) * size;
    const road = nearestRoad(px, pz);
    const verge = road.distance - road.width / 2;
    if (verge < 1.42 || isFrozenLake(px, pz)) continue;
    // The frost-split service cliff already has surveyed stone debris.
    // Small ground scatter placed analytically can hang above its ledges.
    if (road.id==="valley" && road.offset>12 && road.s>20 && road.s<64) continue;
    const y = sampleGround(px, pz);
    const dark = hash(i, seed, 773);
    const bank = verge < 4.25;
    const brush = !bank && noise(px / 9, pz / 6) > -.16 && dark < .77;
    if (brush) {
      if (!lod && verge > 4.25 && verge < 12.1 && hash(i,seed,21) < .24) {
        willow(g,px,y,pz,seed+i);
      } else if (!lod && verge < 11 && dark > .25) {
        rootPocket(g,px,y,pz,.16+.26*dark,seed+i);
      }
      if (!lod || dark > .41) sedge(g, px, y, pz, .21 + dark * .77, seed + i, lod);
      if (!lod && dark > .35) {
        const bx = px + .21 + dark * .75, bz = pz + hash(i,seed,18) - .5;
        sedge(g,bx,sampleGround(bx,bz),bz,.13 + dark*.41,seed-i,lod);
      }
    } else if (bank || dark > .55) {
      const width = bank ? .063 + dark ** 2 * .194 : .097 + dark * .29;
      const icy = bank ? dark > .14 : dark > .85;
      clod(g, px, y, pz, width, bank ? road.yaw : dark * 6.28, seed + i, icy);
      if (lod === 0) {
        const bx = px + Math.sin(road.yaw) * width * 2, bz = pz - Math.cos(road.yaw) * width * 2;
        clod(g, bx, sampleGround(bx, bz), bz, width * .44, road.yaw + .47, seed - i, icy);
        if (bank) {
          for (let j = 1; j < 5; ++j) {
            const cx = px + hash(i, j, seed) * 1.3 - .65;
            const cz = pz + hash(j, i, seed) * 2.5 - 1.25;
            clod(g,cx,sampleGround(cx,cz),cz,.039 + .134*hash(j, i, seed+29),road.yaw+.28,seed+i+j,j!==4);
          }
        }
      }
    }
  }
  if (!g.faces.length) return { object: new THREE.Group(), bytes: 0, dispose() {} };
  const geometry = g.finish();
  const material = new THREE.MeshStandardMaterial({
    name: "Verge · crushed ice and frozen sedge", vertexColors: true, side: THREE.DoubleSide,
  });
  material.customProgramCacheKey = () => "whiteout.verge";
  material.onBeforeCompile = shader => {
    shader.uniforms.uCirque = { value: cirque };
    shader.vertexShader = "varying vec3 vDrift;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvDrift = position;",
    );
    shader.fragmentShader = atlasSampling + "varying vec3 vDrift;\n" + shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      vec2 cut = vDrift.xz + vec2(.64,.45)*vDrift.y;
      vec3 grit = tileSample(cut*1.8,GNEISS);
      vec3 ice = tileSample(cut*.71,RIME);
      float slush = smoothstep(.117,.443,diffuseColor.b);
      diffuseColor.rgb *= mix(.42 + grit*3.1, .29 + ice*.94, slush);
      diffuseColor.rgb *= .57 + .58*smoothstep(.023,.274,body(grit));
      roughnessFactor = .62 + .21*body(ice) - .22*body(grit);
      normal = reliefNormal(normal,-vViewPosition,mix(body(grit)*1.29,body(ice)*.77,slush));`,
    );
  };
  const object = new THREE.Mesh(geometry, material);
  object.name = "Windblown verge";
  object.castShadow = object.receiveShadow = lod === 0;
  const bytes = g.positions.length * 12 + g.faces.length * (geometry.index?.array.BYTES_PER_ELEMENT ?? 2);
  return { object, bytes, dispose() { geometry.dispose(); material.dispose(); } };
}
