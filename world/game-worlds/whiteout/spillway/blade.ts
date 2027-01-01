import { angle, clamp, roadAt, type Bearing } from "../district";
import { Foundry, type Circle, type Point, gold, lamp, mix, oval, red, rubber, seeds, snow, steel, white } from "./foundry";

type Contact = Circle & {vehicle:"returnPlough";vx:number;vz:number};
export type ReturnPlough = Bearing & {
  speed:number; travel:number; pitch:number; steer:number;
  blade:Bearing; inside:Bearing; outside:Bearing; halfWidth:number; colliders:Contact[];
};

/** Right-hand discharge: the wing on the driver's left leads into the cut.
 * Blade coordinates use the cutting edge, at the midpoint of the lower strip. */
export const wing=2.22, setback=4.147, sweep=.228;
const start=38, cruise=6.9, park=start+151, braking=23;
const brakeTime=(park-braking)/cruise, brakeLength=2*braking/cruise;
function ease(from:number,to:number,d:number) {
  const t=clamp((d-from)/(to-from));
  return t*t*(3-2*t);
}
function lane(d:number) {
  // First shear the centre ridge, then settle toward the outside as the valley
  // meets the yard. The stationary hatch stays clear of the inside guide pole.
  const right=1.066+1.49*ease(20.2,35.9,d)-.74*ease(39,52,d)+1.84*ease(park-25,park-3,d);
  return d<start?roadAt("valley",start-d,-right):roadAt("depot",d-start,right);
}
function advance(p:Bearing,forward:number,right:number):Bearing {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return {x:p.x+s*forward+c*right,z:p.z-c*forward+s*right,y:p.y,yaw:p.yaw};
}
export function cuttingFrame(time:number) {
  const brakingFor=clamp(time-brakeTime,0,brakeLength);
  const travel=Math.min(brakeTime,time)*cruise+cruise*brakingFor*(1-.5*brakingFor/brakeLength);
  const speed=cruise*(1-brakingFor/brakeLength);
  // Average about the wheelbase, so section boundaries do not yaw the blade.
  const p=lane(travel),fore=lane(travel+2),aft=lane(travel-2);
  const yaw=Math.atan2(fore.x-aft.x,aft.z-fore.z);
  const turn=angle(Math.atan2(fore.x-p.x,p.z-fore.z)-Math.atan2(p.x-aft.x,aft.z-p.z))*.5;
  const pitch=Math.atan2(fore.y-aft.y,4);
  const base={...p,yaw};
  const blade=advance(base,setback,0);
  blade.y+=Math.sin(pitch)*setback;
  blade.yaw+=sweep;
  const inside=advance(blade,0,-wing),outside=advance(blade,0,wing);
  const vx=(fore.x-aft.x)*speed*.25,vz=(fore.z-aft.z)*speed*.25;
  return {base,pitch,turn,speed,travel,blade,inside,outside,vx,vz};
}

let parked:ReturnPlough|undefined;
export function returningPlough(time:number,plough:number,legacy?:boolean):ReturnPlough|null {
  // Early edition-one saves have the old outbound rig at 39m. Never spawn a
  // second plough across it or across the driver during an existing encounter.
  if(legacy??(plough<Math.min(107+time*5.94,557))) return null;
  if(time>=brakeTime+brakeLength&&parked) return parked;
  const {base,pitch,turn,speed,travel,blade,inside,outside,vx,vz}=cuttingFrame(time);
  const colliders:Contact[]=[];
  function add(at:Bearing,r:number) {
    const omega=speed*turn;
    colliders.push({x:at.x,z:at.z,r,vehicle:"returnPlough",vx:vx-omega*(at.z-base.z),vz:vz+omega*(at.x-base.x)});
  }
  for(const f of [-1.98,-1,.01,1.01,1.97]) add(advance(base,f,0),1.243);
  add(advance(base,2.946,0),.813);
  // Eight narrow contacts span the swept edge. A single broad radius here
  // would arrest a close but clean pass well in front of the blade.
  for(let i=0;i<8;i++) add(advance(blade,-.26,(-1+2*i/7)*(wing-.317)),.317);
  const pose={...base,pitch,steer:clamp(Math.atan(3.59*turn),-.39,.39),speed,travel,
    halfWidth:wing,blade,inside,outside,colliders};
  if(speed===0) parked=pose;
  return pose;
}

