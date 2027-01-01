import * as THREE from "three";
import { flurries } from "./vapour";
import { castSurface, utilityBay, vaultLamp } from "./lining";
import { cornice, frostFinish } from "./rime";
import { roadAt, clamp } from "../district";
import { Foundry, type Point, type Circle, type Palette, steel, snow, rubber, lamp, cement, frost, white, gold, red, seeds } from "./foundry";

const shell = cement(0x9da4b0), damp = cement(0x59616c), drip = cement(0x404952);
const base = roadAt("valley", 194);
export const upperStation: Point = [base.x - 93, 79.4, base.z - 49];
const headHeight = 62;

function rail(g: Foundry, span: number) {
  for (let x = 0; x < span + 0.01; x += 2) g.box(x, 0.56, 0, 0.062, 1.12, 0.062, steel);
  g.box(span / 2, 1.12, 0, span, 0.076, 0.08, steel);
  g.box(span / 2, 0.56, 0, span, 0.042, 0.04, steel);
}

function antenna(g: Foundry, height: number) {
  for (const i of [-1, 1]) {
    g.tube([i * 0.48,0,0],[i * 0.19,height,0],0.068,steel,5);
    for (let j=0; j<height-1; j+=1.5) {
      g.tube([i*(0.48-0.29*j/height),j,0],[-i*(0.48-0.29*(j+1.5)/height),j+1.5,0],0.032,steel,4);
    }
  }
  g.tube([0,height,0],[0,height+2.5,0],0.064,steel,5,0.02);
  g.tube([0,height+2.5,0],[0,height+2.84,0],0.112,red,6);
  g.glow(0,height+2.7,0,0xf13618);
  g.box(0,height*0.62,0,3.2,0.11,0.12,steel);
  g.box(-1.5,height*0.62,0,0.18,1.46,0.34,0x65717a);
}

function powerhouse(g: Foundry, w: number, h: number, aerial: boolean) {
  g.box(0,h/2,0,w,h,8.2,cement(0x83878c));
  g.box(0,h+0.1,0,w+0.42,0.34,8.68,steel);
  g.box(0,h+0.28,0,w+0.52,0.21,8.78,snow);
  for (const side of [-1,1]) {
    g.local(0,0,side*4.13,side===1 ? 0 : Math.PI,()=>{
      g.box(0,h-2.8,0,w-1.5,1.69,0.16,steel);
      for (let i=0; i<Math.floor(w-2); i++) {
        const x = 1.5-w/2+i;
        g.box(x,h-2.77,0.105,0.88,1.22,0.1,i%7===4 ? 0x373e48 : i%4 ? gold : white);
        if (i%6===1) g.glow(x,h-2.7,0.3,0xff983c,0.61);
      }
      g.box(0,h-3.63,0.11,w-1.24,0.11,0.33,snow);
      g.local(-w/2, h+0.37, 0, 0,()=>rail(g,w));
      for (const i of [-1,1]) {
        g.box(i*(w/2-0.3),h*0.49,0.08,0.19,h,0.32,steel);
        g.box(i*(w/2-0.52),h*0.49,0.09,0.08,h,0.11,0x515c62);
      }
    });
  }
  for (const side of [-1,1]) {
    g.local(side*w/2,0,0,side===1 ? -Math.PI/2 : Math.PI/2,()=>{
      for (let x=-2; x<=2; x++) g.box(x,h-2.8,0.09,0.84,1.13,0.2,x===1?rubber:gold);
      g.local(-4,h+0.37,0,0,()=>rail(g,8));
    });
  }
  if (aerial) g.local(w/4,h+0.34,-2,0,()=>antenna(g,8));
}

/** Crest curves back around the western abutment. Face slopes away from the
 * valley, leaving the road physically open beneath the centre penstock. */
