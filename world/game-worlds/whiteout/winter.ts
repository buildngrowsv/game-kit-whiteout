import * as T from "three";
import { loadedRubber } from "../../src/lib/game-studio/worlds/art/finishes";
import type { Shift } from "./shift";

// The rescue tread has 40 alternating blocks per revolution. Stagger the
// carbide pins across their two shoulder rows. Each shoulder already has
// moulded fittings on every fourth block, which we leave undisturbed.
function insertRing(hand:number) {
  const positions:number[]=[],colors:number[]=[],indices:number[]=[];
  const pitch=Math.PI/20;
  for (const direction of [-1,1])for(let j=0;j<40;j++){
    if((j+(direction<0?0:3))%4===0)continue;
    const side=direction*hand;
    const a=(j-.349+(direction<0?.17:0)+.267)*pitch;
    const x=side*(j%2?.057:.071);
    const c=Math.cos(a),s=Math.sin(a);
    const sections=[[.309,.006,.38],[.317,.006,.67],[.319,.0046,1],[.32,.003,.84],[.32,0,.74]];
    for(let layer=0;layer<sections.length;layer++){
      const [r,width,light]=sections[layer];
      for(let k=0;k<7;k++){
        const t=k*Math.PI/3,u=Math.sin(t)*width;
        const n=positions.length/3;
        positions.push(x+Math.cos(t)*width,r*c-s*u,r*s+c*u);
        colors.push(light,light*.92,light*.77);
        if(layer&&k)indices.push(n-8,n-7,n,n-8,n,n-1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

/** Salt and the water retained between blocks turn with each tyre. The
 * contact solver determines when to wet the compound and when it dries. */
export function winterGear(root:T.Object3D,road:T.Texture,shift:Shift) {
  const data=shift.car.wheels.map(()=>({w:{value:new T.Vector2()},load:{value:1}}));
  const metals:T.MeshStandardMaterial[]=[];
  const inserts=shift.tyres==="studs"?[insertRing(-1),insertRing(1)]:null;
  for(const [i,side] of ["FL","FR","RL","RR"].entries()) {
    const wheel=root.getObjectByName("wheel"+side);
    if(!wheel)continue;
    const matSet=new Set<T.MeshStandardMaterial>();
    wheel.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return;
      for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
        if(!(mat instanceof T.MeshStandardMaterial)||matSet.has(mat)||mat.userData.surface!=="rubber")continue;
        matSet.add(mat);
        const key=mat.customProgramCacheKey(),compile=mat.onBeforeCompile.bind(mat);
        mat.customProgramCacheKey=()=>key+"-road-film";
        mat.onBeforeCompile=(shader,renderer)=>{
          compile(shader,renderer);
          shader.uniforms.filmAndIce=data[i].w;
          shader.uniforms.saltGrain={value:road};
          shader.vertexShader="varying vec3 casingPos;\n"+shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\n casingPos=position;");
          shader.fragmentShader="varying vec3 casingPos; uniform sampler2D saltGrain; uniform vec2 filmAndIce;\n"+
            shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
              #include <roughnessmap_fragment>
              vec3 casing=casingPos;
              vec2 grainUv=vec2(13.7*casing.x+1.78*casing.z,4.14*casing.y+5.41*casing.z);
              float saltClumps=texture2D(saltGrain,grainUv).r;
              float grit=texture2D(saltGrain,grainUv*vec2(.56,.27)).b;
              float lug=smoothstep(.297,.319,length(casing.yz));
              float salt=smoothstep(.128,.39,saltClumps+grit*.52)*(.22+.78*filmAndIce.y);
              roughnessFactor=clamp(roughnessFactor+salt*.17-(.044+.14*lug)*filmAndIce.x,.194,.94);
              diffuseColor.rgb*=1.09+lug*.27;
              diffuseColor.rgb+=salt*(.13+.87*lug)*vec3(.34,.391,.46);
            `).replace("#include <opaque_fragment>",`
              // Sky diffusion from the adjacent banks reaches the ribs
              // of the tread even in the shadow beneath the valance.
              float bounce=.0071+lug*.016+saltClumps*.064;
              outgoingLight+=bounce*vec3(.74,.83,.93)*(.36+.56*abs(normal.x)+.42*lug);
              #include <opaque_fragment>
            `);
        };
      }
    });
    if(inserts) {
      const pin=new T.MeshStandardMaterial({roughness:.26,metalness:.69,vertexColors:true,side:T.DoubleSide});
      metals.push(pin);
      loadedRubber(pin,data[i].load);
      pin.customProgramCacheKey=()=>"serein-carbide";
      const mesh=new T.Mesh(inserts[i%2],pin);
      mesh.name="Carbide • "+side;mesh.receiveShadow=true;
      wheel.add(mesh);
    }
  }
  function frame(load:number[]) {
    for(const wheel of shift.car.wheels){
      const value=data[wheel.index];
      value.load.value=load[wheel.index];
      const powder=wheel.surface==="deep"||wheel.surface==="snow";
      value.w.value.set(Math.min(1,wheel.film*1.54+(wheel.surface==="wet"?.54:.07)),
        powder?1:wheel.surface==="slush"?.83:.19+wheel.film*.32);
    }

  }
  return {frame,dispose(){
    inserts?.forEach(ring=>ring.dispose());
    metals.forEach(mat=>mat.dispose());
  }};
}
