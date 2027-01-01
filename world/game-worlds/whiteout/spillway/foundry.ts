import * as THREE from "three";

/** All coordinates are metres. Shapes are baked once, by material and district,
 * including the trim and lit apertures. No scene nodes for individual details. */
export type Point = [number, number, number];
export type Circle = { x: number; z: number; r: number };
export type Finish = "larch" | "concrete" | "enamel" | "light" | "ice" | "glass";
type Colour = number | { paint: number; finish: Finish };
export const lamp = (paint: number): Colour => ({ paint, finish: "light" });
export const larch = (paint: number): Colour => ({ paint, finish: "larch" });
export const cement = (paint: number): Colour => ({ paint, finish: "concrete" });
export const frost = (paint: number): Colour => ({ paint, finish: "ice" });
export const glazing: Colour = {paint:0xabc7dc,finish:"glass"};
export const steel = 0x39444c;
export const snow = 0xe4ebf4;
export const rubber = 0x192029;
export const gold = lamp(0xffac53);
export const white = lamp(0xffeeae);
export const red = lamp(0xf83215);
export const mix = (p: Point, q: Point, t: number): Point => [
  p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t,
];

export function seeds(initial: number) {
  let state = initial;
  return () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}

/** Half-metre shuttering seams, anchor holes, capillary runs and aggregate.
 * The same repeating height field drives the colour and bump channels. */
