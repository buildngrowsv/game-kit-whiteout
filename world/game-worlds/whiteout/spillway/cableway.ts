import * as THREE from "three";
import { nearestRoad, roadAt, sites } from "../district";
import { Foundry, type Point, type Circle, type Palette, mix, oval, steel, snow, rubber, white, lamp, gold, red, cement, footprint } from "./foundry";
import { upperStation } from "./hydro";
import { huddle, person } from "./people";

function car(g: Foundry, paint: number) {
  const cabin=(y:number,w:number,d:number)=>oval(0,y,0,w,d,0.316);
  g.solid(cabin(-5.82,2.89,4.62),cabin(-5.49,3.12,4.94),steel);
  g.solid(cabin(-5.49,3.12,4.94),cabin(-4.64,3.24,5.1),paint);
  g.solid(cabin(-4.64,3.26,5.12),cabin(-4.48,3.27,5.13),0xf7e1b0);
  g.solid(cabin(-4.48,3.18,5.03),cabin(-3.07,3.17,5.03),rubber);
  g.solid(cabin(-3.08,3.35,5.31),cabin(-2.84,3.26,5.2),paint);
  g.solid(cabin(-2.82,3.23,5.14),cabin(-2.72,3.09,5.06),snow);
  for(const i of [-1,1]) {
    g.local(i*1.604,0,0,-i*Math.PI/2,()=>{
      for(let j=-2;j<=2;j++) {
        g.box(j*0.858,-3.776,0,0.748,1.195,0.038,j===1?white:gold);
        g.box(j*0.858,-3.37,0.027,0.751,0.041,0.036,rubber);
        if(j%2===0) g.box(j*0.858-0.09,-4.222,0.03,0.3,0.32,0.024,0x613f2d);
      }
      g.glow(0,-3.82,0.19,0xff9832,0.56);
      g.box(0,-5.25,0.049,4.32,0.101,0.069,0xffca6b);
      for (const j of [-1,1]) g.box(j*0.456,-4.23,0.044,0.052,2.45,0.064,steel);
    });
    for(let j=-1;j<=1;j++) g.box(j*0.794,-3.79,i*2.519,0.711,1.181,0.059,j===0?gold:white);
    g.box(0,-5.149,i*2.536,2.302,0.124,0.066,0xf6d9a0);
    g.box(i*1.2,-5.274,-2.537,0.12,0.105,0.063,red);
    g.tube([i*0.71,-2.74,0],[i*0.22,-0.21,0],0.128,steel,7);
    g.tube([0,-2.78,i*1.45],[0,-1.128,0],0.082,steel,6);
    g.tube([-0.226,-0.037,i*0.587],[0.226,-0.037,i*0.587],0.226,rubber,10);
    g.tube([-0.238,-0.037,i*0.587],[0.238,-0.037,i*0.587],0.138,0x8f8f89,10);
  }
  g.box(0,-0.343,0,0.564,0.275,2.189,steel);
  g.box(0,-2.484,0,1.75,0.475,1.05,rubber);
}

function terminal(g:Foundry) {
  // The concrete switchyard doubles as the base for a raised boarding platform.
  g.box(0,1.672,0,12.1,6.41,8.38,cement(0x7c817f));
  g.box(0,5.063,0,13.35,0.41,9.14,steel);
  g.box(0,5.345,0,13.46,0.16,9.27,snow);
  for(const x of [-4.91,0,4.91]) {
    g.box(x,8.94,-2.4,0.531,7.11,0.47,steel);
    g.tube([x,5.461,0.37],[x,11.44,-2.4],0.17,steel,6);
    g.box(x,12.55,-2.4,0.747,0.77,3.91,0xb74727);
  }
  g.box(0,12.953,-1.9,12.03,0.673,4.56,rubber);
  g.box(0,13.33,-1.9,12.28,0.176,4.73,snow);
  g.box(0,2.24,4.27,11.33,3.73,0.261,0x32383b);
  for(let i=-5;i<=5;i++) {
    if(Math.abs(i)>1) {
      g.box(i,2.67,4.412,0.832,1.755,0.049,i%3===0?0x61554a:0x344353);
      g.box(i,3.219,4.46,0.9,0.069,0.052,rubber);
    }
  }
  g.box(0,1.9,4.442,2.74,3.217,0.165,0x466064);
  for (const i of [-1,1]) {
    g.box(i*0.662,2.457,4.55,0.981,1.59,0.067,0x6f8584);
    g.box(i*0.181,1.282,4.64,0.074,0.575,0.106,rim);
    g.box(i*4.731,2.009,5.681,0.186,4.08,0.214,steel);
    g.box(i*4.731,0.113,5.681,0.471,0.683,0.45,cement(0x8b918e));
    g.tube([i*4.731,2.778,5.681],[i*4.731,3.81,6.421],0.081,steel,6);
    g.box(i*0.96,5.827,4.282,10.29,0.141,0.13,steel);
  }
  g.box(0,4.04,5.371,12.25,0.293,3.031,0xd44d21);
  g.box(0,4.219,5.371,12.37,0.134,3.087,snow);
  for(let i=-6;i<=6;i++) g.box(i,5.816,4.27,0.068,0.91,0.068,steel);
  g.box(0,6.247,4.267,12.027,0.089,0.089,steel);
  g.box(0,0.041,5.97,11.73,0.324,3.68,cement(0x7c848b));
  g.box(0,0.097,7.873,10.58,0.155,0.513,cement(0x9fa9b2));
  g.box(3.903,0.734,7.23,2.217,0.594,0.531,0x804425);
  g.box(3.903,0.519,7.322,2.41,0.143,0.62,0xbf7d41);
  // Warning chevrons at the breaker kiosk.
  g.box(-4.819,1.367,6.68,0.986,2.291,0.69,steel);
  g.box(-4.819,2.557,6.68,1.18,0.116,0.879,snow);
  g.box(-4.819,1.392,7.061,0.792,1.667,0.083,0xd4852e);
  g.box(-4.819,1.765,7.14,0.594,0.425,0.091,rubber);
  g.tube([-4.819,1.25,7.196],[-4.819,1.563,7.313],0.058,rubber);
  g.box(-4.819,1.563,7.313,0.301,0.108,0.093,0xcc4924);
  for(let i=0;i<23;i++) {
    const y=0.173+i*0.228,z=4.06-i*0.336;
    g.box(7.255,y,z,1.766,0.174,0.382,steel);
    if(i%4===0) g.box(8.047,y+0.53,z,0.075,1.101,0.06,steel);
  }
  for (const x of [6.56,8.047]) {
    g.tube([x,1.179,4.22],[x,6.23,-3.421],0.058,steel,6);
    g.tube([x,-0.029,4.22],[x,5.021,-3.421],0.101,steel,6);
  }
}
const rim=0xbdc4c4;