function head(g: Foundry, colliders: Circle[]) {
  const random = seeds(8642);
  const at = (x:number, y:number, outward:number): Point => [
    x + base.x, y, base.z - Math.min(0,x) ** 2 * 0.0044 - (y - 13) * 0.13 + outward,
  ];
  g.transform(at, () => {
    for (let j=-8; j<=3; j++) {
      const l=j*12-6, r=l+12, x=l+6;
      const foot = j===0 || Math.abs(j)===1 ? 11.9 : -32;
      const upper = headHeight-1;
      const front = (j%2 ? cement(0x969a9e) : cement(0x8b939c));
      g.box(x,(upper+foot)/2,-5.2,12,upper-foot,10.4,front);
      g.box(l, (upper+foot)/2, 0.05,0.18,upper-foot,0.2,damp);
      for (let h=16; h<61; h+=7.35) {
        g.box(x,h,0.05,12,0.07,0.12,damp);
        if (random() > 0.4) g.box(x+random()*2,h+0.06,0.095,6+random()*3,0.056,0.12,0xbbc7d4);
      }
      for (let i=0;i<38;i++) {
        const a = l + random()*11.7;
        const y = 58.5 - Math.floor(random()**3*6)*7.35;
        const d = random()**1.6 * (y-14);
        const w = 0.07 + random() ** 3 * 1.42;
        g.face([a,y,0.047],[a+w,y,0.047],[a+0.2*w,y-d,0.047],null,
          i%4===0 ? cement(0xb0b8bf) : cement(0x717b84),0.75+random()*0.34);
      }
      // Load-bearing ribs are tapered boxes set proud of the face.
      if (Math.abs(j)>1) {
        const course = (y: number, w: number, p: number): Point[] =>
          [[l-w,y,-0.2],[l+w,y,-0.2],[l+w*0.74,y,p],[l-w*0.74,y,p]];
        g.solid(course(-32,2.3,7), course(59,0.94,1.48), damp);
        g.box(l,59.6,0.38,2.3,2.2,3.6,shell);
        g.box(l,60.78,0.36,2.7,0.24,3.8,snow);
      }
      g.box(x,59.2,0.36,12,0.86,2.1,damp);
      g.box(x,59.76,0.49,12,0.24,2.3,snow);
      g.box(x,61.4,-4.47,12,1.05,11.48,shell);
      g.box(x,headHeight,-4.47,12,0.17,11.58,snow);
      g.local(l,headHeight,1.09,0,()=>rail(g,12));
      for(let i=0;i<31;i++) {
        const xx = l+random()*12;
        g.tube([xx,59.68,1.46],[xx-0.28,59.26-random()**3*6.6,1.65],
          0.06+random()*0.18,frost(0xb1c0d2),5,0);
      }
      if (j%2===0) {
        g.tube([x,62,0],[x,64.3,0],0.074,steel);
        g.tube([x,64.3,0],[x,64.32,1.2],0.07,steel);
        g.box(x,64.18,1.1,0.52,0.28,0.39,gold);
        g.glow(x,64.1,1.53);
      }
    }
    // Flank the vehicle passage. The toe narrows to the inner lining of the arch.
    for (const sign of [-1,1]) {
      g.box(sign*13, -4.05,-5.2,10,31.9,10.4,damp);
      g.box(sign*7.75,4,0.6,1.42,15.84,3,shell);
      g.box(sign*8.26,11.25,0.4,2.9,2.12,3.8,shell);
    }
    // Sluice actuators and vertical penstocks follow the battered face.
    for(const x of [-47.69,-37.02,-26.86,-23.69]) {
      const radius=x<-30?0.631:0.923;
      const c=0x535b60;
      g.tube([x,17.812,2.922],[x,61.613,2.922],radius,c,11);
      g.tube([x,61.613,2.922],[x,63.281,2.109],radius,c,11);
      g.tube([x,63.281,2.109],[x,63.887,0.686],radius,c,11);
      g.tube([x,63.887,0.686],[x,63.887,-4.51],radius,c,11);
      for(let j=0;j<8;j++) {
        const y=18.816+5.611*j;
        g.tube([x,y,2.923],[x,y+0.378,2.923],radius+0.143,steel,10);
        g.box(x,y+0.18,1.215,2.176,0.686,2.919,damp);
      }
    }
    // Layered frozen outlets. The larger opaque shelves cast the shadows.
    for (const centre of [-43, -32]) {
      g.box(centre,58.53,1.4,8.9,2.4,2.85,drip);
      g.box(centre,57.2,1.65,8.8,0.34,3.5,snow);
      for (let i=0;i<36;i++) {
        const x = centre-4+i*0.225;
        const level = 56.9+random();
        const width=0.24+random()*0.46;
        const startZ=2.05+random()*1.2;
        const high=level-4-random()*9;
        const end=28-random()**0.5*42;
        const tone=frost([0x93a4b9,0xc0cad6,0x71859a,0x8596aa,0xabbcd0][i%5]);
        g.face([x,level,startZ],[x+width,level,startZ],[x+width,high,0.36],[x,high,0.36],tone);
        g.face([x,high,0.36],[x+width,high,0.36],[x+0.2,end,0.53],null,tone);
        g.tube([x,level,startZ],[x+0.09,level-random()*4.6,startZ+0.22],0.09,frost(0xd7e1ea),5,0);
      }
      for (const sign of [-1,1]) g.box(centre+sign*4.33,59.2,1.35,0.44,5.6,4.2,damp);
    }
  });
  for(let x=-98;x<47;x+=3.8) {
    if (Math.abs(x) < 10) continue;
    for(const d of [-7.7,-3.7,0.1]) {
      const p=at(x,3,d);
      colliders.push({x:p[0],z:p[2],r:2.6});
    }
  }
  for (const [x,w,h] of [[-87,20,8.3],[-57,6,11.4],[-15,14,8.6],[13,16,10.7]]) {
    const p = at(x,headHeight,-4.5);
    g.local(...p,Math.atan(Math.min(x,0)*-0.0088),()=>powerhouse(g,w,h,x===-57 || x===13));
  }
  g.local(...upperStation,0,()=>{
    for (const i of [-1,1]) {
      g.box(i*2.4,-5.4,0,0.38,12,0.48,steel);
      g.tube([i*2.4,-7,0],[-i*2.4,-0.85,0],0.11,steel,5);
      g.tube([i*2.4,-7,1.8],[i*2.4,0,0],0.13,steel,5);
    }
    g.box(0,0,0,7.3,0.64,1.42,steel);
    g.box(0,0.39,0,7.25,0.14,1.52,snow);
    g.box(2.86,0.68,0,0.36,0.38,0.37,red);
    g.glow(2.86,0.92,0,0xf6371d);
  });
}

