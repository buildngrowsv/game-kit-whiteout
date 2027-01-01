import * as T from "three";
import { hash, noise, tailSection, tailWater } from "./relief";
import { granite, Sculpture, snow, type Tint } from "./sculpt";

// Flat water writes physical depth. The host reflects the adjacent traffic,
// buildings and firs using these same perturbed normals. Sky glints and the
// current still travel when screen-space reflections are out of view.
function surface(clock: {value: number}, mineral: T.Texture) {
  const mat = Object.assign(new T.MeshStandardMaterial({
    name: "Glacial run-off · under the spillway",
    color: new T.Color(.006, .022, .047), roughness: .16,
    envMapIntensity: .14,
  }), {mineralMap:mineral});
  mat.userData.worldReflection = "water";
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTailTime = clock;
    shader.uniforms.uRipples = {value:mineral};
    shader.vertexShader = "varying vec3 vRace;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vRace = vec3(position.xz, uv.x);`);
    shader.fragmentShader = `
      varying vec3 vRace;
      uniform sampler2D uRipples;
      uniform float uTailTime;
    ` + shader.fragmentShader.replace("#include <normal_fragment_maps>", `
      #include <normal_fragment_maps>
      float shallow = 1. - smoothstep(.0, 4., vRace.z);
      vec2 run = vRace.xy;
      vec2 drift = vec2(.164, .681) * uTailTime;
      vec4 swell = texture2D(uRipples, (run - drift)*vec2(.033,.097));
      vec4 chop = texture2D(uRipples, (run - drift*.51 + .23*swell.r)*vec2(.12,.38));
      vec2 wave = (swell.ra - .5)*vec2(.174,.42) + (chop.ra-.5)*vec2(.24,.34);
      wave.y += .014*sin(3.17*run.y + 1.3*run.x - 2.11*uTailTime + 5.3*swell.a);
      wave += (swell.gr-.5) * .061 * smoothstep(.11,.72,chop.g);
      vec3 waterN = normalize(vec3(wave.x, 1., wave.y));
      normal = mat3(viewMatrix) * waterN;
      float frazil = smoothstep(.44,.88,shallow * (.17 + chop.r*.7 + swell.a*.48));
      float flecks = smoothstep(.55,.87,chop.b + swell.a*.2);
      diffuseColor.rgb += vec3(.16,.26,.34)*frazil + vec3(.07,.13,.16)*flecks;
      roughnessFactor = .135 + .14*swell.a + .31*frazil;
      vec3 toward = normalize(cameraPosition - vec3(run.x, ${tailWater.toFixed(2)}, run.y));
      vec3 bounce = reflect(-toward,waterN);
      float horizon = pow(1.-clamp(dot(waterN,toward),.0,1.),4.);
      float fire = max(0.,dot(bounce,normalize(vec3(-.48,.22,-.85))));
      float amber = pow(fire,247.)*.096 + pow(fire,1675.)*2.91;
      totalEmissiveRadiance += (1.-frazil) * (vec3(.024,.038,.072)*horizon +
        vec3(1.,.444,.177)*amber*(.26+chop.a));
    `).replace("#include <lights_fragment_end>", `
      #include <lights_fragment_end>
      // The sun is low enough to graze the western fir belt. Leave narrow
      // direct highlights between the wave crests under that shadow.
      reflectedLight.directSpecular *= .065 + .32*smoothstep(.51,.78,swell.r);
    `);
  };
  mat.customProgramCacheKey = () => "whiteout.ripples";
  return mat;
}

// Freeze-up starts in the lee of an outcrop. Short runs of pressure ice
// overlap in rafts, each with a translucent blue fracture under the snow.
function shelf(g: Sculpture, x: number, z: number, size: number, seed: number, rock: boolean) {
  const ice: Tint = [.124,.256,.329];
  const height = size * (rock ? .64 : .117 + .178 * hash(seed,1));
  const lean = .08 * (hash(seed,48) - .5);
  const span = size * (.61 + .91*hash(seed,23));
  const corners = 5 + Math.floor(4*hash(seed,12));
  let last: number[] = [];
  function layer(radius: number, lift: number, tint: Tint, light: number) {
    const row: number[] = [];
    for (let i = 0; i < corners; ++i) {
      const arc = (i + .43*hash(seed,i,71)) * Math.PI*2/corners;
      const d = (.65+.51*hash(seed,i,73))*radius;
      const u = Math.cos(arc)*d*size, v = Math.sin(arc)*d*span;
      row.push(g.point(x+u,tailWater + height*(lift+.19*hash(seed,i,74)) + lean*(u+v),z+v,tint,
        light*(.62+.44*hash(i,seed,18))));
    }
    if (last.length) g.join(last,row);
    last = row;
  }
  layer(.79,-1.4,rock ? granite : ice,.23);
  layer(1,.4,rock ? granite : ice,.72);
  layer(.98,.53,rock ? granite : ice,1.13);
  layer(rock ? .64 : .93,.68,snow,.78);
  layer(rock ? .43 : .76,.85,snow,1.14);
  g.cap(last,g.point(x+.1*size,tailWater + height,z-.06*span,snow,1.23));
}

export function addTailrace(scene: T.Scene, clock: {value: number}, mineral: T.Texture) {
  const positions: number[] = [], uv: number[] = [], faces: number[] = [];
  const cols = 12, shelves = new Sculpture();
  for (let j = 0; j <= 360; j++) {
    const z = -36 - .5*j;
    const {left, right} = tailSection(z);
    for (let i = 0; i <= cols; i++) {
      const x = left - 1.4 + (right - left + 2.8)*i/cols;
      const index = positions.length/3;
      positions.push(x,tailWater,z);
      uv.push(Math.min(x-left,right-x),z);
      if (i && j) {
        const a = index-cols-2;
        faces.push(a,a+1,index-1, index-1,a+1,index);
      }
    }
    for (const side of [-1,1]) {
      const seed = j*side+836;
      const pocket = noise(z/9,side*15);
      if (hash(seed,47) > .53 + .36*pocket) continue;
      const radius = .29 + 1.28*hash(seed,4)**1.5;
      const x = (side === 1 ? right : left) + side*(.76 - hash(seed,5)*1.84);
      shelf(shelves,x,z,radius,seed,hash(seed,3) < .21);
      if (hash(seed,51) < .26) {
        shelf(shelves,x-side*(radius+hash(seed,7)*2.1),z+.35,.23+.53*hash(seed,86),seed+1568,false);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const race = new T.Mesh(geo,surface(clock,mineral));
  race.name = "Headwater · winter current";
  race.receiveShadow = true;
  const outcrops = new T.Mesh(shelves.finish(), new T.MeshStandardMaterial({
    name:"Rafted ice · fractured edges",vertexColors:true,roughness:.58,
  }));
  outcrops.name = "Headwater · pressure ice";
  outcrops.receiveShadow = true;
  scene.add(race,outcrops);
}
