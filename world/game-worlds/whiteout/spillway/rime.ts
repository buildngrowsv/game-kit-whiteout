import * as T from "three";
import { type Foundry, type Point, type Palette, cement, frost, lamp, seeds, steel } from "./foundry";

/** A narrow cornice grows in the lee of the wall, breaks around the hatch
 * and drips onto the salt below. The wet edge is laid against the actual
 * front face of the kerbstone, so it stays continuous through the curve. */
export function cornice(g:Foundry,station:number) {
  const rand=seeds(13644+station);
  const z=-station-6;
  const wet=frost(0x97adc4), crust=frost(0xc6d0d7), top=frost(0xe3ebf8);
  const lip=(d:number):Point[]=>{
    const end=Math.min(d-1.064,5.39-d);
    const high=Math.min(1,Math.max(0,end)*4.3);
    const x=5.967-.059*rand()-.013*Math.cos(d*8.1);
    const h=.973+high*(.069+.094*rand()+.032*Math.sin(z+4.68*d));
    return [[6.277,h+.029,d],[6.058,h,d],[x,h*.39+.586,d],
      [x+.006,.929-.073*rand()*high,d],[6.019,.921,d]];
  };
  for(const sign of [-1,1]) {
    g.local(0,0,z,sign>0?0:Math.PI,()=>{
      // Mirror the shape only in its longitudinal axis.
      const section=(d:number):Point[]=>lip(d).map(([x,y,t]):Point=>[x*sign,y,t]);
      let from=section(1.076);
      for(let i=1;i<=31;i++) {
        const d=1.076+i*4.23/31;
        const to=section(d);
        for(let j=0;j<4;j++)g.face(from[j],from[j+1],to[j+1],to[j],
          j===0?top:j===1?crust:wet,.81+.19*rand());
        if(rand()>.38) {
          const [x,y]=to[3];
          const len=.032+.357*rand()**2.26;
          g.tube([x,y+.032,d],[x-.009*sign,y-len,d-.016],.015+rand()*.027,
            frost(rand()>.42?0xaebacf:0xcbd4dc),5,.001);
        }
        from=to;
      }
    });
    // Shovel cuts reveal a grubby lower stratum at each entrance.
    for(let i=0;i<15;i++) {
      const d=z+sign*(1.15+rand()*4.19), x=5.424+.428*rand();
      const half=.061+.138*rand();
      const q:Point[]=[[x-half,-.055,d],[x,.053,d+half*1.12],
        [x+half,.067,d+.02],[x+.024,.062,d-half]];
      const apex:Point=[x+.073,.198+rand()*.189,d-.019];
      for(let k=0;k<4;k++)g.face(q[k],q[(k+1)%4],apex,null,k%2?wet:crust,.69+rand()*.32);
    }
  }

  // Louvered amber road delineator recessed into a cast iron backing.
  // Its three cage bars and the lower drip gutter silhouette at wheel height.
  const h=1.214,d=z+6;
  g.box(5.653,h,d,.142,.536,.264,cement(0x403831));
  g.tube([5.641,h+.219,d],[5.553,h+.219,d],.151,steel,8,.13);
  g.tube([5.641,h-.211,d],[5.543,h-.211,d],.146,steel,8,.129);
  g.box(5.568,h,d,.128,.336,.195,lamp(0xff983a));
  for(const off of [-.117,.117])g.tube([5.505,h-.183,d+off],[5.505,h+.187,d+off],.014,steel,5);
  for(let i=-1;i<2;i++)g.tube([5.492,h+i*.112,d-.118],[5.492,h+i*.112,d+.119],.011,steel,5);
  g.glow(5.468,h,d,0xff9d37,.38);
}

/** World-space grain on the ledge and pendant rime. Use the same measured
 * aggregate field as the vault, rotated across the growth direction. */
export function frostFinish(palette:Palette) {
  const ice=palette.ice.clone();
  ice.roughness=.43;ice.metalness=.04;
  ice.customProgramCacheKey=()=>"serein-rime-1";
  ice.onBeforeCompile=s=>{
    s.uniforms.crystals={value:palette.concrete.map};
    s.vertexShader="varying vec3 frostAt;\n"+s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nfrostAt=position;");
    s.fragmentShader="varying vec3 frostAt; uniform sampler2D crystals;\n"+s.fragmentShader.replace(
      "#include <map_fragment>",`
      vec2 coord=vec2(frostAt.z+.367*frostAt.y,frostAt.x+frostAt.y*.61);
      float chalk=texture2D(crystals,coord*.46).r;
      float grit=texture2D(crystals,coord*vec2(3.37,.76)).b;
      float thaw=smoothstep(.24,.64,grit*.62+chalk*.38);
      diffuseColor.rgb*=.57+thaw*.64;
      `).replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.18,.87,thaw);
      `).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      vec2 salt=vec2(dFdx(grit),dFdy(grit));
      normal=normalize(normal+vec3(salt*.48,0.));
      `);
  };
  return ice;
}
