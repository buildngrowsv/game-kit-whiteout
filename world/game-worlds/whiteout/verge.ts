import * as T from "three";
import { angle, clamp, lerp, roadAt, roadIds, roads, type RoadId } from "./district";
import { bank } from "./surface";
import { ease, hash, noise } from "./highcountry/relief";

// The wet grinding face carries road salt and grit. Surface melt darkens
// individual fractures and exposes granite in the bottom of the plough cut.
function saltMaterial(grit: T.Texture) {
  const material = new T.MeshStandardMaterial({
    name:"Ploughed neve · melt and granite grit", vertexColors:true,
    side:T.DoubleSide, roughness:.75, bumpMap:grit, bumpScale:.047,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "attribute float melt; varying float vMelt;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n vMelt=melt;");
    shader.fragmentShader = "varying float vMelt;\n"+shader.fragmentShader.replace(
      "#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      vec2 run = vBumpMapUv;
      vec2 pits = texture2D(bumpMap,run * vec2(.51,.92)).rg;
      float shale = texture2D(bumpMap,vec2(-run.y,run.x)*2.64).b;
      vec2 sand = texture2D(bumpMap,run * vec2(3.27,2.22)+pits*.18).rg;
      float slop = smoothstep(.12,1.28,vMelt + pits.y*.88 + shale*.22);
      float compression = smoothstep(.61,.94,vMelt);
      float abrasion = texture2D(bumpMap,run*vec2(.14,3.82)+.047*pits.gr).g;
      float clump = clamp(.62 + pits.x*1.81 + shale*1.67,.43,1.29);
      float grit = smoothstep(.22,.47,shale+pits.y*.42)*slop;
      vec3 crust = diffuseColor.rgb*clump;
      vec3 cut = mix(crust*vec3(.64,.585,.55),vec3(.067,.059,.054),grit);
      diffuseColor.rgb = mix(crust,cut,slop)*(.81 + min(.44,sand.r*1.79)) *
        mix(1.,.71+min(.49,1.82*abrasion),compression);
      roughnessFactor = clamp(.75-.37*slop + .39*shale - .13*compression,.24,.92);
    `);
  };
  material.customProgramCacheKey = () => "whiteout.ploughcast";
  return material;
}

// Bake independent roadside sections. Each run follows the same bank as
// the tyres. Where the blade skims the ground only wet ballast remains.
function cast(scene: T.Scene, material: T.Material, id: RoadId, start: number, stop: number) {
  const positions:number[] = [], colours:number[] = [], melt:number[] = [], uv:number[] = [], indices:number[] = [];
  const {length,width} = roads[id];
  const lead = id === "valley" || id === "depot";
  const finish = length - 19;
  for (const side of [-1,1]) {
    const salt = (roadIds.indexOf(id)+1)*347*side;
    let random = Math.floor(hash(start,salt,131)*4294967295);
    const rand = () => ((random = Math.imul(1664525,random)+1013904223)>>>0)/4294967296;
    let prior:number[] = [];
    for (let s=start; ; ) {
      const contact = roadAt(id,s,width*.5*side);
      const baseYaw = id === "valley" ? 0 : id === "depot" ? Math.PI : contact.yaw;
      const yaw = baseYaw + angle(contact.yaw-baseYaw) * Math.min(1,s*2);
      const dx = Math.cos(yaw), dz = Math.sin(yaw);
      const near = lead && s < (id === "valley" ? 102 : 106);
      const gallery = id === "valley" ? ease(33,51,s)*ease(219,196,s) : 0;
      const fade = (lead ? 1 : ease(18,26,s)) * ease(finish,finish-8,s);
      const step = near ? .053 + .073*rand() : id === "valley" ? .23+.26*rand() : .75+.65*rand();
      const field = (scale:number,offset:number) => noise(s/scale,salt+offset);
      const mass = .58 + .45*field(5.8,1) + .41*field(1.49,2);
      const damage = ease(-.52,.54,field(.54,21) + .53*field(.21,3));
      const strip = (.59 + .38*clamp(mass) + .16*damage) * (1-.16*gallery);
      const crest = .055 + .143*field(2.21,9) + .089*field(.49,11) + .081*damage;
      const deposit = (.127 + .173*clamp(mass) + .057*field(.32,14)) *
        fade * (1-.58*gallery) * (.61+.55*damage);
      const spread = Math.max(-.436,crest - strip*(.52+.12*field(.67,8)));
      const run = Math.min(1,Math.min(s,length-s)/24);
      const footing = (w:number) => run * lerp(bank(s,Math.min(w,.61),side),-.16,clamp((w-.61)/.82));
      const unit = Math.round(s*8192);
      const wet = .037 + .17*field(.98,13) + .196*gallery;
      const fold = near ? .8*field(.126,53)+.45*(hash(unit,salt,214)-.5) : .41*field(.51,53);
      function vertex(w:number,f:number,y:number,shade:number,slop:number) {
        const n = melt.length;
        const x = contact.x + side*dx*w + f*dz;
        const z = contact.z + side*dz*w - f*dx;
        positions.push(x,contact.y+y,z);
        const grime = clamp(slop);
        colours.push(shade*(.86+.09*grime),shade*(.936-.034*grime),shade*(1.04-.186*grime));
        melt.push(grime);
        uv.push((s+f)*.81,(side*w+y*.41)*1.17);
        return n;
      }
      const row:number[] = [];
      const cross:number[] = [], heights:number[] = [];
      function slice(w:number, scale:number, sink:number, tone:number, slop:number) {
        // Hash by actual station, including a common row at either end of
        // adjacent sections. A new section never opens a transverse seam.
        const j = row.length;
        const jitter = hash(unit,j,salt)-.5;
        const face = ease(0,3,j)*ease(8,5,j);
        w -= .067*face*fold;
        const f = jitter*(near?.031:.128) + scale*.054;
        const y = footing(w) + deposit*scale*(1+.31*jitter+.35*fold) + sink - (1-fade)*.076;
        const shade = (.74 + .41*hash(j,unit,salt+41)+face*fold*.26)*tone;
        row.push(vertex(w,f,y,shade,wet+slop+.29*jitter));
        cross.push(w); heights.push(y);
        if (prior.length && j) {
          const a=prior[j-1],b=prior[j],c=row[j-1],d=row[j];
          if(side>0) indices.push(a,b,c,c,b,d);
          else indices.push(a,c,b,c,d,b);
        }
      }
      slice(spread,0,-.054,.14,.9);
      slice(lerp(spread,crest,.157),.041,.004,.28,.96);
      slice(lerp(spread,crest,.43),.106+.062*damage,.002,.53,.74);
      slice(lerp(spread,crest,.572),.39 + .15*field(.22,47),.004,.61,.47);
      slice(lerp(spread,crest,.608),.56 - .07*damage,0,.39,.57);
      slice(lerp(spread,crest,.74),.88 + .14*field(.32,52),-.003,.71,.31);
      slice(crest,.99,-.008,.78,.15);
      slice(crest+strip*(.12+.058*field(.28,83)),.79+.19*field(.43,82),0,.69,.09);
      slice(crest+strip*.332,.41 + .26*field(.47,66),-.012,.67,.16);
      slice(crest+strip*.714,0,-.108,.46,.38);

      // Dislodged clods lean against the cut. Asymmetric clipped caps and
      // a separate, darker fracture face break up the longitudinal sweep.
      function block(at:number, radius:number, ground:number, dark:boolean) {
        const n = radius > .057 ? 6 : 4;
        const along = radius*(.66+.91*rand());
        const rise = radius*(.44+.79*rand());
        const phase = rand()*6.28, shear = radius*(rand()-.5);
        const shade = dark ? .18+.16*rand() : .51+.34*rand();
        const moisture = wet+(dark ? .83 : .19+.41*rand());
        const cap = vertex(at+shear*.52,along*.13,ground+rise,shade,moisture);
        const lower:number[] = [], upper:number[] = [];
        for (let i=0;i<n;i++) {
          const a = (i+.39*rand())*6.283/n + phase;
          const w = radius*Math.cos(a)*(.71+.44*rand());
          const f = side*along*Math.sin(a)*(.7+.48*rand());
          lower.push(vertex(at+w,f,ground-radius*.96,shade*.26,moisture+.21));
          upper.push(vertex(at+w*.81+shear*.37,f*.78,ground+rise*(.27+.55*rand()),shade*(.49+.5*rand()),moisture));
        }
        for(let i=0;i<n;i++) {
          const j=(i+1)%n;
          indices.push(lower[i],lower[j],upper[i],upper[i],lower[j],upper[j],upper[i],upper[j],cap);
        }
      }
      if (s < stop && fade>.4 && rand() < (near ? .693 : .098)*(1-.34*gallery)) {
        const i = Math.floor(1+rand()**.88*(row.length-3));
        const w = lerp(cross[i-1],cross[i],.74);
        const h = lerp(heights[i-1],heights[i],.74);
        const size = .022 + (.064+.047*damage)*rand()**1.5;
        block(w,size,h-size*.097,size < .067 && rand()<.15);
        if (near) {
          const count = 1 + Math.floor(3*rand());
          for(let k=0;k<count;++k) {
            const a = Math.max(-.405,spread + .35*rand()-.13);
            block(a,.008 + .032*rand()**1.4,footing(a),rand()<.37);
          }
        }
      }
      if(s>=stop) break;
      prior = row;
      s = Math.min(stop,s+step);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colours,3));
  geometry.setAttribute("melt",new T.Float32BufferAttribute(melt,1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry,material);
  mesh.name = "Wing cast · "+id+" "+Math.floor(start);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function windrows(scene:T.Scene,grit:T.Texture) {
  const material = saltMaterial(grit);
  for (const id of roadIds) {
    const end = roads[id].length - 19;
    const start = id === "valley" || id === "depot" ? 0 : 18;
    for (let s=start; s<end; ) {
      const next = Math.min(end,s+(s===0 ? 116 : 272));
      cast(scene,material,id,s,next);
      s = next;
    }
  }
}