const iron=0x222529, chrome=0xbfc0ae, orange=0xe8640f, brass=0xc59754, oxide=0x633d30;
const heat=0xf7bd30, black=0x171a1e;

/** Raked cutting edge with an asymmetric spiral mouldboard. The discharge
 * wing curls out higher than the near end, so powder rolls toward the verge. */
export function alpineBlade(g:Foundry) {
  const random=seeds(91285);
  const lip=(x:number,t:number,d=0):Point=>{
    const flare=(x+wing)/(2*wing);
    const h=1.219+.11*flare+.22*flare**4;
    const arc=4*t*(1-t);
    return [x,.022+t*h,.459*arc+t*.119-.122*t*t*flare+d];
  };
  // Eight welded sections with a recessed seam. A separate folded reverse skin
  // and end returns keep the concavity intact in a low orbit behind the cab.
  const rows=15;
  for(let j=0;j<8;j++) {
    const x=wing*(j/4-1),xx=x+wing/4;
    const paint=[0x303337,0x282c31,0x35383a,0x2a3034][j%4];
    for(let i=0;i<rows;i++) {
      const t=i/rows,v=(i+1)/rows;
      const tint=i<2?0x5e6264:i===2?0x45494b:paint;
      g.face(lip(x,t),lip(xx,t),lip(xx,v),lip(x,v),tint,.82+.19*random());
      g.face(lip(x,t,.058),lip(xx,t,.058),lip(xx,v,.058),lip(x,v,.058),i<2?steel:0xa14418);
      if(j===0||j===7) {
        const m=j===0?x:xx;
        g.face(lip(m,t),lip(m,t,.058),lip(m,v,.058),lip(m,v),rust(i));
      }
      if(j!==0) g.face(lip(x,t,-.004),lip(x+.01,t,-.004),lip(x+.01,v,-.004),lip(x,v,-.004),iron);
      if(j===0||j===7) {
        // The black and yellow markings turn all the way around the scoop.
        const m=j===0?-wing:wing, f=j===0?1:-1;
        const end=(k:number,w:number)=>lip(m+f*w,k,-.009);
        g.face(end(t,.01),end(t,.422),end(v,.422),end(v,.01),black);
        const stripe=(k:number,w:number)=>lip(m+f*w,k,-.016);
        if(i>1&&i<14) {
          const off=i%4;
          const a=off===0?.01:off===1?.01:off===2?.12:.269;
          const b=off===0?.12:off===1?.269:off===2?.422:.422;
          const c=off===0?.269:off===1?.422:off===2?.422:.422;
          const d=off===0?.01:off===1?.12:off===2?.269:.419;
          g.face(stripe(t,a),stripe(t,b),stripe(v,c),stripe(v,d),heat);
        }
      }
    }
    g.face(lip(x,0,-.026),lip(xx,0,-.026),lip(xx,0,.06),lip(x,0,.06),chrome);
    g.face(lip(x,0,-.026),lip(xx,0,-.026),lip(xx,.039,.032),lip(x,.039,.032),0x8c887f);
    for(const t of [.111,.872]) {
      for(const xx of [x+.083,x+.454]) {
        g.tube(lip(xx,t,-.011),lip(xx,t,-.041),.023,iron,8);
        g.tube(lip(xx,t,-.04),lip(xx,t,-.051),.015,chrome,6);
      }
    }
    // Replaceable rubber cap and a bright line of exposed rolled metal.
    g.tube(lip(x,1),lip(xx,1),.064,black,10);
    g.tube(lip(x,1,-.046),lip(xx,1,-.046),.026,0xca531f,7);
    g.tube(lip(x,.966,-.02),lip(xx,.966,-.02),.011,chrome,5);
    // Flakes worn through the coating. Scrapes follow the cast, not welded courses.
    for(let i=0;i<31;i++) {
      const p=x+random()*.414,t=.036+random()**2*.886;
      const w=random()**3*.21+.013, h=random()*.011+.001;
      const r=lip(p,t,-.007);
      const e=lip(Math.min(wing,p+w),t+h,-.009);
      g.face(r,e,lip(p+w*.42,t+h*1.33,-.009),null,random()>.45?0x797e81:oxide);
    }
    for(let k=0;k<9;k++) {
      const a=x+random()*.521,t=.982+random()*.045;
      const [u,y,z]=lip(a,t,-.036);
      const w=.027+random()*.098,h=.018+random()**2*.041;
      g.solid(oval(u,y-.005,z,w,.106,.012),oval(u+.003,y+h,z,w*.81,.079,.009),0xbdcad0);
    }
  }
  function rust(i:number){return i%3===0?0x996043:0x777677;}
  // Back ribs taper to the cutting shoe. A brass hinge eye is visible between
  // both front-frame brackets, with polished cylinders and slack pressure hoses.
  for(const x of [-2.19,-1.63,-1.08,-.54,0,.54,1.08,1.63,2.19]) {
    const spine=(t:number):Point=>{
      const p=lip(x,t,.07);
      p[2]+=.21*Math.sin(Math.PI*t);
      return p;
    };
    for(let i=0;i<10;i++) {
      const a=i*.1,b=(i+1)*.1;
      g.face(lip(x,a,.055),lip(x,b,.055),spine(b),spine(a),oxide);
      g.tube(spine(a),spine(b),.024,orange,5);
    }
  }
  g.tube([-1.92,.651,.69],[1.92,.651,.69],.067,iron,9);
  for(const side of [-1,1]) {
    const shaft=[side*2.154,.627,.722] as Point, tip=[side*2.201,2.003,.527] as Point;
    g.tube(shaft,tip,.025,0xc8481d,6);
    for(const t of [.56,.76,.955]) g.tube(mix(shaft,tip,t-.078),mix(shaft,tip,t),.028,0xffdfac,6);
    g.tube(tip,[tip[0],tip[1]+.092,tip[2]-.013],.046,gold,8);
    const yoke:Point=[side*.882,.658,.693];
    const socket=(x:number,y:number,z:number):Point=>{
      const c=Math.cos(sweep),s=Math.sin(sweep);
      return [x*c+(z+setback)*s,y,(z+setback)*c-x*s];
    };
    const ram=socket(.42*side,.91,-2.945);
    const post=socket(.594*side,.637,-2.711);
    g.tube(yoke,post,.081,iron,8);
    g.tube(yoke,ram,.042,chrome,10);
    g.tube(mix(yoke,ram,.376),ram,.074,orange,10);
    g.tube(mix(yoke,ram,.341),mix(yoke,ram,.427),.086,rubber,10);
    g.tube([yoke[0]-.122,yoke[1],yoke[2]],[yoke[0]+.122,yoke[1],yoke[2]],.083,brass,9);
    for(let j=0;j<2;j++) {
      const line=(a:number):Point=>{
        const p=mix(yoke,ram,a);
        p[1]+=.072+j*.046+Math.sin(a*Math.PI)*.123;
        p[0]+=Math.sin(a*Math.PI)*.074*side;
        return p;
      };
      for(let i=0;i<6;i++)g.tube(line(i/6),line((i+1)/6),.014,rubber,5);
    }
    g.tube([side*1.615,.303,.459],[side*1.615,.092,.659],.042,iron,7);
    g.tube([side*1.615,.049,.659],[side*1.615,.096,.659],.136,steel,10);
  }
}

