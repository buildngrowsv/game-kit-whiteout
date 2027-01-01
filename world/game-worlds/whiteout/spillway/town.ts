import * as THREE from "three";
import { nearestRoad, roadAt, roads, sites, type Site } from "../district";
import { sampleGround } from "../highcountry/relief";
import { Foundry, type Point, type Circle, type Palette, seeds, oval, larch, cement, snow, steel, rubber, lamp, white, gold, red, footprint } from "./foundry";
import { leaf, receiving, transferCart } from "./ward";
import { woodsmoke } from "./vapour";
import { wagon } from "./traffic";
import { huddle, person } from "./people";
import type { SpillwayFrame } from "./index";

const plaster=cement(0xded7c7), fir=0x663e2d, eaves=0x3e302c, claret=0x8e3126;
const wood=[0x764939,0x75442a,0x99603d,0x53362c];
const colours=[0xedcb96,0xe6d9c3,0xa85a44,0x8c9385,0xd7be93];

function roof(g:Foundry,w:number,d:number,y:number,pitch:number) {
  const rand=seeds(Math.round(y*41+w*18+d*59));
  for(const sign of [-1,1]) {
    const r=sign*(w*0.5+0.86), b=d*0.5+0.98;
    const skin=(h:number): Point[]=>[[0,y+pitch+h,b],[r,y-0.28+h,b],[r,y-0.28+h,-b],[0,y+pitch+h,-b]];
    g.solid(skin(-0.16),skin(0.04),eaves);
    g.solid(skin(0.06),skin(0.36),snow);
    g.box(r,y-0.27,0,0.153,0.207,2*b,steel);
    const high=y+pitch, down=y-.28;
    // Iron snow stops on the pitched face. The lowest strip of drift overhangs
    // the zinc gutter and breaks into different lengths of thawed icicle.
    for(const t of [.62,.86]){
      const x=r*t,h=high+(down-high)*t+.43;
      g.tube([x,h,-b+.24],[x,h,b-.24],.044,steel,5);
      for(let z=-b+.48;z<b-.1;z+=2.26) g.tube([x,h-.21,z],[x,h+.08,z],.046,eaves,5);
    }
    for(let z=-b+.17;z<b-.18;z+=.32+rand()*.58) {
      const h=.113+Math.pow(rand(),3)*.57;
      const a:Point=[r,down+.16,z-.115],c:Point=[r+sign*.074,down+.16-h,z];
      g.face(a,[r,down+.16,z+.098],c,null,0x94b7ce);
      g.face(a,c,[r+sign*.08,down+.19,z-.024],null,0xdde6ee);
    }
    for (const face of [-1,1]) {
      const x=sign*(w/2-0.28);
      g.box(x,y-0.41,face*(d/2+0.369),0.202,0.241,1.05,fir);
    }
  }
}

function chalet(g:Foundry, seed:number, w:number,d:number,steps:number, silhouettes=false) {
  const rng=seeds(seed);
  const h=steps*2.91, pitch=w*(0.24+rng()*0.14);
  const stain=larch(wood[seed%4]), lime=cement(colours[seed%5]);
  const shutters=seed%3===1?0x325a51:claret;
  g.box(0,-1.318,0,w+0.184,3.004,d+0.17,cement(0x767275));
  g.box(0,1.64,0,w,2.98,d,lime);
  if(steps>1) g.box(0,(h+3)*0.5,0,w+0.121,h-2.99,d+0.11,stain);
  roof(g,w,d,h,pitch);
  for(const face of [1,-1]) {
    g.local(0,0,face*d*0.5,face===1?0:Math.PI,()=>{
      g.face([-w*0.5,h,0.085],[w*0.5,h,0.085],[0,h+pitch-0.02,0.085],null,stain);
      g.box(0,h+pitch*0.334,0.1,0.742,0.784,0.121,seed%2?gold:rubber);
      g.box(0,h+pitch*0.334,0.178,0.044,0.784,0.046,steel);
      g.box(0,h-0.091,0.082,w,0.169,0.267,stain);
      for (let i=0;i<steps;i++) {
        const y=1.736+i*2.91;
        for (let j=-1;j<=1;j++) {
          const x=j*w*0.302;
          if (j===0&&i===0) {
            g.box(0,1.317,0.082,1.349,2.579,0.218,eaves);
            g.box(0,1.376,0.195,1.136,2.354,0.06,shutters);
            g.box(0,1.939,0.239,0.728,0.747,0.059,gold);
            g.box(0,0.12,0.536,1.794,0.306,0.821,cement(0x81817b));
            continue;
          }
          g.box(x,y,0.148,1.219,1.413,0.158,eaves);
          const l=rng();
          g.box(x,y,0.255,1.035,1.176,0.069,l>0.68?0x2e3742:l<0.22?white:gold);
          g.box(x,y,0.296,0.07,1.18,0.063,fir);
          if (!silhouettes) {
            g.box(x,y+0.125,0.305,1.11,0.069,0.051,fir);
            for (const a of [-1,1]) g.box(x+a*0.891,y,0.148,0.433,1.399,0.171,shutters);
            g.box(x,y-0.727,0.228,1.45,0.107,0.44,snow);
          }
        }
      }
      if (steps>1) {
        const z=0.965;
        g.box(0,3.025,z*0.5,w+0.518,0.27,1.36,stain);
        g.box(0,4.017,z,w+0.486,0.143,0.129,eaves);
        g.box(0,4.13,z,w+0.563,0.098,0.192,snow);
        for(let i=0;i<=(silhouettes?6:16);i++) {
          const x=(i/(silhouettes?6:16)-0.5)*w;
          g.box(x,3.54,z,0.143,1.007,0.116,stain);
        }
        if(!silhouettes) for (const s of [-1,1]) {
          g.tube([s*w*0.385,2.226,0.137],[s*w*0.385,2.931,0.938],0.073,fir,5);
          g.box(s*w*0.483,(h+3)*0.5,0.915,0.207,h-3,0.161,fir);
        }
      }
      if(face===1) g.glow(0,1.881,0.335,0xff993a,0.445);
    });
    g.local(face*w/2,0,0,face>0?-Math.PI/2:Math.PI/2,()=>{
      for(const j of [-1,1]) {
        g.box(j*d*0.398,h/2,0.176,0.236,h,0.257,stain);
        if(!silhouettes) {
          const x=j*d*.448;
          g.tube([x,.26,.177],[x,h-.63,.177],.082,steel,6);
          g.tube([x,h-.63,.177],[x,h-.27,.78],.082,steel,6);
          for(let y=1.02;y<h-.57;y+=1.59) g.tube([x,y,.177],[x,y+.076,.177],.098,0x776461,6);
        }
        for(let i=0;i<steps;i++) {
          g.box(j*d*0.224,1.78+2.91*i,0.118,1.072,1.18,0.13,rng()>0.53?gold:0x37414a);
          g.box(j*d*0.224,1.78+2.91*i,0.202,0.081,1.241,0.077,fir);
          if(!silhouettes) {
            const x=j*d*.224, y=1.78+2.91*i;
            g.box(x,y+.12,.205,1.08,.056,.076,fir);
            g.box(x,y-.66,.224,1.38,.136,.36,snow);
            g.box(x,y+.66,.193,1.28,.131,.17,eaves);
            for(const sign of [-1,1]) {
              g.box(x+.74*sign,y,.162,.362,1.31,.168,shutters);
              g.box(x+.74*sign,y+.46,.248,.356,.072,.046,steel);
              g.box(x+.74*sign,y-.46,.248,.356,.072,.046,steel);
            }
          }
        }
      }
    });
  }
  g.box(-w*0.208,h+pitch-0.281,-d*0.23,0.806,2.862,0.777,cement(0x755954));
  g.box(-w*0.208,h+pitch+1.084,-d*0.23,1.028,0.17,1.007,steel);
  g.box(-w*0.208,h+pitch+1.234,-d*0.23,1.055,0.145,1.038,snow);
  g.box(-w*0.208,h+pitch+1.393,-d*0.23,0.421,0.337,0.434,rubber);
}