export function cableway(scene: THREE.Scene, palette: Palette, colliders: Circle[]) {
  const foot=nearestRoad(sites.tram.x,sites.tram.z);
  const hub=roadAt("lake",foot.s,-14.6), yaw=hub.yaw-Math.PI/2;
  const works=new Foundry(), warm=new Foundry(), trapped=new Foundry();
  const board=(g:Foundry,draw:()=>void)=>g.local(hub.x,hub.y-0.1,hub.z,yaw,draw);
  board(works,terminal.bind(null,works));
  footprint(colliders,hub.x,hub.z,yaw,15.8,8.5);
  board(works,()=>{
    for(const xx of [-4.8,4.8,0]) {
      const [x,,z]=works.point(xx,0,6.33);
      colliders.push({x,z,r:1.46});
    }
  });
  board(trapped,()=>{
    trapped.local(-0.516,0.206,7.347,0,()=>huddle(trapped,6));
    trapped.box(-4.819,1.768,7.205,0.34,0.114,0.108,red);
    trapped.glow(-4.819,1.83,7.406,0xff3819,0.925);
    trapped.box(-1.04,3.853,6.56,0.533,0.098,0.236,gold);
    trapped.glow(-1.04,3.709,6.56,0xff9c49,0.61);
  });
  board(warm,()=>{
    warm.local(1.85,0.206,6.861,-0.2,()=>person(warm,0xe78d2b,"wave",3));
    warm.box(-4.819,1.769,7.205,0.34,0.114,0.108,lamp(0x83efab));
    warm.glow(-4.819,1.769,7.406,0x70efa2,0.9);
    for(const i of [-1,1]) {
      warm.box(i*2.65,3.833,6.412,2.282,0.123,0.288,white);
      warm.glow(i*2.65,3.636,6.407,0xffae59);
      for(let j=2;j<=5;j++) warm.box(i*j,2.67,4.444,0.804,1.752,0.016,j%2?gold:white);
      warm.box(i*0.662,2.457,4.597,0.942,1.54,0.02,gold);
    }
  });
  const start:Point=[hub.x,hub.y+12.43,hub.z];
  const end=upperStation;
  const dx=end[0]-start[0], dz=end[2]-start[2];
  const angle=Math.atan2(dx,-dz);
  const position=(t:number,offset:number):Point=>{
    const [x,y,z]=mix(start,end,t);
    return [x+Math.cos(angle)*offset,y-4*t*(1-t)*6.8,z+Math.sin(angle)*offset];
  };
  const cables=new Foundry();
  const cabins=[-1,1].map((i)=>{
    const offset=i*2.63;
    for (let n=0;n<32;n++) {
      const a=position(n/32,offset), b=position((n+1)/32,offset);
      cables.tube(a,b,0.117,0x313840,6);
      cables.tube([a[0],a[1]-0.48,a[2]],[b[0],b[1]-0.48,b[2]],0.061,steel,5);
    }
    const g=new Foundry();
    car(g,i<0?0xb53820:0xdd832c);
    return g.mount(scene,palette,i<0?"Roche Noire A":"Roche Noire B");
  });
  cables.mount(scene,palette,"Track ropes and haul lines",false);
  works.mount(scene,palette,"Roche Noire • lower terminal");
  const cold=trapped.mount(scene,palette,"Stranded party • six");
  const lit=warm.mount(scene,palette,"Roche Noire • power restored");
  return (tramTime:number,time:number,x:number,z:number)=>{
    const stalled=tramTime<0;
    const d=(hub.x-x)**2+(hub.z-z)**2;
    cold.visible=stalled&&d<240**2;
    lit.visible=!stalled;
    if(d<72**2) { cold.pose(time);lit.pose(time); }
    // No phase jump when power returns. Ease into an 86-second round trip.
    const t=stalled?0:tramTime-2*(1-Math.exp(-tramTime/2));
    const run=0.5+0.486*Math.cos(Math.acos(0.1/0.486)+t*2*Math.PI/86);
    for(let i=0;i<2;i++) {
      const cabin=cabins[i];
      cabin.position.set(...position(i?1-run:run,i?2.63:-2.63));
      cabin.rotation.set(0,-angle,0.018*Math.sin(time*1.14+i*2.76),"YXZ");
    }
  };
}
