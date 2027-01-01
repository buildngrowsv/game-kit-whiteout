import * as T from "three";
import type { WorldContext } from "../../src/lib/game-studio/worlds/contract";
import { installAtmosphere, watchWorldQuality } from "../../src/lib/game-studio/worlds/engine/presentation";
import { clamp, inGallery, sites } from "./district";
import { wheelWake } from "./contact";
import { slideTime } from "./surface";
import type { Shift } from "./shift";

function seedFactory(value:number) {
  let seed=value|0;
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)|0; return (seed>>>0)/4294967296;};
}
function ceiling(scene:T.Scene,cloud:T.Texture) {
  cloud.colorSpace=T.SRGBColorSpace;
  const u={sky:{value:cloud},t:{value:0},veil:{value:0},haze:{value:new T.Color(0x647c9b)}};
  const dome=new T.Mesh(new T.SphereGeometry(3900,48,24),new T.ShaderMaterial({
    uniforms:u,side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sky; uniform float t,veil; uniform vec3 haze; varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      float a=atan(d.x,-d.z)+.34;
      float h=asin(clamp(d.y,-1.,1.));
      float x=cos(a+1.58);
      vec2 uv=vec2(.5-.47*x,clamp((h-.155)*1.4+.08,.012,.998));
      uv+=.009*vec2(cos(uv.y*9.+t*.011),sin(t*.013+uv.x*21.));
      vec3 c=texture2D(sky,uv).rgb;
      float warmth=smoothstep(.42,.97,cos(a));
      c=mix(vec3(.038,.079,.165)+c.b*vec3(.23,.38,.63),c*1.19,warmth);
      c=mix(c,vec3(.03,.06,.127),smoothstep(.68,1.37,h));
      c=mix(haze,c,smoothstep(.005,.204,h));
      c=mix(c,haze,veil*.64);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  dome.name="Blue hour • altostratus";
  dome.renderOrder=-500; dome.frustumCulled=false;
  scene.add(dome);
  return (p:T.Vector3,time:number,storm:number)=>{
    dome.position.copy(p);u.t.value=time;u.veil.value=storm;
    if(scene.fog) u.haze.value.copy(scene.fog.color);
  };
}

function snowField(ctx:WorldContext) {
  const random=seedFactory(8+ctx.seed);
  const total=6400;
  const values=new Float32Array(3*total);
  for(let i=0;i<values.length;i++) values[i]=random();
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(values,3));
  const fields={seconds:{value:0},visibility:{value:.25},intonation:{value:0},ratio:{value:1}};
  const mat=new T.ShaderMaterial({
    uniforms:fields,depthWrite:false,transparent:true,
    vertexShader:`
    uniform float seconds,visibility,intonation,ratio;
    varying float opacity; varying float stretch;
    void main(){
      float t=seconds;vec3 offset=position*vec3(39.,18.,39.);
      float f=fract(position.x*113.);
      offset.x+=(.7+visibility*4.)*t+sin(offset.z*.7+t*.84)*1.75;
      offset.y-=t*(1.38+f*1.56);
      offset.z+=sin(position.z*31.+t*.52)*2.9;
      vec3 diff=mod(offset-cameraPosition,vec3(39.,18.,39.))-vec3(19.5,9.,19.5);
      vec4 p=viewMatrix*vec4(cameraPosition+diff,1.);
      opacity=(.33+.46*f)*smoothstep(.55,2.6,-p.z)*(1.-smoothstep(11.,19.,length(diff)))*visibility;
      stretch=intonation*.54+visibility*.32;
      gl_Position=projectionMatrix*p;
      gl_PointSize=clamp((8.+32.*f*f)*ratio/max(.5,-p.z),1.2,10.);
    }`,
    fragmentShader:`
    varying float opacity; varying float stretch;
    void main(){
      vec2 q=gl_PointCoord-.5; q.x=(q.x+q.y*stretch*.57)*(1.+stretch*1.2);
      gl_FragColor=vec4(.93,.97,1.,opacity*(1.-smoothstep(.02,.24,dot(q,q))));
    }`,
  });
  const flakes=new T.Points(geo,mat); flakes.frustumCulled=false;
  flakes.name="Settling spindrift";
  ctx.scene.add(flakes);
  let cap=total;
  const off=watchWorldQuality(ctx,tier=>{cap=tier==="high"?total:tier==="balanced"?3600:1750;});
  return {off,frame(time:number,weather:number,speed:number,cover:number) {
    geo.setDrawRange(0,Math.round(cap*(.22+.78*weather)));
    fields.seconds.value=time; fields.visibility.value=(.72+.26*weather)*(1.-cover*.68);
    fields.intonation.value=clamp(speed/24);
    fields.ratio.value=ctx.renderer.domElement.height/840;
  }};
}

function avalanche(scene:T.Scene) {
  const rand=seedFactory(17);
  const group=new T.Group(),mass=new T.IcosahedronGeometry(1,2);
  const verts=mass.getAttribute("position");
  for(let i=0;i<verts.count;i++){
    const x=verts.getX(i),y=verts.getY(i),z=verts.getZ(i);
    const r=1+.11*Math.sin(x*4+y*7)*Math.cos(y*3.7+z*4.9)+.055*Math.sin(z*13);
    verts.setXYZ(i,x*r,y*r,z*r);
  }
  mass.computeVertexNormals();
  const snow=new T.InstancedMesh(mass,new T.MeshStandardMaterial({roughness:.92}),156);
  const basis=new T.Object3D();
  for(let i=0;i<snow.count;i++){
    const x=rand()*22-10, z=rand()*13-7;
    const r=.32+rand()**1.84*1.89;
    basis.position.set(x,Math.max(-.3,2.48-Math.abs(z)*.43+Math.sin(x*.7)*.41),z);
    basis.rotation.set(rand(),rand(),rand());
    basis.scale.set(r*1.62,r*.9,r); basis.updateMatrix();
    snow.setMatrixAt(i,basis.matrix);
    snow.setColorAt(i,new T.Color(0xc6d7ec).multiplyScalar(.62+rand()*.48));
  }
  snow.receiveShadow=snow.castShadow=true; group.add(snow);
  group.position.set(sites.slide.x,sites.slide.y,sites.slide.z);group.rotation.y=.32;
  scene.add(group);
  return (shift:Shift)=>{
    const t=shift.state.time;
    const amount=clamp((t-slideTime+3.1)/3.1);
    group.visible=amount>0&&(shift.state.slide||t<slideTime);
    group.position.x=sites.slide.x+(1-amount*amount)*24;
    group.position.y=sites.slide.y+7*(1-amount);
  };
}

/** Condensation is shed in the world frame. A reversing car runs back into
 * the plume. At idle a crosswind folds its old, cooler edge up over the sill. */
function exhaust(scene:T.Scene) {
  const rand=seedFactory(678),count=264,period=1/216;
  const origin=new T.BufferAttribute(new Float32Array(3*count),3).setUsage(T.DynamicDrawUsage);
  const jet=new T.BufferAttribute(new Float32Array(4*count),4).setUsage(T.DynamicDrawUsage);
  const scatter=new Float32Array(3*count);
  for(let i=0;i<scatter.length;i++) scatter[i]=rand();
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",origin);geo.setAttribute("jet",jet);
  geo.setAttribute("swirl",new T.BufferAttribute(scatter,3));
  const u={t:{value:0},size:{value:1},cover:{value:0}};
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:u,
    vertexShader:`
    uniform float t,size,cover;
    attribute vec4 jet;
    attribute vec3 swirl;
    varying vec4 cloud;
    varying float spin;
    void main(){
      float dt=t-jet.w,fresh=dt/(.771+.316*swirl.x);
      if(fresh<0.||fresh>1.) {gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      float r=swirl.y*6.2832;
      float spread=dt*(.085+.33*dt);
      spin=r+dt*(2.5+1.9*swirl.z);
      vec3 p=position+jet.xyz*dt/(1.+dt*1.83);
      p.xz+=spread*vec2(.29+.94*sin(spin)+.41*cover,.76*cos(spin));
      p.y+=.036+.29*dt*dt+dt*(swirl.z-.41)*.33+.068*spread*cos(spin*1.743);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp((.093+fresh*(.49+.27*swirl.z))*size/max(.38,-v.z),1.,111.);
      float a=(.042+.042*swirl.x)*(1.-smoothstep(.12,1.,fresh))*smoothstep(.0,.094,dt);
      a*=smoothstep(.42,1.17,-v.z);
      vec3 tone=mix(vec3(.68,.705,.769),vec3(.793,.619,.46),cover);
      cloud=vec4(tone,a);
    }`,
    fragmentShader:`varying vec4 cloud;varying float spin;
    void main(){
      vec2 q=(gl_PointCoord-.5)*2.;
      float g=dot(q,q);
      float folds=sin(dot(q,vec2(3.3,6.8))+spin)*sin(dot(q,vec2(6.1,-5.3))-spin);
      float plume=pow(clamp(1.-g*(1.+.23*folds),0.,1.),2.31);
      gl_FragColor=vec4(cloud.rgb,cloud.a*plume);
      #include <colorspace_fragment>
    }`,
  });
  const stream=new T.Points(geo,mat); stream.frustumCulled=false;
  stream.name="Serein • tailpipe condensation";scene.add(stream);
  const outlet=new T.Vector3(),last=new T.Vector3(),sample=new T.Vector3();
  let cursor=0,now=-1,birth=-1;
  return (p:T.Vector3,yaw:number,t:number,speed:number,height:number,cover:number)=>{
    const c=Math.cos(yaw),s=Math.sin(yaw);
    outlet.set(p.x-.518*c+2.081*s,p.y+.162,p.z+.518*s+2.081*c);
    if(now<0||t<now||t-now>1.25||last.distanceToSquared(outlet)>18) {
      now=birth=t-count*period;last.copy(outlet);
    }
    let written=0;
    while(birth<=t&&written<count) {
      const mix=clamp((birth-now)/Math.max(t-now,.001));
      sample.lerpVectors(last,outlet,mix);
      const pulse=.221*Math.sin(39*birth)+.119*Math.sin(63.7*birth);
      const v=2.887+pulse+rand()*.87-.282*speed;
      origin.setXYZ(cursor,sample.x,sample.y,sample.z);
      jet.setXYZW(cursor,s*v-.272+rand()*.21,.043+rand()*.118,c*v,birth);
      birth+=period;cursor=(cursor+1)%count;written++;
    }
    if(written) {origin.needsUpdate=true;jet.needsUpdate=true;}
    last.copy(outlet);now=t;u.t.value=t;u.size.value=height;u.cover.value=cover;
  };
}

