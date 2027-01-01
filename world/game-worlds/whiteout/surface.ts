import { Vector3 } from "three";
import { clamp, inGallery, lerp, nearestRoad, roadAt, roads, type Foot, type Point } from "./district";
import { isFrozenLake, sampleGround } from "./highcountry";
import type { GroundProbe } from "../../src/lib/game-studio/worlds/motion/terrain";

export type Circle = {
  x:number; z:number; r:number;
  vx?:number; vz?:number; vehicle?:"returnPlough";
};
export const icePatches = [[58,88],[125,177],[198,212]] as const;
// Melt runs from the eastern drains across the crown. Each of the four
// contact patches can therefore encounter the same freeze at a different
// instant. The paving and approach indicator share this station correction.
export function freezeStation(s:number,offset:number) {
  return s+.23*offset+1.14*Math.sin(offset*1.631+.53)+.41*Math.sin(offset*4.322)+.18*Math.sin(offset*9.3);
}
export const slideS = nearestRoad(20,-640).s;
export const slideTime = 34;
export const ploughStop = roads.valley.length+slideS-14;

export function cellStorm(x:number,z:number,time:number) {
  // Two low fronts sweep across the basin in opposite directions.
  const dx=(x-410*Math.cos(time*.022)) / 233;
  const dz=(z+420+385*Math.sin(time*.025)) / 295;
  const peak=(x-45-255*Math.sin(time*.018)) / 283;
  const tail=(z+1090-250*Math.cos(time*.02)) / 330;
  return clamp(.07+.99*Math.exp(-dx*dx-dz*dz)+.84*Math.exp(-tail*tail-peak*peak));
}

export function roadSnow(foot:Foot,snowLine:number,plough:number,weather:number) {
  const cleared = foot.id==="valley" ? foot.s<plough : foot.id==="pass" && foot.s+roads.valley.length<plough;
  if(inGallery(foot)) return .03;
  return clamp(.28+(foot.y-snowLine)*.033 + weather*.42 + (foot.id==="ridge"?.28:0) - (cleared?.22:0),.04,.98);
}
export function surface(r:Foot,x:number,z:number,snowLine:number,plough:number,weather:number) {
  if(r.distance>r.width*.5+.25) return isFrozenLake(x,z)?"ice":"deep";
  if(r.id==="valley") {
    const station=freezeStation(r.s,r.offset);
    if(icePatches.some(([a,b])=>station>=a && station<=b)) return "blackIce";
  }
  if(inGallery(r)) return "wet";
  const cover=roadSnow(r,snowLine,plough,weather);
  if(cover>.71) return "snow";
  if(cover>.25||r.distance>r.width*.41) return "slush";
  return "wet";
}

export function bank(s:number,edge:number,sign:number) {
  // Cross sections continue past the asphalt edge to meet the natural terrain.
  return (.15+.04*Math.sin(s*.44)+.055*Math.sin(s*.17*sign+1.4))*clamp((edge+.21)/.7);
}
export function drivingHeight(x:number,z:number,r=nearestRoad(x,z)) {
  const edge=r.distance-r.width*.5;
  if(edge>1.36) return sampleGround(x,z);
  const y=r.y+bank(r.s,edge,Math.sign(r.offset));
  return edge<.44 ? y : lerp(y,sampleGround(x,z),clamp((edge-.44)/.92));
}

export function roadProbe(snowLine:number,state:{time:number;plough:number}):GroundProbe {
  return (x,z,ceiling=Infinity)=>{
    const road=nearestRoad(x,z);
    let y=drivingHeight(x,z,road);
    let normal:Vector3;
    if(road.distance<road.width*.5-.4) {
      const rise=roadAt(road.id,road.s+1).y-roadAt(road.id,road.s-1).y;
      const right=Math.cos(road.yaw),front=Math.sin(road.yaw);
      // A wheel briefly settles in either compacted groove, strongest in soft snow.
      const rut=Math.abs(Math.abs(road.offset)-road.width*.22);
      y-=.021*Math.exp(-((rut-.72)**2)/.04);
      y+=.004*Math.sin(road.s*3.9+road.offset);
      normal=new Vector3(-front*rise*.5,1,right*rise*.5).normalize();
    } else {
      const d=.21;
      normal=new Vector3(drivingHeight(x-d,z)-drivingHeight(x+d,z),2*d,
        drivingHeight(x,z-d)-drivingHeight(x,z+d)).normalize();
    }
    if(y>ceiling) return null;
    return {point:new Vector3(x,y,z),normal,surface:surface(road,x,z,snowLine,state.plough,cellStorm(x,z,state.time))};
  };
}

export function barriers(shapes:Circle[]) {
  const bins=new Map<number,Circle[]>(), key=(i:number,j:number)=>i*65536+j;
  for(const shape of shapes) {
    const {x,z,r}=shape, reach=r+2.45;
    for(let i=Math.floor((x-reach)/16);i<=Math.floor((x+reach)/16);i++)
      for(let j=Math.floor((z-reach)/16);j<=Math.floor((z+reach)/16);j++) {
        const k=key(i,j);
        if(!bins.has(k)) bins.set(k,[]);
        bins.get(k)!.push(shape);
      }
  }
  return (p:Point)=>bins.get(key(Math.floor(p.x/16),Math.floor(p.z/16)))??[];
}

export function collide(body:{position:Vector3;velocity:Vector3;yaw:number;yawRate?:number},obstacles:Circle[],onHit?:(obstacle:Circle,impact:number)=>void) {
  const {position:p,velocity:v,yaw}=body;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  let hardest=0;
  for(const o of obstacles) {
    const t=clamp((o.x-p.x)*fx+(o.z-p.z)*fz,-1.08,1.08);
    let dx=p.x+fx*t-o.x,dz=p.z+fz*t-o.z;
    const d=Math.hypot(dx,dz),penetration=o.r+.88-d;
    if(penetration<=0) continue;
    if(d<.001) {dx=fz; dz=-fx;} else {dx/=d; dz/=d;}
    p.x+=dx*penetration; p.z+=dz*penetration;
    // Resolve against the velocity of the cutting edge, including the
    // corner's swing. A stationary hatch can be hit by the moving blade.
    // A glancing blow at the front corner unloads the opposite wheel.
    // Resolve some relative motion as rotation about the sprung centre.
    const arm=t*(fz*dx-fx*dz);
    const rotating=o.vehicle==="returnPlough" && body.yawRate!==undefined;
    const inertia=1.54;
    const angular=rotating?(body.yawRate??0)*arm:0;
    const closing=((o.vx??0)-v.x)*dx+((o.vz??0)-v.z)*dz-angular;
    const impulse=Math.max(0,closing)/(rotating?1+arm*arm/inertia:1);
    if(rotating) body.yawRate=clamp((body.yawRate??0)+impulse*arm/inertia,-1.83,1.83);
    onHit?.(o,impulse);
    hardest=Math.max(hardest,impulse);
    v.x+=dx*impulse*1.16; v.z+=dz*impulse*1.16;
    if(impulse>.2) v.multiplyScalar(.94);
  }
  return hardest;
}

export const slideBank:Circle[]= [-5,0,5].map((offset,i)=>{
  const p=roadAt("pass",slideS+i*2-2,offset);
  return {x:p.x,z:p.z,r:4.45};
});