/** Far band keeps the exact roof pitch, frame, foundations and warm apertures.
 * Trim and railings subtend less than one pixel at the band boundary. */
function skyline(g:Foundry,seed:number,w:number,d:number,steps:number) {
  const rng=seeds(seed);
  const h=steps*2.91, pitch=w*(0.24+rng()*0.14), stain=larch(wood[seed%4]);
  g.box(0,.28,0,w,5.36,d,cement(colours[seed%5]));
  if(steps>1) g.box(0,(h+2.9)*.5,0,w+.04,h-2.9,d+.04,stain);
  g.box(0,.27,0,w+.29,.81,d+.25,cement(0x56565b));
  g.box(-w*.208,h+pitch-.26,-d*.23,.82,2.84,.81,cement(0x6b5452));
  g.box(-w*.208,h+pitch+1.15,-d*.23,1.13,.26,1.11,snow);
  for(const side of [-1,1]) {
    const z=side*d/2, r=(w/2+0.86)*side,b=d/2+0.98;
    g.face([0,h+pitch+0.31,b],[r,h+0.08,b],[r,h+0.08,-b],[0,h+pitch+0.31,-b],snow);
    g.box(r,h-.125,0,.18,.41,b*2,eaves);
    g.box(0,h-.18,z+side*.052,w,.38,.25,eaves);
    if(steps>1) {
      g.box(0,3.27,z+side*.46,w+.36,.61,1.07,stain);
      g.box(0,3.67,z+side*.935,w+.41,.19,.26,snow);
    }
    g.box(0,1.27,z+side*.088,1.44,2.41,.223,seed%2===0?claret:eaves);
    g.face([-w*0.5,h,z],[w*0.5,h,z],[0,h+pitch,z],null,stain);
    for(let i=0;i<steps;i++) {
      const y=1.74+i*2.91;
      for(const sign of [-1,1]) {
        const x=sign*w*0.302;
        g.face([x-0.58,y-0.64,z+side*0.03],[x+0.58,y-0.64,z+side*0.03],
          [x+0.58,y+0.64,z+side*0.03],[x-0.58,y+0.64,z+side*0.03],rng()>.46?gold:rubber);
        const a=side*(w/2+0.04), b=sign*d*0.224;
        g.face([a,y-0.55,b-0.6],[a,y-0.55,b+0.6],[a,y+0.55,b+0.6],[a,y+0.55,b-0.6],rng()>.53?gold:rubber);
      }
    }
  }
}

function tower(g:Foundry) {
  const h=15.4;
  g.box(0,6.86,0,5.795,17.52,5.795,cement(0xb3987e));
  g.box(0,15.32,0,6.336,0.335,6.336,eaves);
  g.box(0,15.603,0,6.361,0.211,6.361,snow);
  for (let i=0;i<4;i++) {
    g.local(0,0,0,i*Math.PI*0.5,()=>{
      g.box(0,12.059,2.933,2.208,3.196,0.133,steel);
      for(const x of [-0.649,0,0.649]) g.box(x,12.171,3.035,0.379,2.471,0.077,gold);
      g.tube([0,7.609,2.91],[0,7.609,3.164],1.623,rubber,20);
      g.tube([0,7.609,3.167],[0,7.609,3.202],1.475,white,20);
      for (let j=0;j<12;j++) {
        const a=j*Math.PI/6;
        g.box(Math.cos(a)*1.263,7.609+Math.sin(a)*1.263,3.217,0.111,0.16,0.069,rubber);
      }
      g.tube([0,7.609,3.255],[0.842,7.193,3.255],0.104,rubber,5);
      g.tube([0,7.609,3.25],[-0.386,8.903,3.25],0.058,rubber,5);
      g.glow(0,12,3.154,0xffad57,0.756);
    });
  }
  g.tube([0,h+0.33,0],[0,h+3.1,0],4.383,steel,8,2.19);
  g.tube([0,h+3.1,0],[0,h+10.56,0],2.193,0x263638,8,0.14);
  g.tube([0,h+10.56,0],[0,h+11.703,0],0.094,0xd3a75e,7);
}