const wall = (s: number, off: number, h: number): Point => {
  const p = roadAt("valley", s, off);
  return [p.x,p.y+h,p.z];
};

/** One transverse rib and two longitudinal spandrels. Cut the vaults out of a
 * continuous roof by lofting their actual intrados and corresponding reveals. */
function arch(g: Foundry, half: number, spring: number, rise: number, depth: number, lit: boolean, soffit=8.46) {
  const shape = (t:number, d:number, expand:number): Point => [
    -(half+expand)*Math.cos(t), spring+(rise+expand)*Math.sin(t), d,
  ];
  const tint = lit ? cement(0xb7997a) : shell;
  for (let i=0;i<14;i++) {
    const t=i/14*Math.PI, u=(i+1)/14*Math.PI;
    g.face(shape(t,0,0),shape(t,depth,0),shape(u,depth,0),shape(u,0,0),lit ? cement(0xad8763):damp);
    for (const d of [0,depth]) {
      const a = shape(t,d,0), b = shape(u,d,0);
      g.face(a,b,[b[0],soffit,d],[a[0],soffit,d],tint);
    }
    const edge = [cement(0x998d7a),cement(0xb1a698),cement(0x928276),cement(0xa18c72)][i%4];
    for(const [start,dir] of [[0,-1],[depth,1]]) {
      const outside=start+dir*0.114;
      const bevel=i===6||i===7?0.44:0.32;
      g.face(shape(t,outside,0),shape(u,outside,0),shape(u,outside,bevel),shape(t,outside,bevel),lit?edge:shell);
      g.face(shape(t,outside,bevel),shape(u,outside,bevel),shape(u,start,bevel),shape(t,start,bevel),damp);
      g.face(shape(t,outside,0),shape(t,start,0),shape(u,start,0),shape(u,outside,0),lit?edge:damp);
      g.face(shape(t,outside+dir*0.005,0),shape(t+0.006,outside+dir*0.005,0),
        shape(t+0.006,outside+dir*0.005,bevel),shape(t,outside+dir*0.005,bevel),drip);
    }
  }
}

