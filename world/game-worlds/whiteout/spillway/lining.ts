import * as THREE from "three";
import { Foundry, type Point, cement, frost, gold, lamp, rubber, snow, steel, white } from "./foundry";

const iron=0x3e3734, copper=0x7d5641;
const amber=lamp(0xffb555);

/** A second, larger-scale sample of the formwork controls the wet patches. */
export function castSurface(concrete:THREE.MeshStandardMaterial, lamps?:Point[]) {
  concrete.customProgramCacheKey=()=>lamps?"serein-vault-2":"serein-cast-2";
  concrete.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec3 vSerein;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>","#include <begin_vertex>\nvSerein = (modelMatrix * vec4(position,1.0)).xyz;"
    );
    shader.fragmentShader="varying vec3 vSerein;\n"+shader.fragmentShader.replace(
      "#include <map_fragment>",`
      vec3 skin = texture2D(map,vMapUv).rgb;
      vec3 wet = texture2D(map,vMapUv*vec2(.287,.163)+vec2(.308,.715)).rgb;
      vec3 exposed = clamp((skin-.42)*1.72 + .425,vec3(.038),vec3(1.06));
      diffuseColor.rgb *= exposed * clamp(.88+(wet-.51)*2.47,.39,1.22);
      `
    ).replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      float percolation=smoothstep(.27,.67,wet.r*.69+skin.g*.31);
      roughnessFactor = clamp(.127+roughnessFactor*.52+percolation*.36,.19,.96);
    `);
    if(!lamps) return;
    shader.uniforms.sodiumAt={value:lamps.map(v=>new THREE.Vector3(...v))};
    shader.fragmentShader="uniform vec3 sodiumAt[14];\n"+shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",`
      #include <emissivemap_fragment>
      // Indexed by the measured bend, so no per-fragment loop over 14 lamps.
      float station=-vSerein.z+.171*vSerein.x;
      int bay=int(clamp(floor((station-42.)/12.),0.,13.));
      vec3 fixture=sodiumAt[bay];
      vec3 delta=fixture-vSerein;
      float falloff=dot(delta,delta);
      float localY=vSerein.y-fixture.y+5.23;
      float fall = (3.6/(2.+falloff))*(1.-smoothstep(32.,68.,falloff));
      float surfaceDirt=1.-smoothstep(.36,1.65,localY);
      diffuseColor.rgb*=mix(vec3(.88,.82,.74),vec3(.52,.439,.352),surfaceDirt);
      float edge = 1.-smoothstep(.03,.61,abs(localY-8.14));
      diffuseColor.rgb*=1.-edge*.28;
      float salt=smoothstep(.63,.765,skin.r*.61+wet.g*.53);
      diffuseColor.rgb += vec3(.13,.14,.16)*surfaceDirt*salt;
      // At the wall the burnished steel and glass spread the warm pool
      // vertically. The tangent follows the road bend, including the end bays.
      vec3 across = vSerein-fixture;
      vec3 axis = normalize(sodiumAt[min(bay+1,13)]-sodiumAt[max(bay-1,0)]);
      float along = dot(across,axis);
      float jamb = dot(across.xz,vec2(-axis.z,axis.x));
      float wash = exp(-.173*along*along-.146*(localY-3.65)*(localY-3.65));
      float portal = exp(-.51*along*along-.45*(localY-2.54)*(localY-2.54));
      float toe = exp(-.38*along*along-.87*localY*localY);
      float facingWall = smoothstep(.84,2.2,jamb)*(1.-smoothstep(2.7,3.7,jamb));
      float bounce = (wash*.96+portal*1.18+toe*.76)*facingWall;
      float vein=texture2D(map,vec2(vSerein.z*.53,vSerein.y*.068)+skin.rb*.047).g;
      float seep=smoothstep(.5,.72,.32*skin.r+.34*wet.b+.44*vein);
      float rimIce=seep*smoothstep(.12,.95,localY)*facingWall;
      diffuseColor.rgb*=.71+.31*percolation;
      diffuseColor.rgb+=vec3(.14,.174,.195)*rimIce;
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.48,.19)*(fall*1.94+bounce);
      totalEmissiveRadiance+=vec3(.031,.015,.006)*portal*facingWall;
      `
    );
  };
}

function hatch(g:Foundry,lit:boolean) {
  g.box(6.212,1.719,0,0.209,3.404,1.978,steel);
  g.box(6.108,1.717,0,0.084,3.281,1.764,rubber);
  g.box(6.039,1.695,0,0.106,3.122,1.532,cement(0x756257));
  g.box(5.976,0.413,0,0.034,0.428,1.498,iron);
  g.box(5.929,3.401,0,0.515,0.171,2.18,iron);
  g.box(5.832,3.481,0,0.284,0.067,2.195,snow);
  g.box(5.836,0.121,0,0.692,0.178,1.998,cement(0x646569));
  g.box(5.876,2.601,0,0.195,0.946,1.286,rubber);
  g.box(5.756,2.599,0,0.075,0.802,1.101,lit?amber:0x364350);
  for(let k=-3;k<=3;k++) g.box(5.706,2.595,k*0.144,0.021,0.805,0.007,copper);
  for(let k=-1;k<=1;k++) g.box(5.706,2.62+k*0.22,0.021,0.019,0.008,1.121,copper);
  if(lit) {
    g.glow(5.556,2.601,0,0xffb447,0.382);
    g.box(5.921,0.244,0,0.038,0.019,1.311,amber);
    g.glow(5.441,0.319,0,0xffb447,0.148);
  }
  for(const q of [-1,1]) {
    g.box(5.925,1.742,q*0.884,0.428,3.349,0.195,steel);
    g.box(5.719,1.76,q*0.879,0.047,3.263,0.057,copper);
    g.tube([5.871,1.564+q*1.07,0.761],[5.871,1.816+q*1.07,0.761],0.053,iron,6);
  }
  g.box(5.933,1.41,-0.516,0.216,0.416,0.138,iron);
  g.tube([5.812,1.541,-0.52],[5.753,1.541,-0.52],0.046,copper,7);
  g.tube([5.748,1.54,-0.52],[5.748,1.54,-0.187],0.036,0xb4a58d,7);
}

export function utilityBay(g:Foundry,s:number,random:()=>number) {
  const z=-s-6;
  g.local(0.439,0,z,0,()=>{
    if(s%48===6||s%48===30) {
      g.box(6.207,1.697,0,0.295,3.371,1.998,steel);
      g.box(5.986,1.922,0,0.183,2.702,1.769,rubber);
      for(let i=0;i<12;i++) g.box(5.882,0.86+i*0.193,0,0.113,0.087,1.64,iron);
      for(const i of [-1,1]) g.box(5.778,1.872,i*0.351,0.086,2.52,0.082,steel);
      g.box(5.863,0.531,0,0.436,0.151,1.94,snow);
    } else hatch(g,s%48!==18);
  });
  // Conduits sag between brackets and elbow around the projecting pilasters.
  for (const y of [3.733,3.906,4.137]) {
    const line:Point[]=[[5.461,y,z-6],[5.461,y,z-5.069],[5.948,y-0.024,z-4.5],
      [5.948,y-0.068,z],[5.948,y-0.024,z+4.5],[5.461,y,z+5.069],[5.461,y,z+6]];
    for(let i=1;i<line.length;i++) g.tube(line[i-1],line[i],y>4?0.093:0.071,i===4?0x514440:iron,7);
    for (const x of [-1.86,2.731]) g.tube([5.948,y-0.047,z+x],[5.948,y-0.047,z+x+0.135],0.119,copper,7);
  }
  g.tube([5.887,6.813,z-6],[5.887,6.813,z+6],0.112,iron,8);
  g.tube([5.887,6.782,z-1.66],[5.887,4.11,z-1.66],0.063,copper,7);
  for(const dz of [-3.264,0.02,3.26]) {
    g.box(5.773,3.871,z+dz,0.083,0.824,0.114,iron);
    g.box(5.952,4.249,z+dz,0.511,0.09,0.111,copper);
    g.box(5.952,3.467,z+dz,0.511,0.089,0.111,copper);
    g.tube([5.887,6.813,z+dz],[5.887,6.813,z+dz+0.15],0.165,copper,7);
  }
  function section(d:number):Point[] {
    const h=0.211+Math.sin(d*1.726)*0.046+random()*0.065;
    return [[5.203+random()*0.1,-0.017,d],[5.514+random()*0.147,h*0.79,d],[6.076,h,d],[6.205,-0.126,d]];
  }
  let previous=section(z-6);
  for(let i=1;i<=31;i++) {
    const current=section(z-6+i*12/31);
    for(let j=0;j<2;j++) g.face(previous[j],current[j],current[j+1],previous[j+1],frost(0xc8ced7));
    previous=current;
    const along=z-5.87+random()*11.74;
    const length=0.21+random()**1.53*2.14;
    const height=3.652-random()*0.26;
    g.face([6.227,height,along],[6.227,height,along+random()*0.196],[6.227,height-length,along+0.016],null,
      i%5?cement(0x746356):cement(0xb7a598));
  }
  // Safety lanterns at the outboard piers.
  const bracket=-s;
  g.box(-5.642,4.135,bracket,0.286,0.763,0.474,iron);
  g.tube([-5.63,4.352,bracket],[-5.04,4.352,bracket],0.06,steel,7);
  g.tube([-5.071,4.37,bracket],[-5.071,4.161,bracket],0.141,iron,8,0.278);
  g.tube([-5.071,4.152,bracket],[-5.071,3.958,bracket],0.236,white,10,0.103);
  g.glow(-5.084,4.029,bracket+0.23,0xff8c2f,0.621);
  g.glow(-5.084,4.029,bracket-0.23,0xff9d42,0.494);
  for(const i of [-1,1]) {
    g.glow(i*5.527,1.298,bracket,i>0?0xff9f45:0xff4a1c,0.413);
    g.box(i*5.606,1.298,bracket,0.064,0.104,0.15,gold);
  }
  for(let i=0;i<29;i++) {
    const theta=0.19+random()*(Math.PI-0.38);
    const x=-5.88*Math.cos(theta), y=4.25+3.69*Math.sin(theta);
    const d=bracket+(i%2?-0.39:0.39);
    const height=0.081+0.817*random()**2.82;
    g.tube([x,y+0.08,d],[x-0.035,y-height,d+0.031],0.02+0.06*random(),frost(i%3?0xbccbd3:0x899295),4,0);
  }
}

/** Porcelain, spun-enamel shade, glass bowl and a formed wire guard. */
export function vaultLamp(g:Foundry) {
  g.tube([0,8.21,0],[0,5.76,0],0.044,iron,6);
  g.tube([0,6.04,0],[0,5.772,0],0.159,steel,9);
  g.tube([0,5.828,0],[0,5.721,0],0.134,rubber,12,0.326);
  g.tube([0,5.72,0],[0,5.57,0],0.326,iron,12,0.451);
  g.tube([0,5.57,0],[0,5.465,0],0.451,steel,12,0.482);
  g.tube([0,5.48,0],[0,5.436,0],0.509,copper,12);
  g.tube([0,5.433,0],[0,5.292,0],0.386,white,12,0.315);
  g.tube([0,5.292,0],[0,5.196,0],0.315,white,12,0.195);
  g.tube([0,5.196,0],[0,5.168,0],0.195,lamp(0xffe38f),12,0.056);
  for(let i=0;i<6;i++) {
    const u=i*Math.PI/3, c=Math.cos(u),s=Math.sin(u);
    const p:Point=[0.347*c,5.274,0.347*s];
    g.tube([0.411*c,5.457,0.411*s],p,0.012,iron,4);
    g.tube(p,[0.088*c,5.152,0.088*s],0.012,copper,4);
  }
  g.tube([0,5.171,0],[0,5.147,0],0.1,iron,8);
  for(const q of [-1,1]) {
    g.glow(0,5.34,q*0.432,0xffa448,0.78);
    g.glow(0.038,4.841,q*0.281,0xff7b20,0.334);
  }
  g.glow(-0.117,3.691,0,0xff913d,0.158);
  g.glow(0.808,3.173,0,0xff9e52,0.082);
  g.glow(-0.453,2.352,0,0xffa35e,0.043);
}
