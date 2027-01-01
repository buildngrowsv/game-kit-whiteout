import * as T from "three";
import type { Shift } from "./shift";

const slots=1944;

/** Each burst starts at a measured patch. Keep the trajectory in the road
 * frame so braking, steering lock or a camera change cannot pull mist around
 * with the hatch. The ballistic core is caught by the road again. */
export function wheelWake(scene:T.Scene,random:()=>number) {
  const geometry=new T.BufferGeometry();
  const point=new T.BufferAttribute(new Float32Array(slots*3),3).setUsage(T.DynamicDrawUsage);
  const flight=new T.BufferAttribute(new Float32Array(slots*4),4).setUsage(T.DynamicDrawUsage);
  const drop=new T.BufferAttribute(new Float32Array(slots*4),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",point);
  geometry.setAttribute("flight",flight);
  geometry.setAttribute("drop",drop);
  const uniforms={clock:{value:0},size:{value:1},shelter:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock,size,shelter;
      attribute vec4 flight,drop;
      varying vec4 paint;
      varying vec2 shape;
      void main(){
        float dt=clock-flight.w;
        float t=dt/max(drop.x,.001);
        if(t<0. || t>1. || drop.x<=0.) {
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
        }
        float veil=step(.1,drop.y);
        float yaw=drop.w*6.283;
        float lift=(flight.y-4.905*dt)*dt;
        vec3 p=position;
        p.xz+=flight.xz*(dt/(1.+dt*1.33));
        p.xz+=vec2(.47+.4*cos(yaw),sin(yaw)*.42)*dt*dt;
        p.y+=mix(lift,max(lift*.42,.036+dt*.115),veil);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float span=drop.y*(.72+veil*t*2.32);
        gl_PointSize=clamp(span*size/(-eye.z),1.,116.);
        float fade=1.-smoothstep(.04,1.,t);
        vec3 tone=mix(vec3(.33,.414,.54),vec3(.686,.532,.427),shelter);
        float alpha=drop.z*fade*(.58+drop.w*.42)*mix(1.,smoothstep(.025,.102,dt),veil);
        paint=vec4(tone*(1.64-.63*veil),alpha);
        shape=vec2(veil,yaw);
      }
    `,
    fragmentShader:`
      varying vec4 paint;
      varying vec2 shape;
      void main() {
        vec2 d=gl_PointCoord-.5;
        vec2 q=d*2.;
        float rim=dot(q,q);
        if(rim>1.) discard;
        float eddy=sin(dot(q,vec2(4.1,6.8))+shape.y)*sin(dot(q,vec2(-7.6,4.1))-shape.y);
        float veil=pow(max(0.,1.-rim),2.3)*(.88+.12*eddy);
        float flake=1.-smoothstep(.23,.86,rim+eddy*.14);
        gl_FragColor=vec4(paint.rgb,paint.a*mix(flake,veil,shape.x));
        #include <colorspace_fragment>
      }
    `,
  });
  const cloud=new T.Points(geometry,material);
  cloud.name="Serein • four independent spray sheets";
  cloud.frustumCulled=false;cloud.renderOrder=3;
  scene.add(cloud);
  const rates=[0,0,0,0];
  let cursor=0,dirty=false,linger=-1;
  cloud.visible=false;
  function sample({car,state}:Shift,dt:number) {
    for(const w of car.wheels) {
      const i=w.index;
      if(!w.contact||w.spray<=0) {rates[i]=0;continue;}
      const wet=w.surface==="wet"||w.surface==="blackIce";
      const {x,y,z}=w.point;
      rates[i]+=dt*w.spray*(i<2?376:678);
      while(rates[i]>=1) {
        rates[i]--;
        const u=random(),fine=u<.582;
        const k=.41+random()*.83,age=random()*dt;
        const lift=fine?Math.sign(w.x)*(.055+.062*random()):0;
        const turn=car.yaw+w.steer;
        point.setXYZ(cursor,x+Math.cos(turn)*lift+(random()-.5)*.17-car.velocity.x*age,
          y+.034+w.normal.y*random()*.052,z-Math.sin(turn)*lift+(random()-.5)*.19-car.velocity.z*age);
        const up=w.eject.y*(.37+random()*.66);
        flight.setXYZW(cursor,w.eject.x*k+random()-.5,up,w.eject.z*k+random()-.5,state.time-age);
        const mass=(wet?.64:1)*(.74+w.spray*.52);
        const life=fine?.36+random()*.36:Math.max(.07,up/4.905);
        const span=fine?.24+random()*.58:.009+random()**3*(wet?.022:.058);
        drop.setXYZW(cursor,life,span,(fine?.15:.47)*mass,random());
        cursor=(cursor+1)%slots;
        dirty=true;linger=state.time+.91;
      }
    }
  }
  function frame(time:number,height:number,shade:number) {
    cloud.visible=time<linger;
    if(!cloud.visible) return;
    uniforms.clock.value=time;uniforms.size.value=height;uniforms.shelter.value=shade;
    if(dirty) {
      point.needsUpdate=flight.needsUpdate=drop.needsUpdate=true;
      dirty=false;
    }
  }
  return {sample,frame};
}
