import * as THREE from "three";
import type { FourWheelCar } from "../../src/lib/game-studio/worlds/motion/vehicle";
import { angle, gap, type Point } from "./district";
import { drivingHeight } from "./surface";

type Impression = Point & {yaw:number;roll:number;split:boolean};
const capacity=1560, stride=8;
// Keep the dual trail across the district. Each cross section uses eight bytes,
// leaving space for wheel spring rates, four exact contact anchors and the mission.
export class Trail {
  samples:Impression[]=[];
  cut=true;
  serial=0;
  record(car:FourWheelCar) {
    const a=car.wheels[2], b=car.wheels[3];
    if(!a.contact||!b.contact) { this.cut=true; return; }
    const prev=this.samples[this.samples.length-1];
    const x=(a.point.x+b.point.x)*.5,z=(a.point.z+b.point.z)*.5;
    const d=prev?gap(prev,{x,z}):Infinity;
    if(!this.cut&&prev&&d<2.9 && (d<.6 || Math.abs(angle(car.yaw-prev.yaw))<.14)) return;
    this.samples.push({x,y:(a.point.y+b.point.y)*.5,z,yaw:car.yaw,roll:(b.point.y-a.point.y)*.5,split:this.cut||d>4});
    this.cut=false;
    if(this.samples.length>capacity) this.samples.shift();
    this.serial++;
  }
  pack() {
    const buf=new Uint8Array(this.samples.length*stride),data=new DataView(buf.buffer);
    this.samples.forEach((p,i)=>{
      const n=i*stride;
      data.setInt16(n,Math.round(p.x*28));
      data.setInt16(n+2,Math.round((p.z+650)*24));
      data.setInt16(n+4,Math.round(p.y*40));
      data.setInt8(n+6,Math.round(angle(p.yaw)*40));
      data.setUint8(n+7,Math.max(0,Math.min(127,Math.round(p.roll*90)+64))+(p.split?128:0));
    });
    return btoa(String.fromCharCode(...buf));
  }
  read(value:unknown,cut:unknown) {
    if(typeof value!=="string"||value.length>capacity*stride*4/3) return;
    let raw:string;
    try { raw=atob(value); } catch { return; }
    if(raw.length%stride!==0) return;
    const data=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);
    for(let i=0;i<raw.length;i+=stride) {
      const blend=data.getUint8(i+7);
      this.samples.push({x:data.getInt16(i)/28,z:data.getInt16(i+2)/24-650,y:data.getInt16(i+4)/40,
        yaw:Math.max(-Math.PI,Math.min(Math.PI,data.getInt8(i+6)/40)),roll:((blend&127)-64)/90,split:blend>=128});
    }
    this.cut=cut!==false; this.serial++;
  }
}