function outpost(g:Foundry,clinic:boolean) {
  const color=clinic?0xbb392f:0xd68226;
  // Open the front 2.6 m of the building. The rooms and glazed doors
  // occupy this footprint instead of lying against a solid front wall.
  g.box(0,-0.962,0,24.01,2.106,11.737,cement(0x636d72));
  g.box(0,3.31,-1.257,23.752,6.595,8.986,plaster);
  receiving(g,clinic);
  g.box(0,7.19,0,24.078,1.893,11.84,0x70453b);
  g.box(0,8.39,0,25.036,0.696,12.658,steel);
  g.box(0,8.862,0,25.136,0.269,12.832,snow);
  if (!clinic) {
    g.local(0,0,0,Math.PI/2,()=>roof(g,12.695,24.533,9.351,3.722));
    for(const sign of [-1,1]) {
      const x=sign*12.088;
      g.face([x,8.982,-6.382],[x,8.982,6.382],[x,13.12,0],null,wood[0]);
      g.box(x,10.192,0,0.269,1.231,2.842,steel);
      for(const z of [-0.848,0,0.848]) g.box(x+sign*0.16,10.192,z,0.095,0.893,0.731,gold);
    }
    g.box(-5.056,12.356,1.19,0.905,3.965,0.913,cement(0x977268));
    g.box(-5.056,14.43,1.19,1.329,0.136,1.375,snow);
  }
  for(const side of [-1,1]) {
    g.local(0,0,5.805*side,side>0?0:Math.PI,()=>{
      g.box(0,6.379,0.1,24.29,0.282,0.493,color);
      for(let i=-6;i<=6;i++) {
        const x=i*1.724;
        g.box(x,7.243,0.235,1.31,1.048,0.173,i%3?gold:0x4a5b67);
        if(side===1) continue;
        g.box(x,5.013,0.096,1.43,1.873,0.225,steel);
        g.box(x,5.013,0.232,1.159,1.562,0.048,i%4===1?0x385057:gold);
        g.box(x,5.344,0.272,1.285,0.074,0.098,steel);
        if(side===-1) {
          g.box(x,1.884,0.096,1.515,2.22,0.224,steel);
          g.box(x,1.884,0.232,1.299,2.014,0.057,i%5===1?0x385057:white);
          g.box(x,2.44,0.272,1.428,0.069,0.095,steel);
          g.box(x,0.746,0.247,1.576,0.17,0.524,snow);
        }
      }
    });
    g.local(11.89*side,0,0,-side*Math.PI/2,()=>{
      for(const x of [-3.9,-1.95,0,1.95,3.9]) {
        g.box(x,4.8,0.057,1.431,1.872,0.221,steel);
        g.box(x,4.8,0.185,1.175,1.584,0.074,x>0?gold:0x2e4149);
      }
      g.box(0,6.372,0.094,11.723,0.292,0.313,color);
      // Clinical service bay on the wall facing the last approach.
      for(const x of [-4.95,4.95]) {
        g.tube([x,.83,.255],[x,8.3,.255],.116,steel,8);
        g.box(x,.751,.255,.389,1.07,.461,cement(0x757371));
      }
      for(const x of [-3.9,-1.95,0,1.95,3.9]) {
        g.box(x,4.95,.239,1.31,.096,.092,steel);
        g.box(x,3.81,.246,1.68,.148,.526,snow);
        g.box(x,7.27,.235,1.28,.97,.23,x<0?gold:steel);
      }
      g.box(0,1.45,.083,2.6,2.71,.38,steel);
      for(const sign of [-1,1]){
        g.box(sign*.57,1.42,.326,1.109,2.526,.127,color);
        g.box(sign*.57,1.97,.41,.796,.84,.076,white);
        g.box(sign*.112,1.18,.442,.065,.495,.065,steel);
        g.tube([sign*1.39,2.9,.32],[sign*1.39,2.9,1.5],.084,steel,6);
        g.tube([sign*1.39,2.22,.13],[sign*1.39,2.91,1.34],.065,steel,6);
      }
      g.box(0,2.99,.89,3.23,.17,1.64,steel);
      g.box(0,3.14,.89,3.35,.132,1.75,snow);
      g.box(0,.084,.76,3.36,.21,1.518,cement(0x6f7c85));
      g.box(0,2.835,.65,1.42,.082,.24,white);
      g.glow(0,2.7,.82,0xf9bc76,.62);
      if(clinic){
        for(const t of [-1,1]){
          g.box(t*3.07,2.16,.12,1.77,1.77,.247,0xe2ded3);
          g.box(t*3.07,2.16,.26,.463,1.52,.088,red);
          g.box(t*3.07,2.16,.27,1.52,.46,.08,red);
          g.glow(t*3.07,2.17,.386,0xff4420,.52);
        }
      }
    });
    g.box(side*10.409,9.446,2.633,1.067,1.196,2.066,steel);
    g.box(side*10.409,10.141,2.633,1.265,0.207,2.316,snow);
    if (!clinic) {
      for(const k of [0,1]) {
        const x=side*(4.846+4.514*k);
        g.box(x,1.898,5.867,4.222,3.788,0.327,steel);
        for(let j=0;j<9;j++) g.box(x,0.356+0.386*j,6.046,3.98,0.342,0.085,j===6?gold:0xa14a24);
        for (const t of [-1,0,1]) g.box(x+t*1.004,2.67,6.103,0.097,0.485,0.059,rubber);
        g.box(x,4.114,6.165,1.762,0.154,0.32,white);
      }
    }
    // Porte-cochère and supported canopy over the waiting ambulance.
    g.box(side*3.252,1.912,9.914,0.312,4.054,0.362,color);
    g.box(side*3.252,0.453,9.914,0.599,1.202,0.586,steel);
    g.tube([side*3.252,2.337,9.91],[side*3.252,3.943,8.246],0.082,steel);
    g.box(side*1.62,3.75,8.64,1.319,0.158,0.438,white);
    g.glow(side*1.62,3.526,8.64,0xffac4e,1.289);
  }
  g.box(0,4.024,8.337,7.678,0.411,5.382,steel);
  g.box(0,4.293,8.337,7.842,0.19,5.516,snow);
  g.box(0,4.037,11.082,7.75,0.394,0.091,color);
  if(clinic) {
    for(const y of [6.2,10.837]) {
      g.box(0,y,6.53,3.564,3.558,0.546,0xe7dfcd);
      g.box(0,y,6.831,0.94,2.973,0.242,red);
      g.box(0,y,6.835,2.969,0.94,0.242,red);
      g.glow(0,y,7.194,0xff3525,0.65);
    }
    for(const i of [-1,1]) g.box(i*1.41,9,6.317,0.118,2.277,0.114,steel);
  }
}

function transmitter(g:Foundry) {
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(let i=0;i<4;i++) {
    const [x,z]=corners[i],[xx,zz]=corners[(i+1)%4];
    const point=(h:number,next=false):Point=>[(next?xx:x)*(2.19-0.068*h),h,(next?zz:z)*(2.19-0.068*h)];
    g.box(x*2.19,0.026,z*2.19,1.076,2.41,1.09,cement(0x6f7272));
    for(let j=0;j<9;j++) {
      const y=j*3, c=j%2===0?claret:0xe5e3d8;
      g.tube(point(y),point(y+3),0.13,c,5);
      g.tube(point(y),point(y+3,true),0.083,c,5);
      g.tube(point(y,true),point(y+3),0.083,c,5);
      g.tube(point(y+3),point(y+3,true),0.099,c,5);
    }
    g.box(x*0.79,23.118,z*0.791,0.488,3.901,0.404,0xe6e3d4);
    g.tube([x*0.36,27,z*0.36],[x*0.36,29.31,z*0.36],0.077,steel,6);
  }
  g.tube([0,16.763,1.19],[0,16.763,2.676],1.486,steel,16,1.698);
  g.tube([0,16.763,2.684],[0,16.763,2.991],1.683,0xa6a5a0,16,0.781);
  g.tube([0,27,0],[0,31.266,0],0.119,steel,6,0.042);
  g.tube([0,31.24,0],[0,31.696,0],0.182,red,7);
  g.glow(0,31.577,0,0xff4115,1.094);
}

/** Districts beyond the next bend retain their architecture. Near personnel and
 * vehicle detail follow the saved dispatch, independently of the distance gate. */