function gallery(g: Foundry, colliders: Circle[], lights: Point[]) {
  const random=seeds(7402);
  g.transform((x,y,z)=>wall(-z,x,y),()=>{
    dischargeWalk(g);
    abutment(g);
    for (let s=42;s<210;s+=12) {
      const z=-s-6;
      // Drop panels in the roof follow the centre of the bend at 3 m intervals.
      for (let i=0;i<4;i++) {
        const a=-s-3*i-1.5;
        g.box(0.8,8.66,a,15.4,0.66,3,cement(0x737478));
        g.box(0.8,9.1,a,15.62,0.31,3,snow);
        g.box(-6.58,8.3,a,0.68,1.03,3,damp);
        g.box(-6.88,8.7,a,0.24,0.43,3,shell);
        const cut=i===1||i===2, length=cut?1.94:3;
        const edge=a+(i===2?-0.53:i===1?0.53:0);
        const tint=cut?cement(0xa39283):cement(0x817b79);
        if(cut) {
          g.box(7.9,5.96,a,3.3,4.89,3,tint);
          g.box(7.9,0.953,edge,3.3,5.132,length,tint);
          g.box(8.337,0.94,a,2.43,5.122,3,damp);
        } else g.box(7.9,3.4,a,3.3,10,3,tint);
        g.box(6.22,0.4,edge,0.49,1.12,length,damp);

        // Wing wall climbs from the gallery roof to the main crest.
        if (s<186) {
          const h0=14+(s+3*i-42)*0.29,h1=h0+0.87;
          // Leave a real through aisle under the early buttress. The roof
          // thickness carries over the utility lamps into the east slope.
          const underside=s<90?6.75:-3;
          const section=(y:number,d:number): Point[]=>[[7,7,d],[8.5,underside,d],
            [20,underside,d],[20+0.24*y,y,d],[7+0.24*y,y,d]];
          g.solid(section(h0,a+1.5),section(h1,a-1.5),i%3 ? shell : cement(0x8e969e));
          g.face([7+0.24*h0,h0+0.08,a+1.5],[20+0.24*h0,h0+0.08,a+1.5],
            [20+0.24*h1,h1+0.08,a-1.5],[7+0.24*h1,h1+0.08,a-1.5],snow);
          g.tube([7+0.24*h0,h0,a+1.5],[7+0.24*h0,h0+1.1,a+1.5],0.07,steel,5);
          g.tube([7+0.24*h0,h0+1.1,a+1.5],[7+0.24*h1,h1+1.1,a-1.5],0.066,steel,5);
        }
      }
      for (const k of [-1,1]) {
        const d=z+k*2.943;
        g.box(0,8.274,d,12.177,0.189,0.156,damp);
        for(const u of [-4.449,-2.28,0,2.28,4.449])
          g.box(u,8.163,d,0.1,0.044,0.11,steel);
      }
      g.box(6.22,4.1,-s,0.83,8.62,1.26,damp);
      g.box(6.06,0.72,-s,0.64,1.82,1.57,shell);
      g.box(-6.2,3.46,-s,1.06,9.26,1.26,shell);
      g.box(-6.18,0.58,-s,1.21,1.64,1.47,damp);
      g.box(-6.23,4.28,-s,1.33,0.33,1.54,damp);
      g.box(-6.22,4.49,-s,1.42,0.11,1.58,snow);
      g.box(-5.68,1.09,-s,0.075,0.68,0.22,rubber);
      g.box(-5.62,1.23,-s,0.055,0.17,0.18,lamp(0xf86432));
      g.box(-5.62,1.01,-s,0.055,0.085,0.18,0xefd9ad);
      g.local(0,0,-s-0.48,0,()=>arch(g,5.89,4.25,3.69,0.96,true));
      g.local(-5.81,0,z,Math.PI/2,()=>arch(g,5.44,4.24,3.22,0.83,false));
      g.local(3.8,0,z,0,()=>vaultLamp(g));
      g.glow(5.932,5.347,z,0xff8229,0.528);
      g.local(0,0,-s,0,()=>{pier(g,-1,random);pier(g,1,random);});
      utilityBay(g,s,random);
      cornice(g,s);
      g.tube([6.12,5.89,z],[3.8,5.89,z],0.09,steel,8);
      g.tube([6.06,6.62,z],[4.28,5.89,z],0.068,steel,7);
      g.box(6.09,5.98,z,0.31,1.66,0.54,steel);
      for (let i=0;i<21;i++) {
        const a=z-5.9+random()*11.8;
        const len=0.21+random()**3*1.72;
        g.tube([-6.92,8.93,a],[-6.94,8.93-len,a+0.06],0.054+random()*0.084,frost(0xc6d5e5),5,0);
        const b = 5+random()*3.2;
        g.face([6.211,b,a],[6.211,b,a+0.18*random()],[6.211,b-1.2-random()*2.4,a+0.05],null,drip);
      }
      lights.push(wall(s+6,3.8,5.23));
      const p=wall(s,-6.2,0);
      colliders.push({x:p[0],z:p[2],r:0.75});
    }
    g.box(-6.2,3.94,-210,1.06,9.04,1.25,damp);
    g.local(0,0,-210.42,0,()=>arch(g,5.89,4.25,3.69,0.84,true));
    // Black and amber diagonal clearance plates at both ends.
    for (const [s,side] of [[42,1],[210,-1]]) {
      const z=-s+side*0.76;
      for (const x of [-6.14,6.14]) {
        const came=(h:number,r:number,front:number):Point[]=>[
          [x-r,h,z-side*0.84],[x+r,h,z-side*0.84],[x+r,h,z+side*(front-0.14)],
          [x+r-0.13,h,z+side*front],[x-r+0.13,h,z+side*front],[x-r,h,z+side*(front-0.14)],
        ];
        g.solid(came(-1,0.787,0.314),came(4.294,0.625,0.193),cement(0x8c8171));
        g.box(x,4.253,z,1.433,0.285,0.932,damp);
        g.box(x,4.445,z,1.383,0.12,0.968,snow);
        g.box(x,2.31,z+side*0.365,0.987,3.62,0.154,steel);
        g.box(x,2.31,z+side*0.472,0.918,3.531,0.073,rubber);
        for (const j of [-1,1]) for(const k of [-1,1])
          g.tube([x+j*0.38,2.31+k*1.66,z+side*0.506],[x+j*0.38,2.31+k*1.66,z+side*0.574],0.032,0xaa9b85,6);
        for (let j=0;j<5;j++) {
          const y=0.61+j*0.63;
          g.face([x-0.425,y,z+side*0.522],[x+0.425,y+0.34,z+side*0.522],
            [x+0.425,y+0.64,z+side*0.522],[x-0.425,y+0.3,z+side*0.522],0xf9ad32);
        }
      }
      g.local(0,0,z+side*0.213,side>0?0:Math.PI,()=>{
        arch(g,5.731,4.233,3.414,0.417,true);
      });
      g.box(0,8.583,z-side*0.016,13.962,0.428,1.129,damp);
      g.box(0,8.894,z-side*0.01,14.071,0.225,1.182,snow);
      g.box(0,8.247,z-side*0.236,13.972,0.112,0.416,drip);
      g.local(-6.82,8.924,z,0,()=>rail(g,14));
      for(const x of [-5.377,5.377]) {
        g.box(x,8.517,z+side*0.624,0.522,0.311,0.298,steel);
        g.box(x,8.537,z+side*0.807,0.315,0.246,0.099,gold);
        g.glow(x,8.522,z+side*0.913,0xff8a27,0.534);
      }
      for(let j=0;j<126;j++) {
        const x=-6.97+random()*13.82;
        const h=0.096+random()**2.71*(Math.abs(x)<3?0.594:1.635);
        g.tube([x,8.853,z+side*0.576],[x-0.023,8.851-h,z+side*0.604],
          0.031+0.048*random(),frost(0xb9cadc),5,0);
        const a=x*0.809;
        g.face([a,8.421,z-side*0.236],[a+0.163*random(),8.421,z-side*0.236],
          [a+0.022,8.419-random()**2*(0.218+Math.abs(a/5.5)**2*2.433),z-side*0.236],null,j%4?damp:shell);
      }
    }
  });
  for(let i=0;i<4;i++) {
    const p=wall(40.1,8.855+4.456*i,0);
    colliders.push({x:p[0],z:p[2],r:2.392});
  }
  for(let s=42;s<=210;s+=2.3) {
    const p=wall(s,7.16,0);
    colliders.push({x:p[0],z:p[2],r:1.38});
  }
}