export function addTraces(scene:THREE.Scene,trail:Trail,grain:THREE.Texture,snowLine:number) {
  const count=(capacity+52)*12;
  const data=new Float32Array(count*3);
  const uv=new Float32Array(count*2);
  const density=new Float32Array(count*2);
  const geo=new THREE.BufferGeometry();
  const points=new THREE.BufferAttribute(data,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position",points);
  const mapping=new THREE.BufferAttribute(uv,2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("uv",mapping);
  const pressure=new THREE.BufferAttribute(density,2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("pressure",pressure);
  const mat=new THREE.ShaderMaterial({
    uniforms:{grain:{value:grain},snowLine:{value:snowLine}},transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:THREE.DoubleSide,
    vertexShader:`attribute vec2 pressure;varying vec2 intensity;varying vec2 v; varying vec3 pt; void main(){
      intensity=pressure;v=uv;pt=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 intensity;varying vec2 v; varying vec3 pt;uniform sampler2D grain; uniform float snowLine;
    void main(){
      vec2 uv=pt.xz*vec2(.42,.29);
      float mineral=texture2D(grain,uv).b;
      float salt=texture2D(grain,uv*2.76).r;
      // Water drains across tread, while the cold, high roads retain a
      // displaced lip of powder. Break up both edges with the same salt
      // grain as the paving so the lamp specular still comes through.
      float melt=texture2D(grain,uv*.54+vec2(.78,.23)).g;
      float chunks=texture2D(grain,uv*5.31).b;
      float edge=abs(v.x-.5+.26*clamp(chunks-salt,-.23,.23));
      float tread=abs(fract(v.y*8.+edge*1.87)-.5);
      float print=smoothstep(.071,.16,tread)+.48*step(.403,v.x)*step(v.x,.597);
      float d=distance(cameraPosition,pt);
      float powder=max(intensity.y,smoothstep(-6.,12.,pt.y-snowLine));
      float treadLoad=.47+intensity.x*.86;
      edge/=max(.68,.72+intensity.x*.46);
      float core=1.-smoothstep(.161,.358,edge);
      float curl=(1.-smoothstep(.31,.462,edge))*(1.-core);
      float grit=smoothstep(.014,.28,mineral+salt*.27+melt*.38);
      float body=core*(.081+.18*print)*(.36+grit+powder*.49)*treadLoad;
      float shine=smoothstep(.16,.33,edge)*(1.-smoothstep(.33,.47,edge));
      float rime=shine*smoothstep(.02,.42,mineral+chunks*.47+salt*.72);
      float rim=(curl*(.074+.226*powder)*smoothstep(.065,.4,mineral+chunks+salt)
        +.21*rime)*treadLoad*(.41+powder*.71);
      float age=1.-smoothstep(17.,86.,d);
      vec3 rubber=vec3(.006,.012,.021)*(.48+salt*1.8);
      vec3 lip=mix(vec3(.055,.082,.108),vec3(.255,.34,.43),powder)*(1.+chunks*.68);
      gl_FragColor=vec4(mix(rubber,lip,rim/max(body+rim,.001)),min(.62,body+rim)*age);
      #include <colorspace_fragment>
    }`,
  });
  const mesh=new THREE.Mesh(geo,mat); mesh.name="Val Serein • twin trail"; mesh.frustumCulled=false;
  scene.add(mesh);
  let serial=-1,n=0,last=0;
  function strip(a:Point,b:Point,wx:number,wz:number,phase:number,load:number,powder=0) {
    const left=a.y+.016,right=b.y+.016;
    const len=gap(a,b);
    const end=phase+len;
    uv.set([0,phase,1,phase,0,end, 1,phase,1,end,0,end],n/3*2);
    for(let t=0;t<12;t+=2) {density[n/3*2+t]=load;density[n/3*2+t+1]=powder;}
    data.set([a.x-wx,left,a.z-wz,a.x+wx,left,a.z+wz,b.x-wx,right,b.z-wz,
      a.x+wx,left,a.z+wz,b.x+wx,right,b.z+wz,b.x-wx,right,b.z-wz],n);
    n+=18;
  }
  function wheel(a:Impression,sign:number) {
    return {x:a.x+Math.cos(a.yaw)*.72*sign,y:a.y+a.roll*sign,z:a.z-Math.sin(a.yaw)*.72*sign};
  }
  let lastStamp:unknown;
  return (car:FourWheelCar)=>{
    const change=trail.serial!==serial;
    if(!change && lastStamp===car.tracks[car.tracks.length-1]) return;
    lastStamp=car.tracks[car.tracks.length-1];
    if(change) {
      n=0; serial=trail.serial;
      let distance=0;
      for(let i=1;i<trail.samples.length;i++) {
        const a=trail.samples[i-1],b=trail.samples[i];
        if(b.split || gap(a,b)>4.2) {distance=0;continue;}
        for(const sign of [-1,1]) {
          strip(wheel(a,sign),wheel(b,sign),Math.cos(a.yaw)*.19,-Math.sin(a.yaw)*.19,distance,.53);
        }
        distance+=gap(a,b);
      }
      last=n;
    } else n=last;
    for(const {wheel,from,to,phase,imprint,surface} of car.tracks) {
      // The forward pair leave independent prints while the car yaws.
      const powder=surface==="snow"||surface==="deep"||surface==="powder"?1:surface==="slush"?.57:0;
      const yaw=Math.atan2(to[0]-from[0],to[2]-from[2]);
      strip({x:from[0],y:drivingHeight(from[0],from[2]),z:from[2]},
        {x:to[0],y:drivingHeight(to[0],to[2]),z:to[2]},.19*Math.cos(yaw),-.19*Math.sin(yaw),phase,imprint*(wheel<2?.72:1),powder);
    }
    points.clearUpdateRanges();
    if(n>(change?0:last)) points.addUpdateRange(change?0:last,change?n:n-last);
    mapping.clearUpdateRanges();
    if(n>(change?0:last)) mapping.addUpdateRange((change?0:last)*2/3,(change?n:n-last)*2/3);
    pressure.clearUpdateRanges();
    if(n>(change?0:last)) pressure.addUpdateRange((change?0:last)*2/3,(change?n:n-last)*2/3);
    pressure.needsUpdate=true;
    mapping.needsUpdate=true;
    points.needsUpdate=true;
    geo.setDrawRange(0,n/3);
  };
}