export function settlements(scene: THREE.Scene, palette: Palette, colliders: Circle[], cargo?:THREE.Object3D) {
  const updates: Array<(f: SpillwayFrame)=>void>=[];
  const anchors: Circle[]=[];
  updates.push(staging(scene,palette,colliders,anchors));
  const here=(id:Site,side:number,range:number)=>{
    const {x,z}=sites[id];
    const road=nearestRoad(x,z);
    const p=roadAt(road.id,road.s,side*range);
    const y=sampleGround(p.x,p.z);
    const yaw=p.yaw+side*Math.PI*0.5;
    anchors.push({x:p.x,z:p.z,r:16});
    function point(a:number,b:number,c:number):Point {
      return [p.x+Math.cos(yaw)*a-Math.sin(yaw)*c,y+b,p.z+Math.sin(yaw)*a+Math.cos(yaw)*c];
    }
    function block(a:number,c:number,width:number,depth:number,angle=0) {
      const [x,,z]=point(a,0,c);
      footprint(colliders,x,z,yaw+angle,width,depth);
    }
    function make(name:string,draw:(g: Foundry)=>void,show?:(f:SpillwayFrame)=>boolean) {
      const g=new Foundry();
      draw(g);
      const group=g.mount(scene,palette,name);
      group.position.set(p.x,y,p.z);
      group.rotation.y=-yaw;
      if(show) updates.push((f)=>{
        const d=(p.x-f.x)**2+(p.z-f.z)**2;
        group.visible=d<240**2 && show(f);
        if(d<72**2) group.pose(f.time);
      });
      return group;
    }
    return {point,block,make};
  };

  for (const id of ["clinic","home"] as const) {
    const clinic=id==="clinic";
    const yard=here(id,1,17.64);
    yard.make(clinic?"Saint-Loup • emergency entrance":"Patrol base • dispatch",g=>outpost(g,clinic));
    yard.block(0,0,24,11.9);
    // A completed drop-off stays visible from the road on later visits.
    // Slide both doors over their rails once. Restored checkpoints open
    // directly on the position of the door at the start of that visit.
    for(const side of [-1,1]){
      const door=yard.make("Receiving • sliding entrance",g=>leaf(g,side));
      const origin=new THREE.Vector3(...yard.point(0,0,0));
      const delta=new THREE.Vector3(...yard.point(side*1.237,0,0)).sub(origin);
      let start:number|undefined,initial=true;
      updates.push(f=>{
        if(clinic?f.delivered:f.returned){
          start??=initial?f.time-1:f.time;
          const amount=Math.max(0,Math.min(1,(f.time-start)*1.22));
          door.position.copy(origin).addScaledVector(delta,amount*amount*(3-2*amount));
        }
        initial=false;
      });
    }
    for(const x of [-3.25,3.25]) yard.block(x,9.91,0.89,0.89);
    yard.make("Standby ambulance",g=>{
      g.local(-7.45,.105,8.274,Math.PI+0.079,()=>wagon(g,0xdfd8c6,true,true));
      g.local(-1.69,.104,9.663,0.421,()=>person(g,clinic?0x38857e:0xd96622,"radio",1));
    },()=>true);
    yard.block(-7.45,8.274,2.022,4.916,0.079);
    yard.block(-1.69,9.663,0.84,0.84);
    yard.make("Open bay • staff awaiting handover",g=>{
      g.local(1.147,.104,9.366,-0.282,()=>person(g,clinic?0xefece1:0xc54020,"wave",0));
      g.box(0,3.312,6.532,1.775,0.187,0.144,gold);
    },f=>clinic?!f.delivered:!f.returned);
    const receivingBay=yard.make("Handover complete",g=>{
      g.box(0,3.312,6.532,1.775,0.187,0.144,lamp(0x86ecac));
      g.glow(0,3.198,6.84,0x86ecac,1.16);
      for (const i of [-1,1]) {
        g.local(i*1.09,.131,7.844,i*.713,()=>person(g,clinic?0x3b8c89:0xc34b2d,"stand",i+1));
      }
      if(clinic) transferCart(g);
    },f=>clinic?f.delivered:Boolean(f.returned));
    if(clinic&&cargo) {
      // Reuse the actual model at the handoff, including a creator's variant.
      // The car rig owns the shared geometry and materials until teardown.
      const box=cargo.clone();
      box.position.set(0,.896,8.21);
      box.rotation.set(0,0,0);
      receivingBay.add(box);
    }
  }
  const crew=here("crew",-1,8.336);
  crew.make("Roadside incident • D2",g=>{
    g.transform((x,y,z)=>[x,y-0.138+0.12*x,z],()=>{
      g.local(-0.6,0,-0.238,-1.26,()=>wagon(g,0xd1c2a9,true,true));
    });
    g.box(2.86,0.231,1.201,1.77,0.428,0.703,steel);
    g.box(2.86,0.477,1.201,1.821,0.069,0.734,snow);
    for(let i=0;i<6;i++) {
      const x=-4.6+0.77*i;
      g.tube([x,-0.21,-0.21],[x,0.68+0.22*Math.cos(i*2.14),-0.15],0.97,snow,8,0.333);
    }
  });
  crew.block(-0.6,-0.238,2.263,5.141,-1.26);
  crew.block(2.84,1.131,1.954,1.276);
  crew.make("Patrol • awaiting pickup",g=>{
    g.local(2.436,0,1.882,0.298,()=>person(g,0xe45d21,"wave",2));
    g.local(3.362,0,1.814,-0.23,()=>person(g,0xd36d22,"cold",3));
    g.tube([4.226,0,1.593],[4.226,0.409,1.593],0.062,red,7);
    g.glow(4.226,0.516,1.593,0xff3211,1.95);
  },f=>!f.crew);

  const lodge=here("lodge",-1,12.78);
  lodge.make("Les Mélèzes • refuge",g=>{
    chalet(g,214,14.93,10.564,3);
    g.box(1.772,0.299,6.084,2.38,0.59,0.46,wood[1]);
    g.box(1.772,0.633,6.084,2.423,0.079,0.503,snow);
  });
  lodge.block(0,0,15.016,10.772);
  lodge.make("Refuge • next patrol",g=>g.local(1.772,0,6.872,0.31,()=>huddle(g,3)),f=>f.patrol!==2&&f.patrol!==3);
  lodge.block(1.772,6.788,2.414,1.036);

  const relay=here("relay",1,12.78);
  relay.make("Col des Aiguilles • repeater",g=>{
    transmitter(g);
    g.local(7.029,0,-0.469,0,()=>chalet(g,813,7.413,6.005,1));
    g.box(0,1.06,2.919,2.881,2.197,0.83,steel);
    g.box(0,2.261,2.919,2.947,0.186,1.068,snow);
    g.box(0,1.216,3.39,1.869,1.28,0.148,0xe28a18);
  });
  relay.block(0,0,5.895,6.777);
  relay.block(7.029,-0.469,7.549,6.193);
  relay.make("Repeater • transmitting",g=>{
    for(let i=-2;i<=2;i++) g.box(i*0.278,1.393,3.49,0.168,0.162,0.092,lamp(0x8ef0a5));
    g.glow(0,1.392,3.669,0x65efae,0.96);
    g.local(2.791,0,3.922,0.488,()=>person(g,0x318480,"radio",2));
  },f=>Boolean(f.relay));
  relay.make("Repeater • patrol arrived",g=>g.local(6.603,0,4.424,0.105,()=>huddle(g,3)),f=>f.patrol===3);
  const centre=here("tram",-1,14.6);
  centre.block(-4.756,6.739,1.036,1.001);

  // Small spatial batches avoid rendering the entire village through the dam.
  const blocks=new Map<string,{near:Foundry,far:Foundry,x:number,z:number}>();
  function district(x:number,z:number) {
    const i=Math.floor(x/138),j=Math.floor(z/138);
    const key=i+","+j;
    let block=blocks.get(key);
    if(!block) {
      block={near:new Foundry(),far:new Foundry(),x:(i+0.5)*138,z:(j+0.5)*138};
      blocks.set(key,block);
    }
    return block;
  }
  function build(x:number,z:number,yaw:number,seed:number,distant=false) {
    const w=7.811+(seed%5)*0.911, d=6.18+(seed%4)*0.875;
    const r=Math.hypot(w,d)*0.5+1.093;
    if (nearestRoad(x,z).distance<r+4.51 || anchors.some(p=>(p.x-x)**2+(p.z-z)**2<(r+p.r)**2)) return;
    const y=sampleGround(x,z);
    if (Math.abs(sampleGround(x+w*0.387,z)-sampleGround(x-w*0.387,z))>3.7) return;
    anchors.push({x,z,r});
    footprint(colliders,x,z,yaw,w+0.195,d+0.325);
    const {near,far}=district(x,z);
    const steps=seed%4===1?1:seed%7===2?3:2;
    near.local(x,y,z,yaw,()=>chalet(near,seed,w,d,steps,distant));
    far.local(x,y,z,yaw,()=>skyline(far,seed,w,d,steps));
  }
  const bell=roadAt("village",426,-13.202);
  const village=new Foundry();
  village.local(bell.x,sampleGround(bell.x,bell.z),bell.z,bell.yaw,()=>tower(village));
  anchors.push({x:bell.x,z:bell.z,r:6});
  footprint(colliders,bell.x,bell.z,bell.yaw,6.051,6.051);
  const rng=seeds(12433);
  for(const id of ["depot","village"] as const) {
    for(let s=42;s<roads[id].length-23;s+=18.631+rng()*12.77) {
      for(const sign of [-1,1]) {
        if(rng()<(id==="depot"?0.61:0.34)) continue;
        const p=roadAt(id,s+4*rng(),sign*(12.16+3.057*rng()));
        build(p.x,p.z,p.yaw+sign*Math.PI/2+(rng()-0.5)*0.16,Math.floor(rng()*100000));
      }
    }
  }
  for(let j=0;j<19;j++) {
    const x=-300.73-(j%3)*22.19-5.21*rng(), z=-44.91-j*11.79-rng()*8.08;
    build(x,z,-Math.PI/2+(rng()-0.5)*0.55,486+j,true);
  }
  for(const id of ["pass","lake","ridge"] as const) {
    for(let j=0;j<3;j++) {
      const sign=j===1?-1:1;
      const p=roadAt(id,(0.218+0.296*j)*roads[id].length,sign*12.851);
      build(p.x,p.z,p.yaw+sign*Math.PI*0.5,986+j);
    }
  }
  village.mount(scene,palette,"Saint-Loup • upper village");
  for(const block of blocks.values()) {
    const {x,z}=block;
    const close=block.near.mount(scene,palette,"Val Serein • chalets");
    const far=block.far.mount(scene,palette,"Val Serein • roofline",false);
    updates.push(f=>{
      const d=(x-f.x)**2+(z-f.z)**2;
      // The opposite bank is exposed through the gallery columns.
      // Keep its balconies and chimney silhouettes across the water.
      close.visible=d<(x< -240 && z> -310 ? 458 : 287)**2;
      far.visible=!close.visible && d<1090**2;
    });
  }
  return (frame:SpillwayFrame)=>{for(const update of updates) update(frame);};
}