export function hydro(scene: THREE.Scene, materials: Palette, colliders: Circle[]) {
  const lights: Point[]=[];
  const crest=new Foundry(), tunnel=new Foundry();
  head(crest, colliders);
  gallery(tunnel, colliders, lights);
  castSurface(materials.concrete);
  const vault=materials.concrete.clone();
  castSurface(vault,lights);
  crest.mount(scene,materials,"Serein III • headwall and intake");
  tunnel.mount(scene,{...materials,concrete:vault,ice:frostFinish(materials)},"Serein III • winter gallery");
  const bulb=new THREE.PointLight(0xff8835,0,17,1.72);
  bulb.name="Gallery sodium bounce";
  scene.add(bulb);
  const litSnow=flurries(scene,lights);
  return (x:number,z:number,time:number) => {
    litSnow(time);
    let d2=Infinity, chosen=lights[0];
    for (const p of lights) {
      const q=(p[0]-x)**2+(p[2]-z)**2;
      if (q<d2) { chosen=p; d2=q; }
    }
    bulb.position.set(...chosen);
    // A single near light. The fixed luminous fittings stay visible at all ranges.
    bulb.intensity=64*clamp((160-d2)/110);
  };
}

/** Reinforced east return, stone stop ends, catch drains and intake lines.
 * Baked in station coordinates so the joints continue around the bend. */
