import * as T from "three";
import { clamp, inGallery, roadAt } from "./district";
import type { Shift } from "./shift";

/** Lamp scatter stays attached to physical sockets. The car, passing traffic and
 * gallery walls still occlude the sources. */
export function fitOptics(body:T.Object3D,grain:T.Texture) {
  const size=128;
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(x+.5)*2/size-1,dy=(y+.5)*2/size-1,r=Math.hypot(dx,dy);
    const k=(y*size+x)*4;
    const halo=.41*Math.exp(-r*6.3)+.32*Math.exp(-r*2.98)+.65*Math.exp(-r*r*125)+.11*Math.exp(-Math.abs(dy)*85-Math.abs(dx)*4);
    pixels[k]=pixels[k+1]=pixels[k+2]=255;pixels[k+3]=clamp(255*halo*(1-r*r),0,255);
  }
  const bloom=new T.DataTexture(pixels,size,size);
  bloom.magFilter=T.LinearFilter;bloom.needsUpdate=true;
  function lens(x:number,y:number,z:number,tone:number,w:number,h:number) {
    const b=new T.Sprite(new T.SpriteMaterial({map:bloom,color:tone,transparent:true,blending:T.AdditiveBlending,
      depthWrite:false,depthTest:true,toneMapped:false,fog:true}));
    b.name="Glass scatter";b.position.set(x,y,z);b.scale.set(w,h,1);b.renderOrder=6;
    body.add(b);return b;
  }
  const tails=[-1,1].map(s=>lens(.577*s,.676,2.014,0xff1f06,1.42,.91));
  const lamps=[-1,1].map(s=>lens(.542*s,.684,-2.03,0xffcb96,1.65,1.16));
  const beacon=lens(.515,1.736,.57,0xff8317,1.69,1.51);
  const reflector=new T.PointLight(0xff9331,.8,2.3,2);
  reflector.position.set(.515,1.81,.57);body.add(reflector);
  // The instrument binnacle illuminates skin and gloves. Keep its radius
  // short of the painted deck and caps of the headlamp reflectors.
  const fill=new T.PointLight(0xffd3ae,.18,.636,2);
  fill.position.set(-.304,1.22,-.279);body.add(fill);
  const rim=new T.PointLight(0xf5e4d7,3.4,6.9,1.86);
  rim.position.set(-1.82,2.51,3.57);body.add(rim);
  const mats=new Set<T.MeshStandardMaterial>();
  const f={flakeMap:{value:grain},glints:{value:[new T.Vector3(),new T.Vector3(),new T.Vector3()]},arc:{value:0}};
  const splash=new T.Vector3();
  body.traverse(node=>{
    if(!(node instanceof T.Mesh)) return;
    for(const m of Array.isArray(node.material)?node.material:[node.material]) {
      if(!(m instanceof T.MeshStandardMaterial)||mats.has(m)) continue;
      const glass=m.transparent && m.userData.surface==="glass";
      if(m.userData.surface!=="paint"&&!glass) continue;
      mats.add(m);m.envMapIntensity=glass?.81:.96;
      if(glass) m.opacity=.39;
      const compile=m.onBeforeCompile.bind(m);
      const key=m.customProgramCacheKey();
      m.customProgramCacheKey=()=>key+(glass?"-serein-frost":"-serein-lacquer");
      m.onBeforeCompile=(shader,renderer)=>{
        compile(shader,renderer);
        Object.assign(shader.uniforms,f);
        const shared="varying vec3 bodyP,bodyW;\n";
        shader.vertexShader=shared+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          bodyP=position;
          bodyW=(modelMatrix*vec4(position,1.)).xyz;
        `);
        shader.fragmentShader=shared+`uniform float arc; uniform sampler2D flakeMap;uniform vec3 glints[3];\n`+
          shader.fragmentShader.replace("#include <opaque_fragment>",`
          vec3 n=normalize(inverseTransformDirection(normal,viewMatrix));
          vec3 viewRay=normalize(cameraPosition-bodyW);
          vec3 mirrorRay=reflect(-viewRay,n);
          // Rotate the second flake sample away from the longitudinal
          // scratches in the road scan. Use a distinct XZ projection for
          // upward-facing panels instead of dragging vertical dirt over them.
          vec2 uvGrit=bodyP.xy+vec2(.39,.81)*bodyP.z;
          vec2 deck=mat2(.82,.57,-.57,.82)*bodyP.xz;
          vec2 stipple=texture2D(flakeMap,deck*1.82+bodyP.y*.73).rb;
          float grit=texture2D(flakeMap,uvGrit*.62).r;
          float salt=texture2D(flakeMap,uvGrit*1.61).b;
          float crystal=smoothstep(.25,.52,grit+salt*.47);
          float facingIce=pow(1.-clamp(dot(n,viewRay),0.,1.),3.);
          vec3 reflection=vec3(0.);
          for(int j=0;j<3;j++){
            vec3 delta=glints[j]-bodyW;
            float source=max(dot(mirrorRay,normalize(delta)),0.);
            reflection+=vec3(1.,.49,.16)*(pow(source,49.)*1.8+pow(source,6.)*.26)/(1.+dot(delta,delta)*.038);
          }
          vec3 steelSky=vec3(.126,.183,.27)*smoothstep(-.28,.36,mirrorRay.y+salt*.12);
          float dust=clamp(.26+crystal*.52+salt*.57,0.,1.);
          ${glass?`
            outgoingLight+=arc*reflection*(.92-dust*.56)+steelSky*(.34+facingIce);
            outgoingLight+=crystal*vec3(.18,.23,.35);
            diffuseColor.a=clamp(diffuseColor.a+crystal*.15+facingIce*.2,.2,.95);
          `:`
            float flake=texture2D(flakeMap,deck*.82+stipple*.13).b;
            float scab=smoothstep(.235,.5,flake+stipple.y*.48)*smoothstep(.26,.88,n.y);
            float etch=smoothstep(.21,.46,stipple.x+salt*.34);
            float upward=smoothstep(.41,.87,n.y);
            // Cold enamel carries the wide, low-energy sky. Through the arch
            // the lamp becomes a small moving glint broken by frozen droplets.
            float red=smoothstep(.012,.085,diffuseColor.r-max(diffuseColor.g,diffuseColor.b));
            float clearcoat=clamp(1.-scab*.82-etch*.18,0.,1.);
            float bead=smoothstep(.18,.52,stipple.r+grit*.41);
            outgoingLight*=.68+dust*.38;
            outgoingLight*=mix(vec3(1.),vec3(.79,.39,.35),red*upward*(.31+.66*arc));
            outgoingLight=mix(outgoingLight,vec3(.44,.48,.53),scab*.32+etch*.034);
            outgoingLight+=arc*reflection*clearcoat*(.22+.26*bead+.11*facingIce);
            outgoingLight+=steelSky*(.076+.37*facingIce)*(1.-.75*arc);
            outgoingLight+=vec3(.24,.29,.38)*crystal*.21*max(.13,n.y);
          `}
          #include <opaque_fragment>`);
      };
    }
  });
  const frame=(shift:Shift,time:number,brake:boolean,camera:T.Camera)=>{
    const road=shift.road;
    const powered=Math.pow(.5+.5*Math.cos(8*time),4);
    const head=body.worldToLocal(splash.copy(camera.position)).normalize().z;
    const tunnel=inGallery(road);
    const check=clamp(Math.round((road.s-48)/12),1,12);
    for(let j=0;j<3;j++) {
      const lamp=roadAt("valley",48+12*(check+j-1),3.8);
      f.glints.value[j].set(lamp.x,lamp.y+5.3,lamp.z);
    }
    f.arc.value=road.id==="valley"?clamp(Math.min(road.s-24,228-road.s)/19):0;
    for(const light of tails) light.material.opacity=clamp(head*2)*(brake?1.34:.78);
    for(const light of lamps) light.material.opacity=clamp(-head*1.65)*.57;
    beacon.position.z=.57+head*.203;
    beacon.material.opacity=.64+1.03*powered;
    reflector.intensity=.34+powered*1.39;
    rim.intensity=tunnel?3.2:8.3;
    // Amber spill travels over the driver's hands as each bay passes.
    // The map lamp is a constant, small source in the passenger footwell.
    const u=clamp(1-Math.abs(((road.s+6)%12)-6)/5);
    fill.intensity=.124+.023*powered+f.arc.value*.071*u;
  };
  return {frame,dispose(){bloom.dispose();for(const lens of [...tails,...lamps,beacon]) lens.material.dispose();}};
}
