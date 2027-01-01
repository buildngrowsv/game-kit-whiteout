/** Val Serein survey. Metres, floor of the spillway is the datum.
 * Heading is clockwise from north (-Z). A positive lateral offset is right. */
export type RoadId = "valley" | "pass" | "lake" | "ridge" | "village" | "depot";
export type Point = { x:number; y:number; z:number };
export type Bearing = Point & { yaw:number };
type Survey = Bearing & {s:number};
type Road = { length:number; width:number; nodes:Survey[] };
type Leg = { a:Survey; b:Survey; dx:number; dz:number; den:number; id:RoadId };
export type Foot = Survey & { id:RoadId; distance:number; offset:number; width:number };
const legs:Leg[] = [];
const grid = new Map<number,Leg[]>();
const cell = 48;
export const clamp = (v:number, lo=0, hi=1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a:number,b:number,f:number) => a+(b-a)*f;
export const angle = (rad:number) => Math.atan2(Math.sin(rad),Math.cos(rad));
export const gap = (a:{x:number;z:number},b:{x:number;z:number}) => Math.hypot(a.x-b.x,a.z-b.z);
export const sites = {
  clinic:{x:2,y:21,z:-1250}, tram:{x:-145,y:1,z:-425}, crew:{x:-284,y:1,z:-851},
  slide:{x:20,y:11,z:-640}, home:{x:0,y:0,z:99}, relay:{x:365,y:80,z:-941}, lodge:{x:266,y:30,z:-421},
};
export type Site = keyof typeof sites;

function survey(id:RoadId,width:number,points:number[][]):Road {
  let length=0;
  const nodes:Survey[]=[];
  const at = (i:number) => points[clamp(i,0,points.length-1)];
  // Keep junction elevations flat over the width of the intersecting road.
  for (let i=1;i<points.length;++i) {
    const p=at(i-2), a=at(i-1), b=at(i), n=at(i+1);
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/3);
    for(let j=i===1?0:1;j<=count;++j) {
      const t=j/count;
      function cubic(k:number) {
        const m0 = i===1 && k===1 ? 0 : .5*(b[k]-p[k]);
        const m1 = i===points.length-1 && k===1 ? 0 : .5*(n[k]-a[k]);
        return a[k] + t*(m0+t*(3*(b[k]-a[k])-2*m0-m1 +t*(2*(a[k]-b[k])+m0+m1)));
      }
      const node={x:cubic(0),y:cubic(1),z:cubic(2),yaw:0,s:0};
      const prev=nodes[nodes.length-1];
      if(prev) {
        const dx=node.x-prev.x, dz=node.z-prev.z;
        length+=Math.hypot(dx,dz); node.s=length;
        legs.push({a:prev,b:node,dx,dz,den:1/(dx*dx+dz*dz),id});
      }
      nodes.push(node);
    }
  }
  nodes.forEach((v,i)=>{
    const a=nodes[i-1]||v,b=nodes[i+1]||v;
    v.yaw=Math.atan2(b.x-a.x,a.z-b.z);
  });
  return {length,width,nodes};
}
export const roads = {
  valley:survey("valley",10,[[0,0,0],[0,0,-33],[8,1,-72],[30,2,-121],[51,3,-170],[55,4,-224],[44,5,-290],[35,6,-340]]),
  pass:survey("pass",9,[[35,6,-340],[26,6,-420],[55,8,-520],[20,11,-640],[12,13,-720],[56,15,-864],[24,18,-980],[0,20,-1090]]),
  lake:survey("lake",8,[[35,6,-340],[-36,4,-400],[-145,1,-425],[-248,-3,-530],[-305,-4,-683],[-284,1,-851],[-194,10,-961],[-80,16,-1011],[0,20,-1090]]),
  ridge:survey("ridge",7,[[35,6,-340],[116,15,-393],[266,30,-421],[364,44,-543],[323,57,-682],[434,69,-814],[365,80,-941],[242,83,-896],[166,76,-769],[118,68,-824],[166,56,-1000],[148,40,-1150],[70,30,-1153],[0,20,-1090]]),
  village:survey("village",8,[[0,20,-1090],[-26,21,-1175],[2,21,-1250],[89,24,-1325],[55,24,-1445],[-96,25,-1454],[-156,23,-1330],[-116,21,-1197],[0,20,-1090]]),
  depot:survey("depot",10,[[0,0,0],[0,0,99],[36,1,188],[151,5,182],[182,6,64],[125,5,3],[62,2,38],[0,0,48]]),
};
export const roadIds = Object.keys(roads) as RoadId[];

export function roadAt(id:RoadId,metres:number,offsetRight=0):Bearing {
  const {nodes,length}=roads[id];
  const s=clamp(metres,0,length);
  let lo=0, hi=nodes.length-1;
  while(hi-lo>1) { const mid=(lo+hi)>>1; if(nodes[mid].s>s) hi=mid; else lo=mid; }
  const a=nodes[lo],b=nodes[hi],t=(s-a.s)/(b.s-a.s);
  const yaw=a.yaw+angle(b.yaw-a.yaw)*t;
  return {x:lerp(a.x,b.x,t)+Math.cos(yaw)*offsetRight,y:lerp(a.y,b.y,t),
    z:lerp(a.z,b.z,t)+Math.sin(yaw)*offsetRight,yaw};
}

function candidates(x:number,z:number):Leg[] {
  const u=Math.floor(x/cell),v=Math.floor(z/cell),key=u*65536+v;
  const hit=grid.get(key);
  if(hit) return hit;
  const cx=(u+.5)*cell, cz=(v+.5)*cell;
  let best=Infinity;
  for (const {a} of legs) {
    const d=(a.x-cx)**2+(a.z-cz)**2;
    if(d<best) best=d;
  }
  // Any nearest segment must begin within two cell radii and one leg of the closest node.
  const limit=(Math.sqrt(best)+cell*Math.SQRT2+6)**2;
  const group=legs.filter(({a})=>(a.x-cx)**2+(a.z-cz)**2<=limit);
  if(Math.abs(u)<18 && v>-40 && v<13) grid.set(key,group);
  return group;
}

export function nearestRoad(x:number,z:number):Foot {
  let best=Infinity, pick=legs[0], f=0;
  for(const leg of candidates(x,z)) {
    const a=x-leg.a.x,b=z-leg.a.z;
    const t=clamp((a*leg.dx+b*leg.dz)*leg.den);
    const d=(a-leg.dx*t)**2+(b-leg.dz*t)**2;
    if(d<best) { best=d; pick=leg; f=t; }
  }
  const {a,b,id}=pick;
  const px=lerp(a.x,b.x,f), pz=lerp(a.z,b.z,f), yaw=a.yaw+angle(b.yaw-a.yaw)*f;
  return {x:px,y:lerp(a.y,b.y,f),z:pz,yaw,id,s:lerp(a.s,b.s,f),offset:(x-px)*Math.cos(yaw)+(z-pz)*Math.sin(yaw),
    distance:Math.sqrt(best),width:roads[id].width};
}
export function inGallery(r:Foot) {
  return r.id==="valley" && r.s>=42 && r.s<210 && r.distance<5.9;
}