function abutment(g:Foundry) {
  const rand=seeds(1167),brown=0x553727,rust=0x6b4e37;
  const face=-41.927,outer=-41.443;
  g.box(16.225,14.162,-42.43,12.347,1.065,1.71,cement(0x777c84));
  g.box(16.24,14.748,-42.31,12.508,.18,1.981,snow);
  g.box(16.147,13.644,-41.554,12.347,.187,.227,drip);
  g.local(10.29,14.76,-41.602,0,()=>rail(g,12));
  // Split shutter boards, form ties and the thin shadows under damaged joints.
  for(let i=0;i<8;i++){
    const x=10.38+i*1.57;
    const l=x-1.52,h=13.632;
    g.face([x,h,face],[x+.064,h,face],[x+.122,7.22,face],[x+.046,7.22,face],drip);
    for(let k=0;k<4;k++) {
      const y=7.76+k*1.452;
      if(l<7+y*.24)continue;
      g.box(x-.74,y,face-.03,1.485,.026,.069,cement(0x474440));
      for(const q of [-1.227,-.256])
        g.tube([x+q,y+.239,face-.076],[x+q,y+.239,face+.018],.052,brown,7,.044);
      if(rand()>.4) {
        const a=x-.23-rand()*.81;
        g.face([a,y,face+.01],[a+.115,y,face+.01],[a+.028,y-.358-rand()*1.323,face+.01],null,
          rand()>.6?cement(0x5c4635):cement(0x959799));
      }
    }
  }
  // Scuppers pour through the parapet. Old ice clings to the lower lip.
  for(const x of [11.22,16.19,21.247]){
    g.box(x,13.16,face,.943,.483,.193,damp);
    g.box(x,13.14,face+.11,.78,.321,.101,rubber);
    g.box(x,12.92,face+.223,.901,.082,.633,steel);
    for(let i=0;i<9;i++) {
      const u=x+(rand()-.5)*.81;
      g.tube([u,12.953,outer],[u+.013,12.792-rand()**1.65*2.1,outer-.07],.037+rand()*.052,frost(0xb7c3d0),5,.002);
      const w=.11+rand()*.16;
      g.face([u,13.121,face+.018],[u+w,13.122,face+.018],[u+w*.42,12.782-rand()*5.167,face+.018],null,
        i%4?cement(0x565963):cement(0xa1a1a3),.77+rand()*.27);
    }
  }
  for(let i=0;i<97;i++) {
    const x=10.079+rand()*12.372;
    g.tube([x,14.798,-41.373],[x-.025,14.638-rand()**3*1.683,-41.412],.022+rand()*.061,
      frost(i%2?0x9eabba:0xc0c5cb),5,.001);
  }
  // Two service mains turn up the uphill side. Iron bands, blind flange
  // bolts and the line of frozen water on the outer elbow catch cross-light.
  for(let i=0;i<2;i++) {
    const y=8.083+i*.541,x=9.191+i*.536,front=-41.013;
    const line:Point[]=[[22.744,y,front],[x+.612,y,front],[x+.203,y+.181,front],
      [x,y+.53,front],[x,11.636,front],[x+.633,14.339,front],
      [x+.844,14.958,front-.133],[x+1.063,15.268,front-.438],[x+1.817,15.383,-47.737]];
    for(let j=1;j<line.length;j++)g.tube(line[j-1],line[j],.187,i?steel:rust,13);
    for(let j=0;j<6;j++) {
      const xx=10.856+j*2.184;
      g.tube([xx,y,front],[xx+.157,y,front],.231,steel,12);
      g.box(xx+.069,y,front-.503,.123,.086,.934,brown);
      g.tube([xx,y+.168,front-.05],[xx+1.539+rand()*.496,y+.171,front-.035],.063,snow,6);
      for(let k=0;k<7;k++) {
        const u=k*Math.PI*2/7;
        g.tube([xx-.033,y+.209*Math.sin(u),front+.209*Math.cos(u)],
          [xx+.196,y+.209*Math.sin(u),front+.209*Math.cos(u)],.034,rust,5);
      }
    }
    for(const h of [9.345,10.989]){
      g.tube([x,h,front],[x,h+.173,front],.243,brown,10);
      g.box(x,h+.064,front-.442,.238,.113,1.117,steel);
    }
  }
}

