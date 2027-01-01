import * as THREE from "three";
import { type Point, seeds } from "./foundry";
import { roads } from "../district";
import { cuttingFrame, wing } from "./blade";
import { ploughStop } from "../surface";

/** Anchored particle streams. Stored seed, age and lateral deflection make the
 * plume a function of simulation time, including the first frame of a save. */
function streams(origins:Point[],count:number,name:string,animation:string,powder=false) {
  const random=seeds(5829);
  const geo=new THREE.BufferGeometry();
  const roots:number[]=[], data:number[]=[];
  for(const p of origins) {
    for(let i=0;i<count;i++){
      roots.push(...p);
      data.push((i+random())/count,random(),random(),random());
    }
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(roots,3));
  geo.setAttribute("seed",new THREE.Float32BufferAttribute(data,4));
  geo.computeBoundingSphere();
  if(geo.boundingSphere) geo.boundingSphere.radius+=18;
  const uniforms={seconds:{value:0},velocity:{value:0},snow:{value:0}};
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 seed;
      varying vec4 vapour;
      varying vec2 twist;
      uniform float seconds,velocity,snow;
      void main(){
        vec3 p=position;
        float a=seed.y*2.-1., b=seed.z*2.-1., phase=seed.w*6.283185;
        float diameter=.5;
        twist=vec2(seed.z,seed.x);
        vapour=vec4(.86,.9,.98,.05);
        ${animation}
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(790.*diameter/max(.5,-eye.z),1.,105.);
        vapour.a*=smoothstep(.3,3.,-eye.z)*(1.-smoothstep(108.,262.,-eye.z));
      }
    `,
    fragmentShader:`
      varying vec4 vapour;
      varying vec2 twist;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float n=max(0.,1.-dot(p,p)*4.);
        ${powder?`
        p+=twist;
        float edge=sin(dot(p,vec2(13.7,-17.8)))+sin(dot(p,vec2(27.5,16.2)))+
          .53*sin(dot(p,vec2(-38.1,44.8)));
        n=clamp(n+edge*.115*n,0.,1.);
        `:""}
        gl_FragColor=vec4(vapour.rgb,n*n*vapour.a);
      }
    `,
  });
  const points=new THREE.Points(geo,material);
  points.name=name;
  return {points,uniforms};
}

export function ploughWake(truck:THREE.Group,returning=false) {
  // Six emitters run in one call. Blade throws a curved sheet, tyres cast
  // droplets behind the contact patch, and diesel vapour curls from the stack.
  const origins:Point[]=[[0.82,3.31,0.2],[-1.01,.052,2.29],[1.01,.052,2.29],[.08,.038,3.04]];
  if(!returning) origins.push([1.61,.134,-3.75],[-1.59,.132,-3.32]);
  const spray=streams(origins,66,returning?"P.06 • tyre spray":"P.17 • blade throw and diesel exhaust",`
    float age=fract(seed.x+seconds*(position.y > 2.0 ? .89 : 1.51));
    if(position.y>2.){
      p+=vec3((.45+a)*age+.27*sin(phase+age*4.)*age,age*(1.61+.73*b),
              velocity*age*.72+age*(1.28+a*.8));
      diameter=.29+age*(1.891+seed.z);
      vapour=vec4(.728,.767,.833,.082*(1.-age));
    }else{
      float side=sign(position.x);
      if(position.z<0.){
        p.x+=side*age*(1.94+1.19*a);
        p.y+=max(.0,age*(1.-age)*(2.9+1.53*b));
        p.z+=age*(velocity*.63+1.98*a);
        diameter=.085+age*(.84+seed.w*1.13);
      }else{
        p.x+=age*(.51*side+1.13*a);
        p.y+=age*(1.-age)*(1.56+1.32*b);
        p.z+=age*(velocity+.74*a);
        diameter=.078+age*(1.17+seed.y);
      }
      vapour.rgb=mix(vec3(.904,.803,.68),vec3(.77,.857,.958),snow);
      vapour.a=(.138+.20*snow)*(1.-age)*smoothstep(.1,5.4,velocity);
    }
  `);
  truck.add(spray.points);
  return (time:number,plough:number,slide:boolean)=>{
    spray.uniforms.seconds.value=time;
    if(returning) {
      spray.uniforms.velocity.value=plough;
      spray.uniforms.snow.value=.69;
      return;
    }
    const stopped=plough>=roads.valley.length+roads.pass.length-10.01||slide&&plough>=ploughStop-0.01;
    spray.uniforms.velocity.value=time<=0||stopped?0:slide?6:6.8;
    spray.uniforms.snow.value=plough>42&&plough<210?0:1;
  };
}

export function woodsmoke(scene:THREE.Scene, chimneys:Point[]) {
  const vapour=streams(chimneys,43,"Fontaine • chimney draught",`
    // The same valley wind crosses all four flues. A stoked stove clears
    // the eaves before shearing, a banked fire eddies low over its roof.
    float draught=fract(position.x*.307+position.z*.121);
    float age=fract(seed.x+seconds*(.098+.078*draught+.015*a));
    float beat=seconds*(.76+draught*.472)-age*7.85+position.x;
    float thermal=sin(beat)+.63*sin(beat*1.87);
    float yaw=sin(1.27*seconds-age*3.83)+.35*sin(phase+age*7.);
    p.x+=age*(a*.84+.89*yaw)+age*age*(7.1-3.42*draught);
    p.y+=age*(2.98+4.82*draught+.67*b+.51*thermal);
    p.z+=age*(1.84+b*2.33)+age*.68*cos(beat+phase*.38);
    diameter=.417+.26*draught+age*(2.55+seed.z*1.94+.74*thermal);
    vapour.rgb=mix(vec3(.343,.364,.414),vec3(.693,.742,.786),age*.78+draught*.22);
    vapour.a=(1.-age)*(.078+.069*seed.y)*(.29+.83*smoothstep(-.68,1.,thermal))*(.61+.53*draught);
  `,true);
  scene.add(vapour.points);
  return (time:number)=>{vapour.uniforms.seconds.value=time;};
}

export function flurries(scene:THREE.Scene,lamps:Point[]) {
  const flakes=streams(lamps,72,"Snow caught in the vault lights",`
    float age=fract(seed.x+seconds*(.27+.102*seed.w));
    p.x+=a*(.62+age*2.)-.532*age;
    p.z+=b*(1.26+age*2.24)+.411*sin(phase+age*4.49);
    p.y-=.273+age*4.863;
    diameter=.009+.044*seed.z;
    vapour=vec4(1.,.817,.556,.65*(1.-age));
  `);
  scene.add(flakes.points);
  return (time:number)=>{flakes.uniforms.seconds.value=time;};
}

/** The initial impulse rolls a breaking sheet up the wet blade. The toe cuts
 * loose narrow chips, whereas most of the volume leaves the far return. */
export function bladeThrow(edge:THREE.Group) {
  const jets:Point[]=[];
  for(let i=0;i<=8;i++)jets.push([wing*(i/4-1),.062,-.094]);
  jets.push([wing-.373,.267,-.193],[wing-.124,.438,-.132],[wing-.074,.578,-.067]);
  const powder=streams(jets,56,"Rind and powder cast",`
    float age=fract(seed.x+seconds*(1.058+.89*seed.z));
    float discharge=smoothstep(.4,2.2,p.x);
    float e=velocity*.145;
    float pulse=.91+.17*sin(6.3*seconds+phase*.3+position.x)+.13*sin(14.2*seconds+age*8.);
    float bank=age*discharge*pulse;
    p.x+=a*.272+e*age*(b*.97+.24)+e*bank*(1.97+1.081*seed.w);
    p.z+=e*age*(a*.91-1.638+age*2.78)+e*bank*(.59+age*2.8);
    p.y*=.42+.96*seed.x;
    p.y+=e*age*(1.-age)*pulse*(.86+1.59*seed.w+discharge*(1.37+3.69*seed.y));
    p.y+=.087*age*sin(age*7.6+phase);
    diameter=e*(.121+.282*seed.z*seed.z+age*(.52+discharge*.69+seed.w*.409))*pulse;
    vec3 ice=mix(vec3(.113,.146,.218),vec3(.714,.44,.227),(.42+.46*discharge)*pulse);
    vapour.rgb=mix(ice,vec3(.43,.504,.629),age*.79);
    vapour.a=e*(.132+.183*seed.z)*(1.-age)*(.87+.31*discharge);
    if(position.y>.2){
      // Climb the last section of the mouldboard before spilling over.
      // A shared wave travels up through the individual parcels of powder.
      float front=seconds*6.17-age*3.22;
      float wave=.93+.094*sin(front)+.07*sin(front*2.41+phase*.37);
      float curl=sin(5.2*age+phase*.47);
      float speed=min(1.119,e);
      float rise=age*(1.-age)*4.;
      p.x=position.x+.107*a+speed*(age*(.35+.29*b)+age*age*(2.4+1.31*seed.y)-.117*curl);
      p.y=.144+position.y*.58+speed*rise*(1.21+.59*seed.w)*wave+.115*age*curl;
      p.z=-.292+.14*b+.175*curl+age*(age*(1.18+seed.y)-.421);
      diameter=speed*(.329+.34*seed.z+age*(.59+.37*seed.y))*wave;
      float rim=smoothstep(.71,2.13,p.y);
      vapour.rgb=mix(vec3(.184,.213,.265),vec3(.74,.762,.831),rim);
      vapour.rgb+=vec3(.213,.094,.024)*(.61+.37*curl)*(1.-age);
      vapour.a=speed*(.27+.17*seed.z)*wave*(1.-smoothstep(.39,.981,age));
    }
  `,true);
  edge.add(powder.points);

  // The contact strip flashes first, then the blade imparts more lateral
  // velocity to shards leaving the higher outboard section.
  const grit=streams(jets.slice(0,9),104,"Wet cutting-edge scatter",`
    float age=fract(seed.x+seconds*(1.69+1.341*seed.z));
    float bank=smoothstep(.46,2.15,p.x),life=.21+.192*seed.y+bank*.186;
    float t=age*life, spin=sin(phase+seconds*(14.35+4.7*a));
    float e=velocity*.145;
    p.x+=b*.235+t*(a*2.18+.31+bank*(.96+4.02*seed.z))*e;
    p.z+=t*((-1.789+2.18*b)+age*(1.22+bank*3.96))*e;
    p.y+=t*(e*(1.09+1.2*seed.w+2.76*bank*seed.y)-4.905*t);
    p.y+=bank*bank*age*(1.-age)*(2.47*seed.w+.73)*e;
    diameter=(.019+.054*seed.w*seed.w+.029*bank)*e;
    float flash=pow(max(0.,spin),6.);
    vapour.rgb=mix(vec3(.362,.387,.44),vec3(1.63,1.12,.57),.29+flash*.76);
    vapour.a=e*(1.-smoothstep(.57,1.,age))*(.62+flash*.29);
  `);
  edge.add(grit.points);
  // A handful of true irregular, tumbling shards among the fine billows. Each
  // has a deterministic point of release, rotation axis and ballistic arc.
  const random=seeds(44151);
  const chips=new THREE.InstancedBufferGeometry();
  const stone=[-.92,.08,.218, .163,-.71,.076, .727,.116,-.13, -.144,.681,-.257,
    -.116,.03,.611, .084,-.041,-.481];
  chips.setAttribute("position",new THREE.Float32BufferAttribute(stone,3));
  chips.setIndex([0,1,4,1,2,4,2,3,4,3,0,4, 1,0,5,2,1,5,3,2,5,0,3,5]);
  const details:number[]=[];
  chips.instanceCount=353;
  for(let i=0;i<chips.instanceCount;i++) {
    const x=i%3===0?(random()*2-1)*wing:wing-random()**2*.698;
    details.push(x,random(),random(),random());
  }
  chips.setAttribute("seed",new THREE.InstancedBufferAttribute(new Float32Array(details),4));
  chips.boundingSphere=new THREE.Sphere(new THREE.Vector3(.81,.87,1.3),7.83);
  const uniforms=powder.uniforms;
  const bits=new THREE.ShaderMaterial({
    uniforms,side:THREE.DoubleSide,
    vertexShader:`
      uniform float seconds,velocity;
      attribute vec4 seed;
      varying vec3 grit;
      void main(){
        float age=fract(seed.y+seconds*(1.21+.95*seed.w));
        float arc=smoothstep(.35,2.2,seed.x);
        float k=velocity*.145;
        vec3 p=vec3(seed.x,.046,-.16);
        float t=age*(.219+.41*arc+.16*seed.z);
        p.x+=t*(2.4*seed.w-.96+arc*(1.5+4.*seed.y))*k;
        p.y+=max(0.,t*(1.08+arc*(.92+2.16*seed.y)+seed.w*.65-4.905*t))*k;
        p.y+=arc*arc*age*(1.-age)*(.921+3.51*seed.w*seed.w)*k;
        p.z+=t*(-2.48+2.51*seed.z+arc*age*4.57)*k;
        float angle=age*(6.1+10.4*seed.y);
        vec3 q=position;
        q.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q.xy;
        q.yz=mat2(cos(angle*.73),sin(angle*.73),-sin(angle*.73),cos(angle*.73))*q.yz;
        float size=(.016+.103*pow(seed.z,3.0)+.024*arc)*k*(1.-smoothstep(.72,1.,age));
        float glint=pow(max(0.,sin(angle*1.391+seed.x)),7.);
        grit=mix(vec3(.204,.241,.298),vec3(.873,.748,.589),seed.w*.6+.42*glint)*(.93+.43*q.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q*size,1.);
      }
    `,
    fragmentShader:`
      varying vec3 grit;
      void main(){ gl_FragColor=vec4(grit,1.); }
    `,
  });
  const crystals=new THREE.Mesh(chips,bits);
  crystals.name="Sheared ice";
  edge.add(crystals);
  return (time:number,speed:number,distance2:number,cover:number)=>{
    const active=speed>.01&&distance2<155*155;
    powder.points.visible=active;
    crystals.visible=active&&distance2<67*67;
    grit.points.visible=active&&distance2<86*86;
    uniforms.seconds.value=grit.uniforms.seconds.value=time;
    uniforms.velocity.value=grit.uniforms.velocity.value=speed*(.975+.391*cover);
  };
}

/** Released snow continues in the valley frame after the truck has moved
 * away. Pre-sampling this finite trip also makes the mist seekable on reload.
 * The wheel spray belongs to the hatch. Only loose windrows respond here. */
export function settlingMist(scene:THREE.Scene) {
  const random=seeds(128535);
  const field=new THREE.InstancedBufferGeometry();
  field.setAttribute("position",new THREE.Float32BufferAttribute(
    [-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  field.setIndex([0,1,2,0,2,3]);
  const roots:number[]=[],push:number[]=[],tags:number[]=[];
  let last=0;
  for(let i=-33;i<326;i++) {
    const launch=i*.099;
    const p=cuttingFrame(launch);
    if(p.speed<.62)break;
    last=launch;
    const c=Math.cos(p.blade.yaw),s=Math.sin(p.blade.yaw);
    for(let j=0;j<10;j++) {
      const side=j<7?-1:1;
      const cross=side*(wing-random()**2*1.64);
      const outward=side*(.728+2.364*random())*p.speed/6.9;
      const along=.153+1.21*random();
      roots.push(p.blade.x+c*cross,p.blade.y,p.blade.z+s*cross,launch+random()*.099);
      push.push(c*outward+s*along,s*outward-c*along,.36+random()**2*1.73,p.speed/6.9);
      tags.push(random(),random(),random(),random());
    }
  }
  field.instanceCount=tags.length/4;
  field.setAttribute("root",new THREE.InstancedBufferAttribute(new Float32Array(roots),4));
  field.setAttribute("push",new THREE.InstancedBufferAttribute(new Float32Array(push),4));
  field.setAttribute("seed",new THREE.InstancedBufferAttribute(new Float32Array(tags),4));
  const uniforms={seconds:{value:0},hatch:{value:new THREE.Vector2()}};
  const cloud=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 root,push,seed;
      uniform vec2 hatch;
      uniform float seconds;
      varying vec3 tint;
      varying vec4 ripple;
      varying float fade;
      void main(){
        float age=seconds-root.w;
        float life=2.43+seed.w*1.79;
        if(age<=0.||age>=life) {
          gl_Position=vec4(-2.,-2.,-2.,1.);
          return;
        }
        float u=age/life;
        vec3 p=root.xyz;
        float curl=seed.z*6.2832+age*(3.71+seed.x);
        float plume=1.-exp(-3.3*age);
        p.xz+=push.xy*plume+vec2(.337*age,.13*sin(curl))*(.5+seed.y);
        p.xz+=vec2(.39*sin(curl),.32*cos(curl))*plume;
        vec2 delta=p.xz-hatch;
        float eddy=1.-smoothstep(.42,3.377,length(delta));
        p.xz+=eddy*(.29*delta+.17*vec2(-delta.y,delta.x));
        p.y+=.099+push.z*plume*(.18+.312*sin(u*3.14159))+.063*eddy+.064*cos(curl);
        vec4 eye=viewMatrix*vec4(p,1.);
        float width=(.227+.345*seed.x+plume*(.278+seed.y*.452)+u*.39);
        float r=.143*sin(curl)+.31*(seed.x-.5);
        vec2 uv=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy;
        vec2 extent=vec2(1.,.307+.237*seed.z)*width;
        eye.xy+=uv*extent;
        float nearFade=smoothstep(1.17,3.87,-eye.z);
        // Windows of wet road between gusts remain visible in the mirrors.
        float gust=sin(root.w*5.87+.68*age)+.41*cos(root.w*10.6+seed.z*2.8);
        fade=push.w*nearFade*smoothstep(.03,.39,age)*(1.-smoothstep(.21,1.,u))*
          (.074+.156*seed.y)*(.49+.59*smoothstep(-.7,.7,gust))*
          (1.-.392*eddy)*smoothstep(-.134,.064,p.y-root.y+uv.y*extent.y);
        tint=mix(vec3(.219,.271,.372),vec3(.673,.473,.306),.39*plume*seed.z);
        tint+=vec3(.132,.147,.19)*clamp(.28+uv.y*.71,0.,1.);
        ripple=vec4(position.xy,seed.x*17.+sin(curl)*.46,seed.y*14.+u*3.28);
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      varying vec3 tint;
      varying vec4 ripple;
      varying float fade;
      void main(){
        vec2 uv=ripple.xy;
        float q=max(0.,1.-dot(uv,uv));
        vec2 p=uv+ripple.zw;
        float vapor=sin(8.6*p.x-3.8*p.y)*sin(7.2*p.y+1.7*p.x)+.46*sin(14.3*p.x+19.57*p.y);
        gl_FragColor=vec4(tint*(1.+.153*vapor),fade*q*q*(.82+.297*vapor));
      }
    `,
  });
  const veil=new THREE.Mesh(field,cloud);
  veil.frustumCulled=false;
  veil.name="P.06 • settling windrows";
  scene.add(veil);
  return (x:number,z:number,time:number,active:boolean)=>{
    veil.visible=active&&time<last+4.22;
    uniforms.seconds.value=time;
    uniforms.hatch.value.set(x,z);
  };
}