export function setSky(ctx:WorldContext,cloud:T.Texture,focus:T.Vector3) {
  const {scene,camera}=ctx;
  const air=installAtmosphere(ctx,{preset:"whiteout",focus,sky:false,reflectionProbe:true,fillColor:0xc6d8ff,groundColor:0x7985a8,
    fillIntensity:1.24,sunColor:0xffbc84,sunIntensity:1.8,horizonColor:0x647c9b,shadowRadius:27});
  const overcast=new T.AmbientLight(0xa9c8fc,.26);scene.add(overcast);
  const sky=ceiling(scene,cloud),flakes=snowField(ctx),slide=avalanche(scene),steam=exhaust(scene),wake=wheelWake(scene,seedFactory(ctx.seed));
  const beam=new T.SpotLight(0xffdda8,46,32,.62,.97,1.68);
  scene.add(beam,beam.target);
  const position=new T.Vector3();
  return {step:wake.sample,dispose(){
    flakes.off();
    cloud.dispose();
  },frame(shift:Shift,t:number,p:T.Vector3,yaw:number,time:number){
    const storm=shift.weather,road=shift.road;
    const cover=inGallery(road)?clamp(Math.min(road.s-42,210-road.s)/6):0;
    if(air.fog) air.fog.density=.00108+.0041*storm**2;
    if(air.sun) air.sun.intensity=1.8*(1-storm*.68)*(1.-cover*.78);
    if(air.fill) air.fill.intensity=1.24-cover*.67;
    sky(camera.position,t,storm);
    flakes.frame(t,storm,Math.abs(shift.car.speed),cover);
    steam(p,yaw,t,shift.car.speed,ctx.canvas.height,cover);
    wake.frame(time,ctx.canvas.height,cover);
    slide(shift);
    position.set(-Math.sin(yaw),Math.sin(shift.car.pitch),-Math.cos(yaw));
    beam.position.copy(p).addScaledVector(position,1.91); beam.position.y+=.66;
    beam.target.position.copy(p).addScaledVector(position,13.5); beam.target.position.y+=.17;
  }};
}