/** In the sightline of the first portal the old dining room has become the
 * night office. Projecting bays keep the lamps behind a real sill and sash. */
function watchLodge(g:Foundry,w:number,d:number,y:number,pitch:number,seed:number) {
  const random=seeds(seed+357), beam=larch(0x643621);
  const b=d*.5+.98;
  for(const sign of [-1,1]) {
    const r=sign*(w*.5+.86);
    const edge=(f:number,h:number,z:number):Point=>[r*f,y+pitch-(pitch+.28)*f+h,b+z];
    g.tube(edge(0,-.012,.021),edge(1,-.012,.021),.104,beam,6);
    let height=.35,reach=.02;
    for(let j=0;j<19;j++) {
      const a=j/19,e=(j+1)/19;
      const newHeight=.268+random()*.173,over=.041+random()*.173;
      g.face(edge(a,.372,-.579),edge(e,.372,-.579),edge(e,newHeight,over),edge(a,height,reach),snow);
      g.face(edge(a,.064,reach),edge(e,.064,over),edge(e,newHeight,over),edge(a,height,reach),0xa2b8ca);
      if(random()<.58) {
        const drop=.13+random()**2*.527;
        g.tube(edge(a,.152,reach),edge(a,.14-drop,reach+.018),.049,0xa8bfce,5,.004);
      }
      height=newHeight;reach=over;
    }
    for(let i=0;i<13;i++) {
      const z=-b+.31+i*(2*b-.62)/12;
      const h=y+.07, radius=.171+random()*.143;
      g.solid(oval(r,h-.13,z,radius,.74,.052),oval(r,h+random()*.103,z,.164,.651,.067),0xc3cfdb);
    }
    for(const h of [y+.064,y+pitch*.468]) {
      const x=sign*(h>y+.09?1.18:3.411);
      g.tube([x,h,d/2+.186],[x,h+.021,d/2+.996],.108,beam,5);
    }
    g.local(sign*w*.296,0,d*.5,0,()=>{
      const casing=oval(0,.186,.576,2.583,1.409,.311);
      g.solid(casing,oval(0,.837,.576,2.465,1.321,.317),cement(0x7a7270));
      g.solid(oval(0,.823,.576,2.63,1.428,.332),oval(0,.985,.576,2.607,1.417,.332),beam);
      g.box(0,1.769,.401,2.166,1.62,.062,lamp(sign>0?0xffb45d:0xe58c4a));
      g.box(0,1.565,.56,1.958,.072,.333,fir);
      for(let j=0;j<8;j++) {
        const x=-.847+j*.228,h=.12+.308*random();
        g.box(x,1.6+h/2,.527,.117,h,.071,j%3?0x974733:0x4c433b);
      }
      g.box(0,1.135,.869,1.637,.291,.199,0x783f32);
      g.box(0,1.297,.879,1.744,.062,.287,fir);
      for(const s of [-1,1]) {
        g.box(s*1.158,1.768,.615,.089,1.666,.63,0x6d4229);
        g.face([s*1.119,.979,.959],[s*.848,.979,1.202],[s*.848,2.567,1.202],[s*1.119,2.567,.959],
          lamp(s===sign?0xe68b4f:0xfeae64));
        g.box(s*.813,1.766,1.221,.113,1.664,.128,beam);
        g.box(s*.319,1.766,1.242,.062,1.699,.092,fir);
        for(let k=0;k<4;k++){
          const x=s*(.703+.064*k);
          g.box(x,1.776,.98+.045*(k%2),.073,1.62,.068,k%2===0?0xb46639:0x9e4324);
        }
      }
      g.box(0,2.16,1.249,1.734,.063,.088,beam);
      g.box(0,.975,1.261,1.88,.092,.149,0xd9e3ed);
      g.tube([.163,2.666,.91],[.163,2.111,.91],.014,rubber,5);
      g.tube([.163,2.188,.91],[.163,2.039,.91],.067,0x682e21,9,.196);
      g.tube([.163,2.037,.91],[.163,1.952,.91],.123,white,9,.067);
      g.glow(.163,1.965,1.284,0xff964a,.413);
      g.solid(oval(0,2.558,.625,2.774,1.514,.309),oval(0,2.732,.604,2.657,1.452,.312),beam);
      g.solid(oval(0,2.719,.616,2.811,1.503,.305),oval(0,2.862,.518,2.52,1.327,.342),snow);
    });
  }
  // Cross-braced canopy, service bell and two warm rows under the rafters.
  for(const s of [-1,1]) {
    g.tube([s*.96,.062,d*.5+1.45],[s*.96,2.613,d*.5+1.45],.093,beam,6);
    g.tube([s*.96,1.94,d*.5+1.45],[s*.384,2.618,d*.5+1.45],.063,beam,6);
    g.box(s*.863,2.535,d*.5+.85,.174,.194,1.927,beam);
    g.box(s*.897,1.77,d*.5+1.526,.137,.397,.137,gold);
  }
  g.box(0,2.686,d*.5+.881,2.329,.199,1.939,beam);
  g.box(0,2.829,d*.5+.865,2.284,.134,1.989,snow);
  g.tube([0,2.637,d*.5+1.616],[0,2.433,d*.5+1.616],.063,0xb28444,8,.152);
  for(let j=-5;j<=5;j++) {
    const x=j*w/11.81, h=3.046-.173*Math.cos(.7*x);
    g.tube([x,h+.13,d*.5+1.119],[x,h,d*.5+1.119],.017,fir,4);
    g.tube([x,h,d*.5+1.119],[x,h-.086,d*.5+1.119],.061,j%3?gold:white,7,.043);
  }
}

