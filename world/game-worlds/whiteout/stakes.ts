import * as T from "three";
import { roadAt, roadIds, roads, clamp, type RoadId } from "./district";
import type { Shift } from "./shift";

function wand() {
  // A spring-mounted glass-fibre wand. The raised reflector sleeves,
  // recessed seams, foot ferrule and chamfered cap share one lathe.
  const profile=[
    [0,.067,0x392b21],[.122,.064,0x4e433a],[.148,.069,0x373636],[.174,.069,0x454241],
    [.182,.052,0x8b8376],[.431,.048,0xbab7b0],[.619,.046,0xeee6d7],
    [.623,.048,0x872213],[.654,.048,0xbb2a12],[.916,.044,0xdb260c],[.931,.044,0x902312],
    [.936,.042,0xe6d7c1],[1.178,.039,0xe9ede7],[1.186,.042,0xc6b7a2],
    [1.19,.042,0x962008],[1.316,.04,0xed3718],[1.328,.039,0x822313],
    [1.331,.042,0x272628],[1.38,.042,0x151815],[1.4,.036,0x393434],[1.405,.002,0x242221],
  ];
  const points:number[]=[],tints:number[]=[],uv:number[]=[],indices:number[]=[];
  const facets=10;
  profile.forEach(([h,r,tone],j)=>{
    const colour=new T.Color(tone);
    for(let i=0;i<=facets;i++){
      const angle=i*Math.PI*2/facets;
      const k=points.length/3;
      const raised=r+(i%2?.0008:0);
      points.push(Math.sin(angle)*raised,h,Math.cos(angle)*raised);
      uv.push(i/facets,h);tints.push(colour.r,colour.g,colour.b);
      if(i&&j) indices.push(k-1,k-facets-2,k,k,k-facets-2,k-facets-1);
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(tints,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

type Stub={x:number;y:number;z:number;yaw:number;lean:number;bend:number;rate:number;axis:T.Vector3};
const up=new T.Vector3(0,1,0);
export function delineators(scene:T.Scene,steel:T.Texture,sections:readonly [RoadId,number,number,number][]) {
  const stubs:Stub[]=[];
  for(const id of roadIds) for(let s=15;s<roads[id].length-13;s+=id==="ridge"?15:24) {
    if(id==="valley"&&s>41&&s<224) continue;
    for(const sign of [-1,1]) {
      if(sections.some(([road,start,end,side])=>road===id&&side===sign&&s>=start&&s<=end)) continue;
      const edge=roads[id].width*.5+1.03;
      const p=roadAt(id,s,edge*sign);
      stubs.push({...p,y:p.y-.08,lean:sign*(.085+.048*Math.sin(s*.138)),bend:0,rate:0,axis:new T.Vector3()});
    }
  }
  const mat=new T.MeshStandardMaterial({roughness:.49,metalness:.06,bumpMap:steel,bumpScale:.005,vertexColors:true});
  const poles=new T.InstancedMesh(wand(),mat,stubs.length);
  poles.name="Serein • flexible snow depth wands";
  poles.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const stem=new T.Object3D(),rotation=new T.Quaternion(),heading=new T.Vector3();
  function pose(stub:Stub,i:number) {
    stem.position.set(stub.x,stub.y,stub.z);
    stem.rotation.set(0,-stub.yaw,stub.lean,"YXZ");
    if(stub.bend) stem.quaternion.premultiply(rotation.setFromAxisAngle(stub.axis,stub.bend));
    stem.updateMatrix();poles.setMatrixAt(i,stem.matrix);
  }
  stubs.forEach(pose);
  poles.castShadow=poles.receiveShadow=true;
  scene.add(poles);
  return ({car}:Shift,dt:number)=>{
    const p=car.position,fx=-Math.sin(car.yaw),fz=-Math.cos(car.yaw);
    const speed=car.velocity.length();
    let dirty=false;
    for(let i=0;i<stubs.length;i++){
      const stem=stubs[i];
      const dx=stem.x-p.x,dz=stem.z-p.z;
      if(!stem.bend&&!stem.rate&&dx*dx+dz*dz>10) continue;
      const along=dx*fx+dz*fz,lateral=dx*fz-dz*fx;
      const margin=Math.min(2.052-Math.abs(along),.964-Math.abs(lateral));
      const under=margin>-.19&&Math.abs(p.y-stem.y)<1.35;
      if(under){
        if(stem.bend<.24){
          heading.set(car.velocity.x,0,car.velocity.z);
          if(heading.lengthSq()<.02) heading.set(dx,0,dz);
          if(heading.lengthSq()<.01) heading.set(fx,0,fz);
          stem.axis.crossVectors(up,heading.normalize());
        }
        // The standing stake touches the bumper in front of the hub.
        // Bend out before it reaches the windscreen at maximum speed.
        const pressure=clamp((margin+.19+speed*dt)/.206);
        stem.bend=Math.max(stem.bend,1.556*pressure);
        stem.rate=0;
      }else if(stem.bend||stem.rate) {
        stem.rate+=(-78*stem.bend-5.8*stem.rate)*dt;
        stem.bend+=stem.rate*dt;
        if(Math.abs(stem.rate)+Math.abs(stem.bend)<.006)stem.rate=stem.bend=0;
      } else continue;
      pose(stem,i);dirty=true;
    }
    if(dirty) poles.instanceMatrix.needsUpdate=true;
  };
}
