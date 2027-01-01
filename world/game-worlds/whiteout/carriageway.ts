import * as T from "three";
import { angle, roadAt, roadIds, roads, type RoadId } from "./district";
import { returningPlough } from "./spillway/traffic";
import { delineators } from "./stakes";
import { windrows } from "./verge";
import { bank, icePatches, type Circle } from "./surface";
import type { Shift } from "./shift";

/** UV.x is offset from the crown, UV.y is actual distance along the road.
 * The reflected sources are the same surveyed fixtures as the spillway team uses.
 * Stretch their glints along the view ray by the slope of the reflection cone. */
function paving(tile:T.Texture,snowLine:number) {
  tile.wrapS=tile.wrapT=T.MirroredRepeatWrapping;
  tile.colorSpace=T.SRGBColorSpace;
  tile.anisotropy=8;
  const lamps=Array.from({length:14},(_,i)=>{
    const p=roadAt("valley",48+i*12,3.8);
    return new T.Vector3(p.x,p.y+5.3,p.z);
  });
  const patch=new T.Vector3();
  const fields={
    iceTile:{value:tile},lamps:{value:lamps},line:{value:snowLine},cleared:{value:39},
    haul:{value:new T.Vector4()},haulDir:{value:new T.Vector2()},
    storm:{value:0},carAt:{value:new T.Vector3()},facing:{value:new T.Vector2()},braking:{value:0},
    spillway:{value:roads.valley.length},
    patches:{value:Array.from({length:4},()=>new T.Vector4())},
  };
  const mat=new T.MeshStandardMaterial({roughness:.59,metalness:.025,envMapIntensity:.24});
  mat.userData.worldReflection="ice";
  mat.name="Salt film • black ice • headlight spill";
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,fields);
    const shared=`varying vec3 asphaltAt; varying vec4 lane;`;
    s.vertexShader=shared+`attribute vec2 section;\n`+s.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      asphaltAt=position;
      lane=vec4(uv,section);`);
    s.fragmentShader=shared+`
      uniform sampler2D iceTile;
      uniform vec3 lamps[14],carAt;
      uniform vec4 patches[4];
      uniform vec2 facing,haulDir;uniform vec4 haul;
      uniform float line,cleared,storm,braking,spillway;
      float sqrV(float x){return x*x;}
      float band(float a,float b,float t){return smoothstep(a-.5,a+.5,t)*(1.-smoothstep(b-.5,b+.5,t));}
    `+s.fragmentShader.replace("#include <map_fragment>",`
      float lateral=abs(lane.x),m=lane.y,h=lane.z*.5;
      float mainRoad=1.-step(.5,lane.w);
      float apron=step(4.5,lane.w)*(1.-smoothstep(0.,28.,m));
      float roadV=m-m*2.*step(4.5,lane.w);
      float edgeNoise=texture2D(iceTile,vec2(lane.x*.34,m*.15)).b;
      float shore=m+.86*sin(lane.x*1.7)+sin(lane.x*4.2)*.43+clamp(edgeNoise*7.,0.,2.);
      float gallery=mainRoad*smoothstep(36.,51.,shore)*(1.-smoothstep(201.,215.,shore));
      float ridge=1.-step(.1,abs(lane.w-3.));
      // Break the lip of the freeze around the exact traction change.
      // Patches are surveyed at the same stations as surface().
      float freeze=m+.23*lane.x+1.14*sin(lane.x*1.631+.53)+.41*sin(lane.x*4.322)+.18*sin(lane.x*9.3);
      float sheet=freeze+clamp(edgeNoise*1.92-.17,-.31,.34);
      float coverage=mainRoad*(${icePatches.map(([a,b])=>"band("+a+".,"+b+".,sheet)").join("+")});
      float across=mix(lane.x,-lane.x,step(4.5,lane.w));
      vec2 tex=vec2(across*.188+sin(roadV*.13)*.032,roadV*.163);
      float frost=texture2D(iceTile,tex*vec2(1.8,1.32)).b;
      vec3 mineral=texture2D(iceTile,tex).rgb;
      float rough=texture2D(iceTile,tex*vec2(1.87,2.6)+.46).r;
      float mud=texture2D(iceTile,tex*vec2(.33,.19)).r;
      float streak=texture2D(iceTile,tex*vec2(3.9,.53)).r;
      float cut=m+lane.w*spillway+.59*sin(lane.x*2.54)+.53*streak;
      float ploughed=apron+(1.-step(1.5,lane.w))*(1.-smoothstep(cleared-1.34,cleared+.89,cut));
      float snow=clamp(.28+(asphaltAt.y-line)*.033+storm*.42+ridge*.28-ploughed*.22,.04,.98);
      snow=mix(snow,.038,gallery);
      float rail=lateral-h;
      float furrow=abs(abs(lateral-h*.44+.055*sin(m*.22)+.02*sin(m*.98))-.72);
      float compressed=1.-smoothstep(.09,.47,furrow+streak*.22);
      float shoulders=smoothstep(-1.12,-.19,rail+mud*1.63+rough*.47);
      vec2 erosion=texture2D(iceTile,vec2(across*.47+roadV*.06,roadV*.89)).rb;
      float thaw=texture2D(iceTile,vec2(across*.53+sin(roadV*.53)*.157,roadV*.214)).g;
      float lead=clamp(.33+1.32*streak+2.52*thaw+.6*mud,.35,1.);
      float blackIce=coverage*lead*(.67+.33*smoothstep(.018,.143,mineral.g+erosion.y));
      float frostLip=4.*coverage*(1.-coverage)*smoothstep(.053,.363,thaw+rough+erosion.x);
      float rutLine=across+sin(m*.2)*.086+sin(m*.93)*.024+erosion.x*.075;
      float packing=abs(sin(rutLine*5.2+mud*1.17))*.64;
      float ridges=smoothstep(.34,.92,packing+streak+rough*.47)*.27;
      float drift=clamp((snow+.03+max(0.,mineral.r-.085)*1.45+ridges)*(1.-compressed*.87)+shoulders,0.,1.);
      vec3 bitumen=mineral*vec3(.41,.55,.71)+vec3(.008,.012,.024);
      bitumen*=1.-.29*compressed;
      float stripe=(1.-smoothstep(.035,.079,lateral))*step(5.,mod(roadV+.45,8.))*step(.052,mud);
      stripe+=1.-smoothstep(.062,.089,abs(rail+.58));
      bitumen=mix(bitumen,vec3(.52,.5,.38),stripe*(1.-ridge)*smoothstep(.03,.2,mineral.r));
      vec3 slush=vec3(.55,.68,.83)*min(1.24,.64+mineral.r+streak*.45+rough*.72);
      diffuseColor.rgb=mix(bitumen*(1.-blackIce*.73),slush,drift*drift*(1.-blackIce*.8));
      diffuseColor.rgb*=1.-gallery*.32;
      float ripples=texture2D(iceTile,tex*vec2(6.16,1.93)+mud*.38).g;
      float melt=smoothstep(.012,.168,mineral.b+streak*.3+ripples*.7);
      // Worn, shallow channels retain a longitudinal flow. Fractures
      // branch across the slab towards the edge of the saturated patch.
      float stria=texture2D(iceTile,vec2(rutLine*2.78,roadV*.27)).g;
      float fault=abs(sin(rutLine*2.622+roadV*.317+sin(m*.81)*.71+erosion.x*1.12+ripples*.66));
      float seam=(1.-smoothstep(.006,.036+fwidth(fault),fault))*(1.-smoothstep(.03,.142,fwidth(fault)));
      float grit=smoothstep(.04,.27,stria+.69*erosion.x+rough*.58);
      float glaze=clamp(.598-drift*1.03+blackIce*.573-rough*.22+compressed*.301+melt*.07-grit*.08,.03,.988);
      diffuseColor.rgb*=1.-seam*.51;
      diffuseColor.rgb+=vec3(.17,.23,.31)*frostLip*(.26+grit*.71)*(.23+rough+erosion.y);
      diffuseColor.rgb+=vec3(.071,.112,.167)*blackIce*seam;
      float saltGrain=smoothstep(.14,.31,stria+ripples*.19);
      diffuseColor.rgb+=vec3(.13,.149,.166)*saltGrain*drift*(1.-blackIce);
      vec3 eye=normalize(cameraPosition-asphaltAt);
      float gleam=pow(1.-abs(eye.y),3.)*glaze;
    `).replace("#include <roughnessmap_fragment>",`
      float roughnessFactor=clamp(.94-glaze*.75+mineral.r*.21+ripples*.15
        +grit*.231*(1.-blackIce*.67)+.073*gallery-.17*blackIce,.186,.99);
    `).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec2 micro=vec2(dFdx(rough+frost*.47+ripples*.35),dFdy(rough+streak*.31+ripples*.51));
      normal=normalize(normal+vec3(micro*(.52+drift),0.));
    `).replace("#include <opaque_fragment>",`
      vec2 carDelta=asphaltAt.xz-carAt.xz;
      float fwd=dot(carDelta,facing);
      float transverse=dot(carDelta,vec2(-facing.y,facing.x));
      float grain=clamp(.19+rough*1.3+streak*.95+mineral.r*1.94,.18,2.65);
      outgoingLight*=.348+.414*grain+.177*drift;
      float beams=band(1.35,26.,fwd)*exp(-sqrV((abs(transverse)-.54)/(.96+.173*max(fwd,0.))))*exp(-.104*abs(fwd));
      outgoingLight+=vec3(1.,.71,.39)*beams*(.11+drift*.31+rough*.43)*grain;
      // A little diffuse red spill directly below each lens. The two much
      // brighter specular images belong to the viewing ray, including in an orbit.
      float tail=band(-3.48,-1.67,fwd)*exp(-sqrV((abs(transverse)-.58)/(.139+.037*abs(fwd))))*exp(-sqrV((fwd+2.13)*1.24));
      outgoingLight+=vec3(1.,.045,.008)*tail*(.095+braking*.223)*(.24+glaze+streak)*grain;
      vec2 toEye=cameraPosition.xz-carAt.xz;
      float headOn=dot(toEye,facing);
      if(abs(headOn)>1.86 && abs(fwd)>1.67 && abs(fwd)<9. && headOn*fwd>0.){
        float front=step(0.,headOn);
        float k=.67/max(.94,.67+cameraPosition.y-asphaltAt.y);
        float lightHit=mix(mix(-1.96,1.93,front),headOn,k);
        float shift=dot(toEye,vec2(-facing.y,facing.x))*k;
        float pair=abs(transverse-shift)-.565*(1.-k);
        float width=.074+.105*frost+.067*grit;
        float source=exp(-sqrV((pair+(rough-streak)*.25+(erosion.x-.068)*.13)/width)-sqrV((fwd-lightHit)*1.31));
        vec3 rear=vec3(1.,.027,.009)*(.23+braking*1.17);
        vec3 glass=mix(rear,vec3(1.,.61,.36),front);
        outgoingLight+=glass*source*glaze*grain*(2.42+rough*5.6)*(.44+grit+.34*melt);
      }
      outgoingLight+=gleam*vec3(.11,.17,.26)*(1.-gallery*.83)*(.46+streak+mud);
      outgoingLight+=vec3(.021,.048,.079)*blackIce*(.26+.29*compressed+.27*grain+gleam);
      if(mainRoad+apron>.1 && m<234.){
        vec3 reflection=reflect(-eye,vec3(0.,1.,0.));
        vec3 amber=vec3(1.,.36,.074);
        float sum=0.;
        for(int i=0;i<14;i++){
          vec3 toLamp=lamps[i]-asphaltAt;
          float len2=dot(toLamp,toLamp);
          vec3 ray=lamps[i]-cameraPosition;
          float along=max(.5,length(ray.xz));
          float f=clamp((cameraPosition.y-asphaltAt.y)/max(.5,cameraPosition.y-asphaltAt.y+5.3),.01,.93);
          vec2 toGlint=cameraPosition.xz+ray.xz*f-asphaltAt.xz;
          vec2 tangent=ray.xz/along;
          float dx=dot(toGlint,vec2(-tangent.y,tangent.x))+(frost-rough)*.39+(ripples-.082)*.53;
          float dz=dot(toGlint,tangent);
          float spread=.043+min(.225,along*.00124)+streak*.267;
          float core=exp(-sqrV(dx/spread)-sqrV((dz+(erosion.x-.08)*.97)/(.45+along*.069)));
          float aligned=dot(normalize(toLamp),reflection);
          float bloom=max(0.,1.-aligned);
          float blur=(.00102+rough*.007+streak*.004)*(1.-blackIce*.68);
          float lobe=blur/(blur+35.*bloom*bloom+1.1*bloom);
          sum+=.79/(len2+8.)+lobe*glaze*(.74+streak*3.7+rough*1.4)/(1.+len2*.036);
          sum+=core*grain*glaze*(3.23+compressed*5.91)*(.12+melt+ripples*2.6)
             *(.19+1.42*grit)/(1.+.019*along);
        }
        outgoingLight+=amber*sum*(.17+.54*glaze+rough*2.6+drift*.3)*grain;
        float arch=abs(mod(m-42.+6.,12.)-6.);
        float bounce=exp(-sqrV((arch-5.)*.62)-sqrV((lane.x-2.95)*.46));
        outgoingLight+=gallery*bounce*amber*(.14+streak*.7);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(.54,.69,.86),blackIce);
        // High windows catch in the same staggered track as the lamp at
        // the entrance, before the steeper, colourless ice reflection.
        float entry=exp(-sqrV((m-39.3)*.144))*mainRoad;
        float rune=exp(-sqrV((across-2.59+erosion.x*.42)*3.9));
        outgoingLight+=amber*entry*glaze*(.066+.613*rune)*(.2+rough+grit);
      }
      // The angled cutting edge, twin raised work lamps and cab rotor
      // travel in the truck frame. The highlights advance in the eye frame.
      vec2 rig=asphaltAt.xz-haul.xz;
      if(haul.w>0. && dot(rig,rig)<980.) {
        vec2 acrossRig=vec2(-haulDir.y,haulDir.x);
        float fore=dot(rig,haulDir),crossing=dot(rig,acrossRig);
        float hood=exp(-sqrV(sqrV(fore*.31))-sqrV(crossing*.62));
        float blade=exp(-sqrV((fore-4.15+crossing*.23)*2.28)-sqrV(sqrV(crossing*.45)));
        float tread=exp(-sqrV((abs(crossing)-1.)*3.6))*(1.-smoothstep(2.13,2.66,abs(fore)));
        float wash=exp(-sqrV((abs(crossing)-.92)*.49))*band(4.,22.,fore)*exp(-.147*abs(fore-4.));
        vec3 lit=vec3(1.,.65,.31)*wash*(.13+.15*grain)+vec3(1.,.21,.022)*haul.w*.16*exp(-dot(rig,rig)*.075);
        float height=max(.25,cameraPosition.y-asphaltAt.y);
        vec2 offset=cameraPosition.xz-haul.xz;
        float k=1.72/(height+1.72);
        float glint=abs(crossing-dot(offset,acrossRig)*k)-.96*(1.-k);
        float shine=fore-mix(2.82,dot(offset,haulDir),k);
        float streaks=exp(-sqrV((glint+(ripples-rough)*.65)/(.09+frost*.73))-sqrV(shine/(1.3+.065*length(offset))));
        lit+=vec3(1.,.67,.32)*streaks*(1.4+3.8*glaze)*grain*melt;
        outgoingLight=(outgoingLight+lit)*(1.-.73*hood)*(1.-.82*blade)*(1.-.66*tread);
      }
      // Contact shadows from the sump, bumpers, four tyres and truck on all quality tiers.
      float bodyShadow=exp(-sqrV(sqrV(fwd*.5))-sqrV(transverse*.85));
      float wheelAO=0.;
      if(dot(carDelta,carDelta)<12.){
        for(int i=0;i<4;i++){
          vec2 off=asphaltAt.xz-patches[i].xz;
          float longitudinal=dot(off,facing);
          float lateral=dot(off,vec2(-facing.y,facing.x));
          float contact=exp(-sqrV(longitudinal*4.8)-sqrV(lateral*6.7));
          wheelAO=max(wheelAO,contact*patches[i].w);
        }
      }
      outgoingLight*=(1.-bodyShadow*.7)*(1.-wheelAO*.74);
      float shovelS=lane.w<.5?m:spillway+m;
      float truckAO=exp(-sqrV(sqrV((shovelS-cleared)*.31))-sqrV((lane.x-1.7)*.58));
      outgoingLight*=1.-.78*truckAO*(1.-step(1.5,lane.w));
      #include <opaque_fragment>
    `);
  };
  return {mat, update(shift:Shift,braking:boolean,time:number,focus:T.Vector3,yaw:number,
      previous:readonly {p:T.Vector3;load:number}[],alpha:number){
    fields.cleared.value=shift.state.plough;
    fields.carAt.value.copy(focus);
    const rig=returningPlough(time,shift.state.plough,shift.state.passBy==="legacy");
    if(rig) {
      fields.haul.value.set(rig.x,rig.y,rig.z,.12+.88*Math.pow(.5+.5*Math.cos(9*time),4));
      fields.haulDir.value.set(Math.sin(rig.yaw),-Math.cos(rig.yaw));
    } else fields.haul.value.w=0;
    shift.car.wheels.forEach((wheel,i)=>{
      const p=patch.lerpVectors(previous[i].p,wheel.point,alpha);
      const load=T.MathUtils.lerp(previous[i].load,wheel.loadRatio,alpha);
      fields.patches.value[i].set(p.x,p.y,p.z,Math.min(1.24,Math.sqrt(Math.max(0,load))));
    });
    fields.facing.value.set(-Math.sin(yaw),-Math.cos(yaw));
    fields.braking.value=braking?1:0;
    fields.storm.value=shift.weather;
  }};
}