/** Road-service bonnet and lamps, above the cutting line of the working blade. */
export function alpineCab(g:Foundry) {
  const rng=seeds(19871201);
  const shield=(x:number,t:number,d=0):Point=>[x,1.491+.553*t,-3.19+.156*t+d];
  for(const sign of [-1,1]) {
    const hood=(u:number,v:number,d=0)=>shield(u*sign,v,d);
    g.face(hood(0,0),hood(.894,0),hood(.822,1),hood(0,1),0xd32f16);
    g.face(hood(.894,0),hood(1.11,.06,.203),hood(1.001,.79,.264),hood(.822,1),orange);
    g.face(hood(0,1),hood(.822,1),[sign*.885,1.967,-2.537],[0,1.967,-2.537],0xde5018);
    for(const x of [.008,.427]) {
      g.face(hood(x,.012,-.007),hood(x+.196,.012,-.007),hood(x+.411,.994,-.007),
        hood(x+.214,.994,-.007),0xffecd5);
    }
    g.tube(hood(.887,.009,-.014),hood(.822,1,-.014),.023,chrome,6);
    g.tube(hood(.007,.996,-.017),hood(.822,.996,-.017),.013,chrome,5);
    for(let i=0;i<16;i++) {
      const [x,y,z]=hood(.042+i*.049,.98,.025);
      const h=.015+rng()**3*.042;
      g.solid(oval(x,y,z,.084,.092,.014),oval(x,y+h,z+.01,.078,.07,.016),0xc2c6ca);
    }
    g.tube(hood(.002,.022,-.009),hood(.871,.022,-.009),.017,iron,6);
    // Salt collects on the retaining rail, rust washes down from the screws.
    for(const x of [.146,.687]) for(const v of [.079,.914]) {
      const u=x+.063*v;
      g.face(hood(u-.041,v,-.012),hood(u+.033,v,-.012),hood(u+.023,v*.64,-.012),
        hood(u-.009,v*.54,-.012),0x98421a);
      g.tube(hood(u,v,-.013),hood(u,v,-.026),.031,oxide,8);
      g.tube(hood(u,v,-.025),hood(u,v,-.044),.021,0xa7a59e,6);
    }
    for(const v of [.049,.958]) for(let j=0;j<17;j++) {
      const x=.014+j*.0475,h=.009+.044*rng()**2;
      g.face(hood(x,v,-.014),hood(x+.048,v,-.014),hood(x+.044,v+h,-.014),
        hood(x+.009,v+.006,-.014),rng()>.58?0xc8b59f:0x7f4826);
    }
    for(let j=0;j<72;j++) {
      const x=rng()*.764,t=rng()**2*.958;
      g.face(hood(x,t,-.011),hood(x+rng()*.058,t-.005,-.011),
        hood(x+.017,t+rng()*.033,-.011),null,rng()>.4?oxide:0xb7b2a4);
    }
    // Raised main lamps and coiled protective framing.
    g.tube([sign*.971,1.284,-3.039],[sign*.971,1.284,-3.129],.164,black,14);
    g.tube([sign*.971,1.284,-3.129],[sign*.971,1.284,-3.169],.141,chrome,14);
    g.tube([sign*.971,1.284,-3.169],[sign*.971,1.284,-3.201],.114,gold,14,.096);
    g.box(sign*.98,1.683,-3.002,.281,.248,.201,rubber);
    g.tube([sign*.989,1.688,-3.102],[sign*.989,1.688,-3.139],.114,chrome,12);
    g.tube([sign*.989,1.688,-3.14],[sign*.989,1.688,-3.159],.092,white,14);
    g.glow(sign*.989,1.688,-3.19,0xffb761,.38);
    g.tube([sign*1.172,.804,-3.125],[sign*1.172,1.586,-3.111],.034,iron,7);
    for(let i=-1;i<=1;i++) {
      const x=sign*.989+i*.061;
      g.tube([x,1.597,-3.165],[x,1.772,-3.165],.006,steel,4);
    }
    // Broad fender lips, visor, amber roof luminaires and rack.
    g.tube([sign*1.126,1.839,-2.867],[sign*1.125,1.847,-2.376],.04,orange,6);
    g.tube([sign*.949,2.815,-2.261],[sign*.853,2.779,-2.497],.038,rubber,6);
    g.box(sign*.944,2.973,-2.188,.183,.081,.135,black);
    g.box(sign*.944,2.977,-2.262,.134,.056,.035,gold);
    g.tube([sign*.843,3.117,-1.551],[sign*.843,3.119,-.556],.042,steel,7);
    for(const h of [3.181,3.245,3.306]) g.tube([sign*.86,h,-1.5],[sign*.86,h+.018,-1.5],.145,0xf88012,12);
    g.tube([sign*.583,3.136,-1.545],[sign*.583,3.203,-1.545],.059,rubber,7);
    g.tube([sign*.583,3.215,-1.489],[sign*.583,3.215,-1.636],.094,steel,10);
    g.tube([sign*.583,3.215,-1.638],[sign*.583,3.215,-1.667],.076,gold,10);
    g.glow(sign*.86,3.297,-1.638,0xff841e,.87);
    g.glow(sign*.583,3.215,-1.68,0xffec96,.17);
  }
  // Inset intake mesh with alternating dull and polished strips.
  g.box(0,1.293,-3.06,1.579,.397,.134,black);
  for(let i=-15;i<=15;i++)g.box(i*.049,1.299,-3.133,.012,.351,.018,steel);
  for(let i=0;i<4;i++)g.box(0,1.15+i*.096,-3.151,1.496,.021,.022,0x8d867c);
  g.box(0,1.091,-3.124,1.603,.053,.057,chrome);
  g.tube([-.86,3.143,-1.545],[.86,3.143,-1.545],.041,steel,8);
  g.box(0,3.133,-.857,.774,.169,.461,steel);
  g.box(0,3.227,-.852,.684,.069,.447,snow);
  g.box(0,2.809,-2.377,1.792,.069,.222,orange);
  g.box(0,2.773,-2.455,1.806,.02,.113,rubber);
  g.box(0,2.775,-2.517,1.821,.019,.019,chrome);
  for(let i=-2;i<=2;i++)g.box(i*.253,2.948,-2.342,.138,.064,.046,i%2===0?gold:lamp(0xffd885));
  g.box(0,2.18,3.079,.74,.154,.068,red);
}