/** The pump gallery shares the eastern abutment but has its own raised floor.
 * The open aisle and its pipe run continue all the way to a flood door. */
function dischargeWalk(g:Foundry) {
  const random=seeds(1288);
  const oxide=0x593f34,brass=0xc98045;
  for(let i=0;i<7;i++) {
    const z=-41-i*6;
    const tint=cement(i%2?0x6a6965:0x565757);
    g.box(11.74,-.593,z-3,6.45,1.897,6,tint);
    g.box(11.74,.372,z-3,6.46,.048,6,cement(0x454947));
    g.box(11.8,6.41,z-3,6.7,1.14,6,damp);
    g.box(14.88,3.15,z-3,.93,6.2,6,tint);
    g.local(11.91,.28,z-.12,0,()=>arch(g,3.07,3.25,1.814,.49,false,5.942));
    for(const side of [-1,1]) {
      const x=11.92+side*2.766;
      const course=(h:number,w:number,d:number):Point[]=>[[x-w,h,z-d],[x-w,h,z+d],[x+w,h,z+d],[x+w,h,z-d]];
      g.solid(course(-.45,.55,.705),course(5.56,.328,.455),cement(i?0x737471:0x817e77));
      g.box(x,.621,z,1.167,1.062,1.202,damp);
      g.box(x,1.196,z,1.193,.11,1.28,i===0?snow:drip);
      g.box(x,5.19,z,.923,.277,1.031,drip);
      g.box(x,5.411,z,1.074,.15,1.187,tint);
      for(const y of [1.77,3.21,4.76]) {
        g.box(x,y,z+.018,.912,.039,1.172,drip);
        for(const k of [-1,1])g.tube([x+.275*k,y+.13,z+.37],[x+.275*k,y+.13,z+.651],.042,oxide,5);
      }
      const base=x-side*.484;
      g.box(base,3.18,z+.12,.17,.603,.267,steel);
      g.tube([base,3.33,z+.137],[base-side*.192,3.33,z+.137],.048,oxide,6);
      g.tube([base-side*.175,3.043,z+.145],[base-side*.175,3.273,z+.145],.118,gold,8);
      g.tube([base-side*.175,3.272,z+.145],[base-side*.175,3.35,z+.145],.167,oxide,8,.095);
      g.glow(base-side*.194,3.197,z+.303,0xff913a,.47);
      for(let j=0;j<9;j++) {
        const u=base-side*.36+(random()-.5)*.85;
        const len=.43+random()**2*1.72;
        g.face([u,.404,z-.19],[u+.057,.404,z-.19],[u+.02,.405,z-len],null,j%3?0x72543d:brass);
      }
    }
    for(let j=0;j<3;j++) {
      const x=12.899+j*.276;
      g.tube([x,5.141,z],[x,5.141,z-6],.103,j===0?oxide:steel,7);
      g.tube([x,5.141,z-1.2],[x,5.141,z-1.331],.156,brass,7);
    }
    g.box(13.18,5.284,z-1.261,1.037,.061,.143,steel);
    for(const x of [12.777,13.566]) g.tube([x,5.282,z-1.261],[x,5.976,z-1.261],.028,steel,5);
    g.tube([10.06,1.347,z],[10.06,1.347,z-6],.056,oxide,7);
    g.tube([10.06,.753,z],[10.06,.753,z-6],.038,steel,6);
    for(const d of [.22,2.11,4.09])g.tube([10.06,.388,z-d],[10.06,1.382,z-d],.044,steel,6);
  }
  g.box(11.75,2.82,-82.75,5.98,5.9,.91,drip);
  for(let j=0;j<7;j++)g.box(11.83,.71+j*.727,-82.261,5.054,.666,.146,steel);
  g.box(12.66,6.5,-41.03,12.826,1.49,1.156,cement(0x888787));
  g.box(12.68,7.053,-40.391,12.941,.38,.289,damp);
  g.box(12.68,7.31,-40.362,12.966,.16,.382,snow);
  g.box(12.64,5.916,-40.46,12.934,.257,.413,drip);
  // Frozen curtains accumulate along the joint with the greatest seepage.
  for(let i=0;i<121;i++) {
    const x=6.737+random()*12.361;
    const long=.139+Math.pow(random(),2.6)*(1.111+.876*Math.cos((x-9.2)*1.21));
    g.tube([x,7.339,-40.184],[x-.021,7.335-long,-40.143],.031+random()*.052,frost(i%3?0xc1cedd:0x94adc4),5,.002);
    g.face([x,7.006,-40.23],[x+.13*random(),7.006,-40.23],[x-.042,7.05-long,-40.207],null,i%3?damp:drip);
  }
  for(const x of [7.792,8.107]) {
    g.tube([x,.042,-40.197],[x,8.88,-40.197],.11,oxide,9);
    g.tube([x,8.88,-40.197],[x,9.162,-40.417],.11,oxide,9);
    g.tube([x,9.162,-40.417],[x,9.162,-43.517],.11,oxide,9);
    for(let i=0;i<6;i++)g.tube([x,.486+i*1.534,-40.197],[x,.616+i*1.534,-40.197],.141,steel,8);
  }
  // The gutter and barrier remain at grade across the opening.
  for(let i=0;i<5;i++) {
    const x=8.916+1.37*i, z=-38.543-i*.12;
    g.box(x,.213,z,.182,1.46,.192,steel);
    g.box(x,.991,z,.194,.125,.208,snow);
    g.box(x,.732,z+.111,.141,.19,.028,i===0?gold:brass);
    if(i>0) for(const y of [.36,.872])g.tube([x,y,z],[x-1.37,y,z+.12],.054,oxide,8);
  }
}