/** Both rear doors are swung back on their hinges. A rack of insulated
 * boxes leaves the centre clear for a casualty sled. */
function loadingBay(g:Foundry) {
  g.box(0,1.046,1.184,1.64,.102,2.287,steel);
  for(const s of [-1,1]) {
    const x=s*.62;
    g.box(x,1.473,.887,.349,.775,1.651,0xbfc2b6);
    for(const z of [.464,1.318]) {
      g.box(x,1.869,z,.331,.163,.683,0x9f3922);
      g.box(x,1.917,z+.335,.303,.033,.024,0xc79a45);
      for(const i of [0,1,2])g.box(x,1.198+.214*i,z+.358,.259,.028,.066,rubber);
    }
    g.tube([s*.326,1.136,.164],[s*.326,1.136,2.332],.031,steel,6);
    g.box(s*.576,2.146,1.523,.097,.067,1.241,white);
    g.local(s*.766,0,2.296,-s*1.219,()=>{
      g.box(0,1.552,.363,.091,1.222,.738,0xa33226);
      g.box(-s*.064,1.552,.36,.073,1.183,.656,0xe7d6b1);
      g.box(-s*.118,1.774,.366,.051,.508,.51,0x2e3c45);
      g.box(-s*.096,1.27,.36,.052,.108,.681,claret);
      g.box(-s*.114,1.431,.667,.058,.163,.061,steel);
      for(const h of [1.092,1.493,2.027]) g.box(0,h,.014,.153,.085,.148,rubber);
    });
    g.box(s*.693,.731,2.512,.21,.157,.061,red);
    g.glow(s*.692,.743,2.579,0xff3a15,.53);
  }
  g.box(0,2.163,2.221,.745,.09,.089,white);
  g.glow(0,2.113,2.332,0xffae52,.581);
  g.box(0,.747,2.554,1.279,.119,.501,steel);
  for(let j=0;j<7;j++)g.box(-.484+j*.16,.813,2.548,.101,.012,.422,0x918576);
}

/** The depot houses have been altered by different tenants. Coordinates are
 * measured from the front wall, just inside the depth of the existing stoop. */