/** A rolling windrow is opaque slush with a wet leading face. Fine spray
 * leaves this moving mass, rather than trying to suggest it with points. */
export function cuttingRoll(edge:THREE.Group,grit:THREE.Texture|null) {
  const geometry=new THREE.BufferGeometry(),rows=9,columns=57;
  const random=seeds(160872);
  const count=rows*columns+2;
  const verts=new THREE.BufferAttribute(new Float32Array(count*3),3);
  const phase=new THREE.BufferAttribute(new Float32Array(count*2),2);
  const normals=new THREE.BufferAttribute(new Float32Array(count*3),3);
  const colour:number[]=[],indices:number[]=[],crust:number[]=[];
  const profile=[[.016,.20],[.048,-.33],[.221,-.662],[.518,-.831],[.858,-.621],
    [1.001,-.254],[.926,.079],[.756,.366],[.604,.799]];
  for(let i=0;i<columns;i++)for(let j=0;j<rows;j++) {
    const k=i*rows+j;
    crust.push(.871+.253*random());
    const salt=(.058+.095*random()+.268*Math.sin(Math.PI*j/rows)**2)*(.84+.26*random());
    const silt=(1-j/rows)**2;
    colour.push(salt*(1.031+silt*.231),salt*(.978-silt*.082),salt*(.964-silt*.251));
    if(i&&j)indices.push(k-rows-1,k-1,k,k-rows-1,k,k-rows);
  }
  // Irregular broken ends are exposed broadside as the truck passes.
  for(const side of [0,1]) {
    const centre=columns*rows+side, first=side*(columns-1)*rows;
    colour.push(.191,.17,.153);
    for(let j=0;j<rows;j++){
      const a=first+j,b=first+(j+1)%rows;
      if(side)indices.push(centre,b,a);
      else indices.push(centre,a,b);
    }
  }
  verts.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position",verts);
  geometry.setAttribute("color",new THREE.Float32BufferAttribute(colour,3));
  geometry.setAttribute("uv",phase.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute("normal",normals.setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices);
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.18,-.091),3.25);
  const surface=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
    roughness:.617,metalness:.049,bumpMap:grit,bumpScale:.041});
  const roll=new THREE.Mesh(geometry,surface);
  roll.receiveShadow=true;
  roll.name="P.06 • wet windrow";
  edge.add(roll);
  return (time:number,speed:number,range:number,cover:number)=>{
    roll.visible=speed>.01&&range<82**2;
    if(!roll.visible)return;
    for(let i=0;i<columns;i++) {
      const u=i/(columns-1),x=(2*u-1)*wing;
      const front=.646+.147*Math.sin(7*x-6.64*time)+.097*Math.sin(x*12.1-time*12.92);
      const outboard=u**6*(.84+.16*Math.sin(time*6.17-x*3.22));
      const mass=(.309+.247*cover+.21*u+.29*u**4+.482*outboard)*front*(.65+.35*speed/6.9);
      const travel=time*(.69+.11*u);
      if(i===0||i===columns-1) {
        const k=rows*columns+(i===0?0:1);
        verts.setXYZ(k,x+(i===0?-.064:.464*outboard+.094),.398*mass,-.144*mass);
        phase.setXY(k,i*.061-time*.49+.098,.324-travel);
      }
      for(let j=0;j<rows;j++){
        const k=i*rows+j;
        const a=.051*Math.sin(5.561*x-7.41*time-j*.721);
        const h=mass*crust[k],spin=Math.sin(x*5.193-j*1.563-time*9.673);
        const crest=outboard*profile[j][0];
        // The grit travels up the roll and breaks over its lip. Change only
        // this mesh's UVs since its aggregate map is shared with the dam.
        phase.setXY(k,i*.061-time*.49+a,j*.079-travel+crest*.108);
        verts.setXYZ(k,x+a*(i&&i<columns-1?1:.29)+.392*crest*crest,.005+profile[j][0]*h,
          (profile[j][1]+.058*spin)*h-.039-.113*crest);
      }
    }
    phase.needsUpdate=verts.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}