/** Salt bin cover, staggered tie-downs, hydraulic supply and an inspection
 * ladder. Busy silhouette detail here is exposed for a beat in the pass. */
export function winterBin(g:Foundry) {
  const random=seeds(3018728);
  const tarp=0x3b4842;
  const cover=(i:number,j:number):Point=> {
    const u=i/12,v=j/14, x=(u-.5)*2.229, z=.011+v*2.704;
    const peak=Math.min(1,4*Math.min(u,1-u,v,1-v));
    const y=2.654+.21*peak+.037*Math.sin(9*u+23*v)+.017*Math.sin(13*u-47*v);
    return [x,y,z];
  };
  for(let j=0;j<14;j++)for(let i=0;i<12;i++) {
    const light=random();
    g.face(cover(i,j),cover(i+1,j),cover(i+1,j+1),cover(i,j+1),
      light<.19&&i<2?tarp:0xc6d1da,.68+.36*light);
  }
  for(const s of [-1,1]) {
    const panel=(y:number,z:number,d=.012):Point=>[s*(.625+.58*(y-1.16)/1.27+d),y,z];
    g.tube([1.196*s,2.577,.017],[1.196*s,2.577,2.809],.044,tarp,7);
    g.tube([1.226*s,2.35,.047],[1.226*s,2.35,2.707],.021,steel,6);
    for(let i=0;i<26;i++) {
      const z=.018+i*.102;
      const h=random()**3*.096+.023;
      g.solid(oval(s*1.186,2.574,z,.137,.148,.024),oval(s*1.173,2.6+h,z,.108,.134,.032),0xb2c0d0);
      if(random()<.29)g.tube([1.239*s,2.608,z],[1.24*s,2.381-h,z+.035],.033,0xc8d6d9,5,.002);
    }
    for(let j=0;j<4;j++) {
      const z=.352+j*.66;
      g.tube([s*1.091,2.726,z-.04],[s*1.248,2.481,z],.025,rubber,5);
      g.tube([s*1.248,2.481,z],panel(1.462,z,.036),.018,rubber,5);
      g.box(s*1.205,2.29,z,.058,.112,.091,brass);
      for(const y of [1.574,2.161]) {
        g.tube(panel(y,z-.181),panel(y,z+.181),.016,oxide,5);
        for(const p of [z-.146,z+.146]) {
          g.tube(panel(y,p),panel(y,p,.044),.039,oxide,8);
          g.tube(panel(y,p,.044),panel(y,p,.055),.024,0xa3917e,6);
          // Fine oxide fans spread beneath the washers on the sloping wall.
          for(let k=0;k<4;k++) {
            const q=p+(random()-.5)*.064;
            const h=y-.057-.265*random()**2;
            g.face(panel(y,q,.009),panel(y,q+.018,.009),panel(h,q-.018,.009),null,
              k%2?0x88401b:0x824c2c);
          }
        }
      }
      for(let k=0;k<17;k++) {
        const p=z-.262+.0297*k;
        const h=2.337-random()**2*.254;
        g.face(panel(2.424,p,.005),panel(2.424,p+.034,.005),panel(h,p+.019,.005),
          panel(h+.017,p-.011,.005),k%3===1?0x9d4d1b:0xae581c);
      }
      // Two worn lifting rails and the zinc patch beneath a replacement pin.
      if(j===2) {
        g.face(panel(1.694,z+.055),panel(1.694,z+.251),panel(2.074,z+.251),panel(2.074,z+.055),0x92796c);
        g.face(panel(1.725,z+.067,.016),panel(1.719,z+.233,.016),panel(2.064,z+.237,.016),
          panel(2.059,z+.067,.016),0xbb531e);
        for(const h of [1.741,2.04])for(const p of [z+.082,z+.219]) {
          g.tube(panel(h,p,.017),panel(h,p,.036),.015,chrome,6);
        }
      }
      for(let k=0;k<56;k++) {
        const h=1.459+random()**2*.854;
        const p=z-.224+random()*.437;
        const mark=.011+.161*random()**4;
        g.face(panel(h,p,.027),panel(h+mark,p+.006,.027),panel(h+mark*.18,p+.023,.027),null,
          random()>.47?0x794224:0xb3a197);
      }
    }
    // Ribbed fenders retain a narrow crust behind the leading wheels.
    for(let k=0;k<57;k++){
      const z=.444+k*.043,r=.01+.082*random()**2;
      g.face([s*1.254,1.414,z],[s*1.263,1.414,z+.058],
        [s*1.261,1.423-r,z+.064],[s*1.256,1.413-.36*r,z-.019],random()<.35?0x938d86:0xb8c0c8);
    }
    g.tube([s*.96,.619,-.317],[s*.96,.619,.356],.208,0x606666,12);
    for(const z of [-.211,.209])g.tube([s*.96,.619,z],[s*.96,.619,z+.061],.219,rubber,10);
    g.tube([s*1.021,.601,-.262],[s*1.145,.642,-.262],.062,chrome,8);
    for(const z of [.067,.302]){
      g.tube([s*1.162,.784,z],[s*1.162,2.571,z],.024,steel,6);
    }
    for(let i=0;i<6;i++) g.tube([s*1.166,.868+i*.301,.044],[s*1.166,.868+i*.301,.323],.025,rimColour,6);
    // Wrap the rear warning board around its return, with a marker and
    // pressed steel hinge visible while the truck clears the driver's door.
    const cap=(h:number,z:number):Point=>[s*1.211,h,z];
    g.face(cap(1.534,2.867),cap(1.531,3.022),cap(1.942,3.022),cap(1.948,2.867),0x812e1d);
    g.tube([s*1.213,1.504,2.887],[s*1.213,1.972,2.887],.017,steel,6);
    g.tube([s*1.186,1.983,2.856],[s*1.186,1.983,3.024],.028,rimColour,6);
    g.box(s*1.218,1.689,2.967,.027,.156,.098,rubber);
    g.box(s*1.233,1.696,2.967,.019,.104,.078,lamp(0xdf4519));
  }
}
const rimColour=0x97958a;