function depotFront(g:Foundry,w:number,h:number,pitch:number,seed:number) {
  const random=seeds(seed+923);
  const lodge=seed===622, hostel=seed===511, shed=seed===477;
  const oak=larch(lodge?0x6f452e:0x482f23);
  const shutters=lodge?0x24544b:hostel?0x883e2e:0x485c51;
  const roofline=h+pitch;
  // The old timber framing is exposed in the watch loft. The storehouse
  // opposite has a rendered gable and a loft door that opens under the hoist.
  if(hostel||lodge) {
    const field=hostel?cement(0xcebd99):larch(0xab6740);
    g.face([-w*.478,h,.097],[w*.478,h,.097],[0,roofline-.132,.097],null,field);
    for(const s of [-1,1]) {
      const foot=s*w*.452;
      g.tube([foot,h+.036,.165],[0,roofline-.206,.165],.1,oak,5);
      g.tube([foot*.543,h,.211],[foot*.543,h+pitch*.415,.211],.096,oak,5);
      g.tube([foot*.866,h+.056,.166],[foot*.543,h+pitch*.368,.166],.081,oak,5);
      g.tube([foot*.543,h,.201],[s*1.066,h+pitch*.653,.201],.075,oak,5);
    }
    g.box(0,roofline-.385,.173,.164,.471,.317,oak);
    const lintel=h+pitch*.588;
    g.box(0,lintel,.326,2.17,.164,.823,oak);
    g.box(0,lintel+.109,.327,2.269,.079,.907,snow);
    g.box(0,h+.148,.338,2.23,.16,.652,oak);
    g.box(0,h+.265,.406,2.374,.123,.683,snow);
    const height=lintel-h-.379;
    const centre=h+.301+height/2;
    g.box(0,centre,.214,1.884,height,.194,eaves);
    for(const s of [-1,1]) {
      g.box(s*.429,centre,.337,.78,height-.074,.076,
        lodge?lamp(s<0?0xe47c3a:0xffb362):shutters);
      g.box(s*.898,centre,.433,.134,height+.138,.377,oak);
      if(lodge) {
        g.box(s*.427,centre,.393,.052,height,.064,fir);
        g.box(s*.427,centre+.128,.423,.818,.062,.071,eaves);
        for(let k=0;k<5;k++) {
          const x=s*(.638+k*.041);
          g.box(x,centre,.408+.013*(k%2),.047,height-.09,.056,k%2?0xad5826:0x9a4321);
        }
      } else {
        g.tube([s*.069,centre-.544,.408],[s*.764,centre+.541,.408],.058,oak,4);
        for(const y of [centre-.462,centre+.463])g.box(s*.618,y,.431,.537,.076,.051,steel);
      }
    }
    if(hostel) {
      g.tube([0,lintel-.158,.145],[0,lintel-.158,1.508],.117,oak,5);
      g.tube([-.092,lintel-.212,1.359],[.092,lintel-.212,1.359],.164,steel,9);
      g.tube([.059,lintel-.201,1.384],[.058,h-.383,1.384],.017,rubber,5);
      g.tube([.058,h-.381,1.384],[.058,h-.604,1.378],.072,steel,6,.038);
    } else {
      // Radio aerial lashed to the outer ridge beam. The still end of the
      // feed runs down the fascia and into the lit watch room.
      const mast=roofline+2.17;
      g.tube([0,roofline-.396,.834],[0,mast,.834],.049,0x545b62,6,.023);
      for(const s of [-1,1]){
        g.tube([0,mast-.611,.834],[s*2.536,roofline-pitch*.451,.867],.012,steel,4);
        g.tube([0,roofline-.291,.807],[s*1.237,roofline-.963,.832],.035,oak,5);
      }
      g.tube([-.926,mast-.37,.375],[.806,mast-.37,1.229],.026,0x828784,5);
      for(let i=0;i<6;i++) {
        const x=-.815+.303*i, z=.831+x*.493;
        const l=.624-.053*i;
        g.tube([x-l*.493,mast-.361,z+l],[x+l*.493,mast-.361,z-l],.021,steel,5);
      }
      g.tube([0,roofline-.344,.834],[-1.157,lintel,.714],.022,rubber,4);
      g.tube([-1.157,lintel,.714],[-1.16,lintel,.126],.022,rubber,4);
    }
  }
  // A curtain, sash and shelf stand at different depths. Leave one full
  // pane open behind the radio operator on the west balcony.
  function room(x:number,y:number,width:number,lit:number) {
    const hw=width/2;
    g.box(x,y,.307,width+.181,1.574,.117,eaves);
    g.box(x,y,.381,width,1.338,.051,lamp(lit));
    for(const s of [-1,1]) {
      g.box(x+hw*s,y,.461,.087,1.611,.238,oak);
      for(let j=0;j<4;j++){
        const a=x+(hw-.07-.061*j)*s;
        const edge=a-s*(.097+random()*.132);
        g.face([a,y-.66,.433],[a+.068*s,y-.66,.441],[edge+.06*s,y+.659,.462],
          [edge,y+.659,.457],j%2?0xa24020:0xb7602e);
      }
    }
    for(const j of [-1,1])g.box(x+j*hw*.419,y,.489,.053,1.394,.069,oak);
    g.box(x,y+.191,.481,width,.046,.089,fir);
    g.box(x,y-.734,.461,width+.216,.135,.417,oak);
    g.box(x,y-.64,.511,width+.298,.066,.382,snow);
    g.box(x,y+.729,.453,width+.288,.137,.313,oak);
    g.tube([x+.162,y+.645,.442],[x+.162,y+.313,.442],.013,rubber,4);
    g.tube([x+.162,y+.367,.443],[x+.162,y+.257,.443],.034,0x893c22,7,.103);
    g.glow(x+.16,y+.226,.613,0xff9d48,.336);
  }
  if(lodge) {
    room(0,4.647,2.164,0xffae66);
    room(-w*.302,4.647,1.394,0xbc602a);
  } else if(hostel) {
    room(w*.302,4.647,1.94,0xe4975a);
  } else if(shed) {
    room(0,4.647,1.513,0xd8823b);
  }
  // One side has already drawn its shutters for the night.
  const closed=shed?0:hostel?2:1;
  const x=w*.302*(lodge||shed?1:-1), y=1.736+2.91*closed;
  for(const s of [-1,1]) {
    g.box(x+s*.294,y,.353,.566,1.327,.076,shutters);
    for(let i=0;i<6;i++)g.box(x+s*.294,y-.508+i*.204,.398,.537,.118,.056,shutters);
    for(const h of [-.51,.51])g.box(x+s*.421,y+h,.432,.391,.058,.049,steel);
  }
  if(lodge||shed) {
    // Frost caps the weathered plank ends. The centre section of the lodge
    // is left open so someone can wave through the rail above the door.
    const n=lodge?36:23;
    for(let i=0;i<n;i++){
      const x=((i+.5)/n-.5)*w;
      if(lodge&&Math.abs(x)<1.57)continue;
      const bottom=3.031+random()*.126;
      const a=x-w*.486/n,b=x+w*.486/n;
      const plank=larch(random()<.55?0x995538:0x70402e);
      g.face([a,bottom,1.034],[b,bottom-.024,1.034],[b,3.978,1.034],[a,3.978,1.034],plank);
      if(i%3===0) {
        const h=4.174+random()**2*.139;
        g.solid(oval(x,4.133,.969,.757,.268,.047),oval(x+.024,h,.97,.543,.17,.046),0xc0cfdd);
      }
    }
    for(const s of [-1,1]) {
      g.box(s*w*.324,3.223,1.059,w*.351,.131,.139,oak);
      if(lodge)g.box(s*w*.324,3.71,1.053,w*.351,.074,.066,shutters);
    }
  }
  if(hostel||shed) {
    // Split firewood and its sloping, snow-laden lean-to sit under the
    // balcony, beside the door rather than out in the traffic corridor.
    const base=hostel?-1.776:1.842;
    for(const s of [-1,1])g.box(base+s*.743,.962,.876,.107,1.952,.11,oak);
    g.box(base,.043,.564,1.551,.217,.848,oak);
    for(let i=0;i<7;i++)for(let j=0;j<6;j++){
      const x=base-.563+.213*j+.092*(i%2);
      const y=.241+.183*i, z=.837+random()*.134;
      const r=.088+.018*random();
      g.tube([x,y,.13],[x,y,z],r,0x54302a,6);
      g.tube([x,y,z],[x,y,z+.017],r*.817,random()<.5?0x9a6743:0xbe8952,6);
    }
    g.transform((a,b,c)=>[base+a,2.066+b-c*.219,c],()=>{
      g.box(0,0,.585,1.847,.138,1.12,oak);
      g.box(0,.146,.612,1.897,.174,1.196,snow);
    });
  } else if(lodge) {
    // The patrol's spare touring skis have curled tips and metal bindings.
    const x=-w*.456;
    g.box(x,.096,.413,.855,.264,.642,oak);
    g.box(x,1.433,.317,.865,.14,.252,oak);
    for(let j=0;j<4;j++) {
      const base=x+(j-1.5)*.173;
      const tilt=j<2?-.086:.067, h=j<2?2.166:1.949;
      const ski=(u:number,y:number,z=0):Point=>[base+u+tilt*y,y,.713-.161*y+z];
      const finish=j<2?0xb43725:0xbb8736;
      g.face(ski(-.062,.186),ski(.062,.186),ski(.071,h),ski(-.071,h),finish);
      g.face(ski(-.071,h),ski(.071,h),ski(.045,h+.173,.172),ski(-.045,h+.173,.172),finish);
      g.tube(ski(-.062,.186,.009),ski(-.071,h,.009),.009,steel,4);
      for(const y of [.762,1.087]) {
        const p=ski(0,y,.06);
        g.box(p[0],p[1],p[2],.128,.092,.133,steel);
        g.box(p[0],p[1]+.04,p[2]+.065,.107,.057,.098,0xc2c5bf);
      }
    }
  }
}