function formwork() {
  const n = 256;
  const random = seeds(34512);
  const data = new Uint8Array(n * n * 4);
  const streaks = Array.from({ length: n }, () => random());
  const grid = Array.from({ length: n }, () => random());
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const row = y >> 5, column = ((x + row * 32) >> 6) & 3;
      const dx = (x + row * 32) % 64, dy = y % 32;
      const runs = (streaks[x] + 1.5 * streaks[x >> 2] + 2 * streaks[x >> 4]) *
        (0.54 + 0.44 * Math.cos(y * Math.PI / 128 + grid[x >> 2]));
      const hole = (dx % 32 - 16) ** 2 + (dy - 16) ** 2 < 2;
      const joint = dy === 0 || dx === 0;
      const luminance = 213 - runs * 21 + 25 * grid[row * 4 + column] +
        (random() - 0.5) * 48 - (joint ? 49 : hole ? 75 : random() ** 56 * 62);
      data[i] = Math.min(255, luminance);
      data[i + 1] = Math.min(255, luminance + 1);
      data[i + 2] = Math.min(255, luminance + 3);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function bloom() {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64 - 31.5) / 32, ((i >> 6) - 31.5) / 32);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
    data[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - r) ** 2.92);
  }
  const texture = new THREE.DataTexture(data, 64, 64);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function finishes(sluice?: THREE.Texture) {
  const map = sluice ?? formwork();
  // The image is read as a scalar relief field, including its fine aggregate.
  map.colorSpace = THREE.NoColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const matte = { side: THREE.DoubleSide, vertexColors: true } as const;
  const timber=new THREE.MeshStandardMaterial({ ...matte, roughness:.88, map, bumpMap:map, bumpScale:.013 });
  timber.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>",`
      vec2 st=vMapUv;
      float y=st.y*2.08;
      float board=floor(y),t=fract(y);
      float knot=fract(sin(board*63.12+5.)*465.646);
      vec2 grain=vec2(.17*st.x,st.y+.027*sin(st.x*1.9+board)+knot);
      float age=texture2D(map,grain*vec2(1.,3.12)).r;
      float fissure=texture2D(map,vec2(st.x*.13,st.y*7.64)).b;
      float joint=(1.-smoothstep(.008,.086,t))*(1.-smoothstep(.018,.41,fwidth(y)));
      diffuseColor.rgb*= (.57+.33*knot+.66*age+.37*fissure)*(1.-joint*.61);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.29,.24),smoothstep(.19,.62,fissure-age)*.44);`);
  };
  return {
    larch:timber,
    concrete: new THREE.MeshStandardMaterial({ ...matte, roughness: 1, map, roughnessMap: map, bumpMap: map, bumpScale: 0.022 }),
    enamel: new THREE.MeshStandardMaterial({ ...matte, roughness: 0.56, metalness: 0.13 }),
    light: new THREE.MeshBasicMaterial({ ...matte, toneMapped: false }),
    ice: new THREE.MeshStandardMaterial({ ...matte, roughness: 0.22, metalness: 0.21 }),
    // One skin over actual rooms. The second surface is the wall inside each
    // room. Keep bright window mullions in the regular opaque pass.
    glass: new THREE.MeshStandardMaterial({ ...matte, roughness:.14, metalness:.28,
      transparent:true, opacity:.225, depthWrite:false, forceSinglePass:true }),
    air: new THREE.PointsMaterial({
      vertexColors: true, size: 6.91, map: bloom(), blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, toneMapped: false,
    }),
  };
}
export type Palette = ReturnType<typeof finishes>;

class Batch {
  position: number[] = [];
  color: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    if (this.index.length) {
      if (this.uv.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
      g.setIndex(this.index);
      g.computeVertexNormals();
    }
    g.computeBoundingSphere();
    return g;
  }
}

type Warp = (x: number, y: number, z: number) => Point;
const identity: Warp = (x, y, z) => [x, y, z];

class Assembly extends THREE.Group {
  readonly motion: Array<(time:number)=>void>=[];
  pose(time:number) { if(this.visible) for (const animate of this.motion) animate(time); }
}

export class Foundry {
  private joints: Array<{start:number;stop:number;origin:THREE.Vector3;axis:THREE.Vector3;rate:number;span:number}>=[];
  mark() { return this.paint.enamel.position.length/3; }

  // Capture a single range of the batch in the original joint frame. The
  // elbow and neck hinges move without breaking the silhouette into draw calls.
  hinge(start:number,centre:Point,direction:Point,rate:number,span:number) {
    const origin=new THREE.Vector3(...this.point(...centre));
    const base=new THREE.Vector3(...this.point(0,0,0));
    const axis=new THREE.Vector3(...this.point(...direction)).sub(base).normalize();
    this.joints.push({start,stop:this.mark(),origin,axis,rate,span});
  }

  private paint: Record<Finish | "air", Batch> = {
    larch:new Batch(), concrete: new Batch(), enamel: new Batch(), light: new Batch(), ice: new Batch(), glass: new Batch(), air: new Batch(),
  };
  private colour = new THREE.Color();
  private warp: Warp = identity;

  /** Bake a nested frame. World yaw turns clockwise toward +X from -Z. */
  local(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.transform((a, b, d) => [x + a * c - d * s, y + b, z + d * c + a * s], draw);
  }

  transform(fn: Warp, draw: () => void) {
    const prev = this.warp;
    this.warp = prev === identity ? fn : (x, y, z) => prev(...fn(x, y, z));
    draw();
    this.warp = prev;
  }

  point(x: number, y: number, z: number) { return this.warp(x, y, z); }

  glow(x: number, y: number, z: number, hex = 0xff832f, strength = 1) {
    const p = this.paint.air, c = this.colour.setHex(hex);
    p.position.push(...this.warp(x, y, z));
    p.color.push(c.r * strength, c.g * strength, c.b * strength);
  }

  /** Each face has independent flat normals, so narrow edge bevels catch light. */
  face(p: Point, q: Point, r: Point, s: Point | null, tint: Colour, exposure = 1) {
    const type = typeof tint === "number" ? "enamel" : tint.finish;
    const c = this.colour.setHex(typeof tint === "number" ? tint : tint.paint);
    const b = this.paint[type];
    const i = b.position.length / 3;
    const a = this.warp(...p), d = this.warp(...q), e = this.warp(...r);
    const points = s ? [a, d, e, this.warp(...s)] : [a, d, e];
    let axis = 0;
    if (type === "concrete" || type === "larch") {
      const nx = Math.abs((d[1] - a[1]) * (e[2] - a[2]) - (d[2] - a[2]) * (e[1] - a[1]));
      const ny = Math.abs((d[2] - a[2]) * (e[0] - a[0]) - (d[0] - a[0]) * (e[2] - a[2]));
      const nz = Math.abs((d[0] - a[0]) * (e[1] - a[1]) - (d[1] - a[1]) * (e[0] - a[0]));
      axis = nx > ny && nx > nz ? 0 : ny > nz ? 1 : 2;
    }
    for (const [x, y, z] of points) {
      b.position.push(x, y, z);
      b.color.push(c.r * exposure, c.g * exposure, c.b * exposure);
      if(type==="larch") b.uv.push((axis===0?z:x)*.63,(axis===1?z:y)*2.07);
      if (type === "concrete") b.uv.push((axis === 0 ? z : x) / 5.7, (axis === 1 ? z : y) / 5.7);
    }
    b.index.push(i, i + 1, i + 2);
    if (s) b.index.push(i, i + 2, i + 3);
  }

  connect(a: Point[], b: Point[], color: Colour) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.face(a[i], a[j], b[j], b[i], color);
    }
  }

  cap(points: Point[], color: Colour) {
    if (points.length === 4) this.face(points[0], points[1], points[2], points[3], color);
    else for (let i = 1; i < points.length - 1; i++)
      this.face(points[0], points[i], points[i + 1], null, color);
  }

  solid(a: Point[], b: Point[], color: Colour) {
    this.connect(a, b, color);
    this.cap(a, color);
    this.cap(b, color);
  }

  box(x: number, y: number, z: number, width: number, height: number, depth: number, color: Colour) {
    const l = x - width / 2, h = x + width / 2, b = y - height / 2, t = y + height / 2;
    const ring = (d: number): Point[] => [[l,b,d],[h,b,d],[h,t,d],[l,t,d]];
    this.solid(ring(z - depth / 2), ring(z + depth / 2), color);
  }

  /** Revolved sections along any axis. A tapered tip is a true single apex. */
  tube(a: Point, b: Point, r: number, color: Colour, sides = 7, tip = r) {
    const ax = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3();
    if (Math.abs(ax.y) > 0.96) u.set(1, 0, 0);
    else u.set(ax.z, 0, -ax.x).normalize();
    const v = new THREE.Vector3().crossVectors(ax, u);
    u.crossVectors(v, ax).normalize();
    const ring = (p: Point, radius: number) => Array.from({ length: sides }, (_, i): Point => {
      const a = i * Math.PI * 2 / sides, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      return [p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s];
    });
    const start = ring(a, r);
    if (tip > 0) this.solid(start, ring(b, tip), color);
    else for (let i = 0; i < sides; i++) this.face(start[i], start[(i + 1) % sides], b, null, color);
  }

  /** One draw per surface class, even when a block contains hundreds of apertures. */
  mount(parent: THREE.Object3D, materials: Palette, name: string, shadows = true) {
    const group = new Assembly();
    group.name = name;
    for (const key of Object.keys(this.paint) as (keyof Palette)[]) {
      const batch = this.paint[key];
      if (!batch.position.length) continue;
      const geo = batch.finish();
      if(key==="enamel"&&this.joints.length) {
        const position=geo.getAttribute("position"), normal=geo.getAttribute("normal");
        const joints=this.joints;
        const rest=joints.map(({start,stop})=>({
          points:position.array.slice(start*3,stop*3),
          normals:normal.array.slice(start*3,stop*3),
        }));
        const q=new THREE.Quaternion(), v=new THREE.Vector3();
        group.motion.push(time=>{
          for(let j=0;j<joints.length;j++) {
            const {origin,axis,rate,span,start,stop}=joints[j];
            q.setFromAxisAngle(axis,Math.sin(time*rate+start*0.065)*span);
            for(let i=start;i<stop;i++) {
              const offset=3*(i-start);
              v.fromArray(rest[j].points,offset).sub(origin).applyQuaternion(q).add(origin);
              position.setXYZ(i,v.x,v.y,v.z);
              v.fromArray(rest[j].normals,offset).applyQuaternion(q);
              normal.setXYZ(i,v.x,v.y,v.z);
            }
          }
          normal.needsUpdate=position.needsUpdate=true;
        });
      }
      const mesh = key === "air" ? new THREE.Points(geo, materials.air) : new THREE.Mesh(geo, materials[key]);
      mesh.name = name + " / " + key;
      mesh.castShadow = shadows && key !== "air" && key !== "light" && key !== "glass";
      mesh.receiveShadow = key !== "light" && key !== "air";
      group.add(mesh);
    }
    parent.add(group);
    return group;
  }
}

/** Inset bevel on the corners of a horizontal footprint. */
export function oval(x: number, y: number, z: number, width: number, depth: number, cut: number): Point[] {
  const w = width / 2, d = depth / 2;
  return [
    [x-w+cut,y,z+d],[x+w-cut,y,z+d],[x+w,y,z+d-cut],[x+w,y,z-d+cut],
    [x+w-cut,y,z-d],[x-w+cut,y,z-d],[x-w,y,z-d+cut],[x-w,y,z+d-cut],
  ];
}

export function footprint(circles: Circle[], x: number, z: number, yaw: number, width: number, depth: number) {
  const r = Math.min(2.7, width / 2, depth / 2);
  const nx = Math.ceil((width / 2 - r) / (r * 0.77));
  const nz = Math.ceil((depth / 2 - r) / (r * 0.77));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i <= nx; i++) {
    for (let k = 0; k <= nz; k++) {
      const a = nx ? (i / nx - 0.5) * (width - 2*r) : 0;
      const b = nz ? (k / nz - 0.5) * (depth - 2*r) : 0;
      circles.push({ x: x + a*c - b*s, z: z + b*c + a*s, r });
    }
  }
}