function roadMesh(id:RoadId,index:number,mat:T.Material) {
  const {length,width}=roads[id],h=width/2;
  const offsets=[-h-1.43,-h-.61,-h-.25,-h,-h+.25,-h*.55,0,h*.55,h-.25,h,h+.25,h+.61,h+1.43];
  const vertices:number[]=[],uv:number[]=[],section:number[]=[],indices:number[]=[];
  const count=Math.ceil(length/1.24),stride=offsets.length;
  for(let i=0;i<=count;i++) {
    const s=i*length/count,p=roadAt(id,s);
    for(let k=0;k<stride;k++) {
      const t=offsets[k],sign=Math.sign(t),edge=Math.abs(t)-h;
      const shoulder=edge>0?Math.sin(s*1.1+sign)*.072*edge:0;
      const bump=bank(s,edge,sign);
      const boundary=Math.min(s,length-s);
      const rise=(edge>1?-.16:bump)*Math.min(1,boundary/24);
      const yaw=(id==="valley"?0:id==="depot"?Math.PI:p.yaw);
      const q=yaw+angle(p.yaw-yaw)*Math.min(1,s*2);
      const x=p.x+(t+shoulder)*Math.cos(q),z=p.z+(t+shoulder)*Math.sin(q);
      vertices.push(x,p.y+rise+.001*index*Math.min(1,s*.16),z);
      uv.push(t,s); section.push(width,index);
      const a=i*stride+k;
      if(i<count&&k<stride-1) indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setAttribute("section",new T.Float32BufferAttribute(section,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mat); mesh.name="Serein • "+id;mesh.receiveShadow=true;
  return mesh;
}

const sections:[RoadId,number,number,number][]=[
  ["valley",2,216,-1],["valley",236,306,-1],["lake",223,360,-1],["lake",546,630,-1],
  ["ridge",312,452,-1],["ridge",717,766,-1],["ridge",1120,1268,1],["pass",364,421,1],
];

function ironwork(scene:T.Scene,grit:T.Texture) {
  const colliders:Circle[]=[];
  const positions:number[]=[],colors:number[]=[],indices:number[]=[],uv:number[]=[];
  const steel=new T.Color(0x696b69), rust=new T.Color(0x87452c),ice=new T.Color(0xc4d5ec);
  const peg=new T.Object3D();
  const rows:{matrix:T.Matrix4;color:T.Color}[]=[];
  function post(x:number,y:number,z:number,yaw:number,w:number,h:number,d:number,tone:number,lean=0) {
    peg.position.set(x,y,z); peg.rotation.set(0,-yaw,lean,"YXZ");
    peg.scale.set(w,h,d); peg.updateMatrix();
    rows.push({matrix:peg.matrix.clone(),color:new T.Color(tone)});
  }
  // A bent double wave, rolled hem, snow ridge, anchor bolts and battered uprights.
  const profile=[[0,.43],[.065,.46],[.102,.51],[.05,.57],[.102,.65],[.065,.69],[0,.72],[-.015,.728],[.11,.774],[.13,.727]];
  for(const [id,start,end,side] of sections) {
    const h=roads[id].width*.5+.31;
    for(let i=0;i<=end-start;i++) {
      const s=start+i,p=roadAt(id,s,side*h);
      if(i%3===0) {
        post(p.x,p.y+.31,p.z,p.yaw,.127,.84,.115,0x4e4c48);
        const bolt=roadAt(id,s,side*(h-.112));
        post(bolt.x,p.y+.58,bolt.z,p.yaw,.054,.06,.065,0x353434);
        if(i%9===0) post(bolt.x,p.y+.68,bolt.z,p.yaw,.058,.14,.11,0xff5e16);
      }
      colliders.push({x:p.x,z:p.z,r:.35});
      for(let j=0;j<profile.length;j++) {
        const [offset,y]=profile[j];
        const v=roadAt(id,s,side*(h-offset));
        const n=positions.length/3,k=n-profile.length;
        const tint=j>6?ice.clone():steel.clone().lerp(rust,.46+.44*Math.sin(j*1.8+s*.36));
        tint.multiplyScalar(.76+Math.sin(s*.87)*.14+(j===3?-.24:0));
        positions.push(v.x,p.y+y+(j===8?Math.sin(s*1.3)*.037:0),v.z);
        colors.push(tint.r,tint.g,tint.b);
        uv.push(s*.63,(y+offset)*2.21);
        if(j&&i) indices.push(n-1,k-1,n,n,k-1,k);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const iron=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.42,metalness:.41,bumpMap:grit,bumpScale:.031});
  iron.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec3 rind=texture2D(bumpMap,vBumpMapUv).rgb;
      float deposit=texture2D(bumpMap,vBumpMapUv*2.37).r;
      diffuseColor.rgb=diffuseColor.rgb*(.71+rind*3.)+vec3(.35,.31,.29)*smoothstep(.14,.45,deposit);`);
  };
  const mesh=new T.Mesh(geo,iron);
  mesh.receiveShadow=mesh.castShadow=true;scene.add(mesh);
  const posts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.72}),rows.length);
  rows.forEach(({matrix,color},i)=>{posts.setMatrixAt(i,matrix);posts.setColorAt(i,color);});
  posts.castShadow=posts.receiveShadow=true; scene.add(posts);
  return colliders;
}

export function addHighways(scene:T.Scene,tile:T.Texture,snowLine:number) {
  const {mat,update}=paving(tile,snowLine);
  roadIds.forEach((id,i)=>scene.add(roadMesh(id,i,mat)));
  windrows(scene,tile);
  return {update,step:delineators(scene,tile,sections),colliders:ironwork(scene,tile)};
}