/** The reverse sightline through the first vault reaches the county yard.
 * Its second team loads a stretcher while the car is out on patrol. */
function staging(scene:THREE.Scene,palette:Palette,colliders:Circle[],anchors:Circle[]) {
  const g=new Foundry(), call=new Foundry(), plumes:Point[]=[];
  for(const [m,offset,seed] of [[16,17.24,622],[24,-14.63,511],[53,15.55,477],[61,-13.97,429]]) {
    const p=roadAt("depot",m,offset);
    const yaw=seed===622?-2.595:offset>0?-2.21:2.498;
    const y=sampleGround(p.x,p.z);
    const h=seed===511?3:2;
    const w=seed===622?11.46:10.14,d=seed===622?8.21:8.79;
    anchors.push({x:p.x,z:p.z,r:9.07});
    footprint(colliders,p.x,p.z,yaw,w,d);
    g.local(p.x,y,p.z,yaw,()=>{
      chalet(g,seed,w,d,h);
      const pitch=w*(0.24+seeds(seed)()*0.14);
      if(seed===622) watchLodge(g,w,d,h*2.91,pitch,seed);
      g.local(0,0,d*.5,0,()=>depotFront(g,w,h*2.91,pitch,seed));
      plumes.push(g.point(-w*0.208,h*2.91+pitch+1.566,-d*0.23));
      for(const side of [-1,1]) {
        g.tube([side*4.296,0.029,5.36],[side*4.296,2.969,5.36],0.148,fir,6);
        g.box(side*2.362,2.792,5.31,0.353,0.268,0.332,gold);
        g.glow(side*2.362,2.63,5.353,0xff8425,0.766);
      }
    });
    if(seed===622)call.local(p.x,y,p.z,yaw,()=>{
      call.local(-.21,3.142,d*.5+.752,.38,()=>person(call,0xa64023,"radio",1));
    });
  }
  const signal=new Foundry();
  const lift=roadAt("depot",37,7.317);
  for(const [m,offset] of [[28,-7.65],[37,7.317]]) {
    const p=roadAt("depot",m,offset);
    const loading=m===37;
    const yaw=p.yaw+(loading?0:Math.PI-.107);
    const y=sampleGround(p.x,p.z);
    footprint(colliders,p.x,p.z,yaw,2.144,4.873);
    call.local(p.x,y,p.z,yaw,()=>{
      wagon(call,loading?0xca4523:0xeee3cd,true,true,false,loading);
      if(loading) {
        loadingBay(call);
        const [x,,z]=call.point(0,0,2.612);
        footprint(colliders,x,z,yaw,3.116,.61);
        for(const s of [-1,1]) {
          const [x,h,z]=call.point(s*.59,2.563,-1.306);
          signal.glow(x,h,z,0xff9428,1.814);
        }
      } else for(const i of [-1,1])call.glow(i*.59,2.558,-1.322,0xff8b0a,.76);
      call.tube([.534,.244,2.23],[.556,.219,2.611],.058,steel,6);
    });
  }
  // The cordon bounds the working area; nearest edge is a metre outside the
  // traffic lane. No invisible blocker follows the porters through the road.
  const pad=roadAt("depot",28.55,7.317);
  footprint(colliders,pad.x,pad.z,pad.yaw,2.69,11.532);
  for(const m of [23.013,25.51,28.132,30.62,33.371]) {
    const p=roadAt("depot",m,6.087),y=sampleGround(p.x,p.z);
    call.local(p.x,y,p.z,p.yaw,()=>{
      call.box(0,.034,0,.373,.072,.37,rubber);
      call.tube([0,.063,0],[0,.493,0],.152,0xe44619,7,.046);
      call.tube([0,.289,0],[0,.381,0],.102,0xffeca5,7,.077);
      call.tube([0,.487,0],[0,.526,0],.054,steel,7);
    });
  }
  const observer=roadAt("depot",25,8.458);
  call.local(observer.x,sampleGround(observer.x,observer.z),observer.z,observer.yaw,()=>{
    call.box(0,.224,.86,.541,.471,.779,0xb7491b);
    call.box(0,.486,.86,.558,.074,.787,snow);
    for(const s of [-1,1])call.box(0,.263,.86+s*.258,.581,.499,.059,steel);
    call.local(0,0,0,1.919,()=>person(call,0xc03729,"radio",3));
  });
  // A single moving assembly keeps the stretcher grips in the medics' hands
  // as both pairs of feet step and the loaded sled reaches the open doors.
  const carry=new Foundry();
  for(const i of [-1,1]) {
    carry.local(0,0,i*1.407,i>0?Math.PI:0,()=>person(carry,i>0?0xe9441e:0xfa8026,"carry",i>0?2:1));
    carry.tube([i*.291,.819,-1.161],[i*.291,.819,1.161],.036,steel,7);
    carry.tube([i*.329,.751,-.879],[i*.329,.458,-.734],.029,steel,6);
    carry.tube([i*.329,.751,.879],[i*.329,.458,.734],.029,steel,6);
    carry.tube([i*.329,.458,-.734],[i*.329,.458,.734],.031,steel,6);
  }
  carry.box(0,.767,0,.73,.112,1.843,steel);
  carry.solid(oval(0,.84,0,.693,1.833,.096),oval(0,1.024,0,.567,1.695,.119),0xd5d6c8);
  for(const z of [-.561,.151,.682]) {
    carry.box(0,1.026,z,.594,.026,.094,claret);
    for(const s of [-1,1])carry.tube([s*.273,1.036,z],[s*.331,.774,z],.034,claret,5);
    carry.box(.056,1.049,z,.094,.023,.117,steel);
  }
  const group=g.mount(scene,palette,"Fontaine • duty houses");
  const yard=call.mount(scene,palette,"Fontaine • loading bay");
  const porters=carry.mount(scene,palette,"Fontaine • casualty transfer");
  const pulse=signal.mount(scene,palette,"Fontaine • ambulance beacon",false);
  const smoke=woodsmoke(scene,plumes);
  const first=roadAt("depot",24.61,7.317),last=roadAt("depot",32.49,7.317);
  const y0=sampleGround(first.x,first.z),y1=sampleGround(last.x,last.z);
  return (f:SpillwayFrame)=>{
    const d=(pad.x-f.x)**2+(pad.z-f.z)**2;
    group.visible=d<573**2;
    yard.visible=porters.visible=d<220**2;
    pulse.visible=d<260**2&&Math.cos(8.4*f.time)>.21;
    if(yard.visible) {
      const t=Math.min(1,f.time/12.86),u=t*t*(3-2*t);
      const gait=u*20*Math.PI;
      porters.position.set(first.x+(last.x-first.x)*u,y0+(y1-y0)*u+.009*Math.sin(gait)**2,
        first.z+(last.z-first.z)*u);
      porters.rotation.y=-lift.yaw;
      if(d<142**2) {
        porters.pose(gait);
        yard.pose(f.time);
      }
    }
    smoke(f.time);
  };
}