/** Salt attack at the springing line. Expansion bands, bolts and the dark
 * splash zone give the approach and the exit the same material scale. */
function pier(g:Foundry,sign:number,rand:()=>number) {
  const x=sign>0?6.213:-6.202;
  const r=sign>0?0.424:0.535;
  const face=x-sign*(r+0.014);
  for (let i=0;i<5;i++) {
    const y=0.381+i*0.771;
    g.box(x,y,0,2*r+0.082,0.041,1.313,drip);
    for(const z of [-0.351,0.351])
      g.tube([face,y+0.167,z],[face-sign*0.063,y+0.167,z],0.038,steel,5);
  }
  for(let i=0;i<27;i++) {
    const z=(rand()-0.5)*1.181;
    const h=i%4===0?3.455:4.172;
    const tint=i%4===1?cement(0xabb3b9):i%3===0?drip:damp;
    g.face([face,h,z],[face,h,z+rand()*0.109],[face,h-rand()**1.64*2.91,z+0.023],null,tint);
  }
  for(const j of [-1,1]) {
    const z=j*0.645;
    for(let i=0;i<16;i++) {
      const a=x+(rand()-0.5)*1.001;
      g.face([a,4.176,z],[a+rand()*0.119,4.176,z],[a+0.01,4.167-rand()**1.62*2.216,z],null,i%4?damp:shell);
    }
  }
}
