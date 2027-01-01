import * as THREE from "three";
import { body, crew, fleetPaint, tyre, windscreen } from "./coachwork";
import { bladeThrow, cuttingRoll, ploughWake, settlingMist } from "./vapour";
import { alpineBlade, alpineCab, returningPlough, setback, sweep, winterBin } from "./blade";
export { returningPlough, type ReturnPlough } from "./blade";
import { nearestRoad, roadAt, roads, type Bearing, clamp } from "../district";
import { cellStorm, roadSnow } from "../surface";
import { Foundry, type Point, type Circle, type Palette, rubber, steel, snow, gold, lamp, red, white, oval } from "./foundry";

const ochre=0xee8417, reflector=0xffecb0, rim=0x8b9496;
const truckLane=1.7;
const wheelHeight=0.584;

function chev(g: Foundry, y:number, z:number, span:number, count:number, height:number) {
  const d=span/count;
  for(let i=0;i<count;i++) {
    const x=-span*0.5+d*i;
    g.face([x,y,z],[x+d*0.43,y,z],[x+d,y+height,z],[x+d*0.57,y+height,z],reflector);
  }
}

function beacon(g: Foundry, x:number,y:number,z:number) {
  g.tube([x,y,z],[x,y+0.09,z],0.17,rubber,10);
  g.tube([x,y+0.09,z],[x,y+0.29,z],0.14,gold,12,0.126);
  g.tube([x,y+0.29,z],[x,y+0.33,z],0.126,lamp(0xff7816),12,0.065);
}

function spreader(g: Foundry, returning=false) {
  const ochre=returning?0xf96a12:0xee8417;
  // The hood slopes to the grille, with the cab set back behind the front axle.
  g.box(0,0.74,0,1.6,0.41,5.84,steel);
  body(g,-3.01,-.321,[-1.96],wheelHeight,.728,1.87,1.146,ochre);
  body(g,.39,2.935,[1.03,2.29],wheelHeight,.842,1.402,1.174,steel,true);
  const sill=oval(0,1.867,-1.42,2.28,2.19,.16);
  windscreen(g,sill,oval(0,2.85,-1.29,2.13,1.93,.19),true);
  g.cap(sill,rubber);
  g.box(0,1.946,-2.265,2.13,.172,.418,steel);
  g.box(0,2.042,-2.183,2.011,.065,.311,rubber);
  g.box(-.648,2.117,-2.08,.464,.145,.159,0x1e282d);
  for(let i=0;i<4;i++) g.box(-.79+i*.072,2.13,-1.998,.043,.019,.009,i?gold:red);
  g.box(0,2.788,-1.314,2.037,.062,1.739,0x1b242b);
  g.box(0,2.743,-1.159,.312,.043,.191,lamp(0xffcf93));
  crew(g,2.433,-1.383,.688,true,true);
  crew(g,2.397,-1.274,.664,false,true);
  g.solid(oval(0,2.81,-1.3,2.27,2.07,0.18),oval(0,3.03,-1.3,2.23,2.02,0.18),ochre);
  g.solid(oval(0,3.02,-1.3,2.2,1.96,0.15),oval(0,3.09,-1.3,2.03,1.82,0.22),snow);
  if(returning) alpineCab(g);
  else {
    g.box(0,1.46,-2.997,1.54,0.63,0.09,rubber);
    for(let i=0;i<5;i++) g.box(0,1.24+0.11*i,-3.049,1.46,0.032,0.034,rim);
    g.box(0,1.89,-2.78,2.06,0.1,0.34,snow);
  }
  g.box(0,0.91,-2.98,2.39,0.28,0.21,steel);
  g.tube([0,1.86,-2.541],[0,2.84,-2.28],0.047,ochre,5);
  for (const a of [-1,1]) {
    g.tube([a*0.95,1.87,-2.45],[a*0.9,2.84,-2.21],0.085,ochre,5);
    g.tube([a*1.02,1.87,-0.44],[a*0.97,2.84,-0.4],0.092,ochre,5);
    if(!returning) {
      g.tube([a*0.24,1.92,-2.541],[a*0.69,2.17,-2.48],0.022,rubber,4);
      g.tube([a*0.33,2,-2.548],[a*0.95,2.28,-2.453],0.019,rubber,4);
    }
    // Door panels, split quarter-light, a rain gutter and a folding mirror stay.
    g.tube([a*1.143,1.872,-2.046],[a*1.067,2.828,-1.883],.029,rubber,6);
    g.tube([a*1.126,1.862,-.57],[a*1.061,2.829,-.532],.06,ochre,6);
    g.tube([a*1.142,2.821,-2.166],[a*1.142,2.821,-.407],.027,steel,5);
    g.tube([a*1.147,1.84,-2.385],[a*1.147,1.84,-.514],.028,rubber,5);
    g.tube([a*1.114,1.996,-2.232],[a*1.409,2.164,-2.073],.027,steel,5);
    g.box(a*1.149,1.651,-1.617,.021,.095,2.303,reflector);
    g.box(a*1.149,1.575,-1.617,.023,.023,2.303,0xd03617);
    g.box(a*1.149,1.181,-.596,.014,1.322,.017,0x733414);
    g.box(a*1.149,1.575,-2.342,.012,.521,.013,0x772e13);
    g.box(a*1.153,1.251,-1.012,.029,.023,.834,0x923814);
    g.box(a*1.171,1.433,-.822,.054,.091,.308,rubber);
    g.box(a*1.198,1.446,-.823,.03,.031,.255,rim);
    for(let k=0;k<7;k++) {
      g.box(a*1.148,1.482,-2.82+k*.06,.017,.121,.024,rubber);
      g.box(a*1.157,1.482,-2.807+k*.06,.019,.122,.012,0xb86719);
    }
    for(let k=0;k<11;k++) g.tube([a*1.139,1.762,-2.762+k*.215],[a*1.166,1.762,-2.762+k*.215],.014,rim,6);
    g.box(a*1.153,1.227,-2.783,.058,.122,.18,steel);
    g.box(a*1.187,1.227,-2.783,.021,.086,.135,gold);
    for(const size of [.218,.657]) {
      const path=(u:number,v:number):Point=>[a*1.156,1.03+v*size*.245,-.982+u*size*.388];
      g.face(path(-1,0),path(0,1),path(1,0),path(0,-1),size>.3?0x223945:reflector);
    }
    for(const step of [.433,.652]) {
      g.box(a*1.113,step,-.865,.331,.077,.784,steel);
      for(let i=0;i<8;i++) g.box(a*1.121,step+.042,-1.192+i*.093,.313,.011,.029,rim);
    }
    g.box(a*1.131,.493,-1.265,.311,.562,.056,rubber);
    g.tube([a*1.171,.755,-.503],[a*1.171,1.245,-.503],.024,rim,5);
    g.box(a*1.14,2.4,-2.07,0.5,0.053,0.068,steel);
    g.box(a*1.42,2.28,-2.07,0.16,0.42,0.17,steel);
    g.box(a*1.42,2.28,-1.98,0.13,0.36,0.03,0x8a9fac);
    if(!returning) {
      g.box(a*1,1.48,-3,0.31,0.24,0.12,white);
      g.glow(a,1.47,-3.1,0xffdb94,0.79);
    }
    beacon(g,a*0.86,3.08,-1.5);
    g.box(a*1.051,1.411,1.65,.407,.031,2.45,0xa6aba9);
    for(const z of [.62,1.668,2.581]) {
      g.box(a*1.185,1.359,z,.033,.077,.158,rubber);
      g.box(a*1.208,1.36,z,.012,.052,.129,gold);
    }
    g.box(a*1.05,0.73,2.92,0.51,1.1,0.068,rubber);
    g.box(a*1.05,0.32,2.966,0.5,0.067,0.04,0xb8af8d);
    g.box(a*0.97,1.24,3.02,0.5,0.25,0.19,rubber);
    g.box(a*1.09,1.25,3.13,0.17,0.145,0.07,red);
    g.box(a*0.87,1.25,3.13,0.17,0.145,0.07,gold);
    g.glow(a*1.09,1.25,3.22,0xff2109,0.43);
  }
  const hopper=oval(0,2.43,1.37,2.41,3.04,0.13);
  g.solid(oval(0,1.16,1.37,1.25,2.81,0.1),hopper,0xc46818);
  g.solid(hopper,oval(0,2.59,1.37,2.4,3.08,0.14),0xf3a233);
  g.solid(oval(0,2.61,1.37,2.35,2.99,0.14),oval(0,2.78,1.38,1.94,2.3,0.2),returning?0x3b4842:0xb4aea2);
  if(returning) winterBin(g);
  for(const s of [-1,1]) {
    for (let i=0;i<5;i++) {
      const z=0.04+0.66*i;
      g.tube([s*0.72,1.28,z],[s*1.217,2.5,z],0.062,0xe59328,5);
    }
    g.box(s*1.221,2.44,1.37,0.046,0.078,2.71,reflector);
  }
  g.box(0,1.745,2.94,2.41,0.49,0.17,0xc53c19);
  chev(g,1.54,3.034,2.34,6,0.38);
  g.box(0,2.19,2.91,1.04,0.23,0.12,0x302d27);
  for(let i=-2;i<=2;i++) g.box(i*0.19,2.21,2.99,0.132,0.12,0.06,gold);
  // Chain deflector and salt spinner.
  g.box(0,0.95,2.87,0.63,0.67,0.37,0x453d32);
  g.tube([0,0.39,2.9],[0,0.66,2.9],0.073,rim);
  g.tube([0,0.37,2.9],[0,0.43,2.9],0.35,steel,12);
  for(const x of [-0.42,-0.1]) g.tube([x,1.31,3.051],[x,2.86,3.051],0.035,0x686354);
  for(let i=0;i<6;i++) g.box(-0.26,1.41+i*0.25,3.06,0.35,0.035,0.06,rim);
  g.tube([0.82,0.81,-0.14],[0.82,3.25,-0.14],0.086,rubber,8);
  g.tube([0.82,3.23,-0.14],[0.82,3.31,0.2],0.087,rubber,8);
  g.tube([-0.41,3, -0.79],[-0.46,3.97,-0.62],0.018,steel,5,0.008);
}

function blade(g: Foundry) {
  // Concave mouldboard curves forward at both the rolled lip and cutting edge.
  function cut(x:number,t:number):Point {
    return [x,0.088+1.25*t,0.18-0.42*(t*2-1)**2];
  }
  for (let i=0;i<9;i++) {
    const t=i/9, u=t+1/9;
    g.face(cut(-1.68,t),cut(1.68,t),cut(1.68,u),cut(-1.68,u),i ? ochre : steel);
    for (const x of [-1.66,-0.88,0,0.88,1.66]) {
      const a=cut(x,t), b=cut(x,u);
      g.face(a,b,[x,b[1],0.37],[x,a[1],0.37],0x935223);
    }
  }
  g.box(0,1.38,-0.22,3.42,0.14,0.18,0xb63213);
  chev(g,1.31,-0.32,3.34,8,0.12);
  for(const i of [-1,1]) {
    g.tube([i*0.46,0.72,1.28],[i*0.87,0.42,0.26],0.085,steel,6);
    g.tube([i*0.46,1.12,1.1],[i*0.87,0.77,0.29],0.066,rim,6);
    g.tube([i*1.66,0.27,0.24],[i*1.72,1.93,0.11],0.037,0xc63d25,5);
    g.tube([i*1.72,1.93,0.11],[i*1.72,2.15,0.1],0.058,gold,5);
  }
}

/** Ski patrol carries paired rescue runners, a cable winch and roof search lamps.
 * Everything fits on the long shuttle, keeping its two original contact circles. */
function patrol(g:Foundry, h:number, nose:number) {
  const rack=h+.185;
  for(const z of [-1.195,-.114,1.072,1.78]) g.box(0,rack,z,1.594,.068,.074,rubber);
  for(const s of [-1,1]) {
    g.tube([s*.772,rack,-1.26],[s*.772,rack,1.906],.047,steel);
    g.tube([s*.772,rack+.133,-.926],[s*.772,rack+.133,1.908],.026,steel);
    for(const z of [-.883,.332,1.792]) g.box(s*.771,rack+.052,z,.044,.186,.069,steel);
    // Folded stretcher straps and upturned rescue ski tips.
    g.box(s*.328,rack+.097,.598,.191,.071,2.373,0xf2c952);
    g.tube([s*.328,rack+.095,-.597],[s*.328,rack+.233,-.817],.066,0xe3811c,6,.038);
    g.tube([s*.328,rack+.126,-.447],[s*.328,rack+.126,1.668],.022,steel);
    for(const z of [.23,1.183]) g.box(s*.328,rack+.132,z,.205,.122,.085,rubber);
    beacon(g,s*.59,rack+.012,-1.183);
    for(const x of [.179,.383]) {
      g.tube([x*s,rack+.091,-1.139],[x*s,rack+.091,-1.298],.094,rubber,10);
      g.tube([x*s,rack+.091,-1.295],[x*s,rack+.091,-1.321],.079,white,10);
    }
    g.box(.877*s,1.53,1.042,.054,.625,.21,reflector);
    g.box(.877*s,1.53,1.042,.056,.218,.659,reflector);
    for(const z of [.028,1.999]) {
      g.tube([s*.901,.993,z],[s*.804,2.199,z],.017,0x852817,5);
      g.box(s*.916,1.251,z,.047,.18,.064,steel);
    }
    for(let j=0;j<5;j++) {
      const z=.112+j*.354;
      g.face([s*.903,1.047,z],[s*.903,1.047,z+.169],
        [s*.893,1.186,z+.297],[s*.893,1.186,z+.128],reflector);
    }
    g.tube([s*.455,.351,nose-.095],[s*.455,.979,nose-.113],.047,steel,6);
    g.tube([s*.452,.949,nose-.111],[s*.818,.903,nose-.114],.032,steel,6);
    g.tube([s*.287,.69,nose-.062],[s*.287,.69,nose-.147],.131,steel,12);
    g.tube([s*.287,.69,nose-.147],[s*.287,.69,nose-.159],.102,gold,12);
    g.glow(s*.287,.69,nose-.175,0xff9d3a,.36);
  }
  g.tube([-.458,.977,nose-.114],[.458,.977,nose-.114],.039,steel);
  g.box(0,.433,nose-.102,.649,.199,.194,rubber);
  g.tube([-.227,.433,nose-.204],[.227,.433,nose-.204],.046,rim,9);
  g.box(0,.413,nose-.244,.131,.099,.033,0xd9671a);
  g.tube([-.675,rack+.122,1.837],[-.751,rack+.831,2.064],.014,steel,5,.006);
}

export function wagon(g:Foundry, color:number, van=false, rescue=false, rolling=false, loading=false) {
  const h=van ? 2.23 : 1.61;
  const nose=van ? -2.26 : -2.02;
  const rear=van ? 2.43 : 2.09;
  const length=rear-nose;
  const centre=(nose+rear)/2;
  const wheels=[nose+.8,rear-.84];
  const radius=van?.38:.327;
  body(g,nose,rear,wheels,radius,.307,.922,.917,color);
  g.solid(oval(0,0.9,centre,1.86,length+0.02,0.16),oval(0,0.99,centre,1.85,length,0.16),rubber);
  const lower=van ? nose+0.06 : nose+0.67;
  const top=nose+(van ? 0.49:1.29), back=rear-0.15;
  const roof=oval(0,h,(back+top)/2,1.57,back-top,0.16);
  const sill=oval(0,.989,(rear+lower)/2,1.78,rear-lower,.14);
  windscreen(g,sill,roof,van&&!loading,rolling);
  g.box(0,1.023,lower+.21,1.532,.131,.373,steel);
  g.box(0,h-.026,(back+top)*.5,1.455,.066,back-top-.21,rubber);
  if(van) {
    g.box(0,1.564,-.061,1.642,1.169,.091,0x202e39);
    g.box(0,1.874,-.113,.975,.327,.041,0x344556);
    if(!loading) g.box(0,1.256,.908,1.547,.461,1.641,0xa24a24);
    g.box(0,h-.075,-.897,.254,.04,.115,lamp(0xffd799));
    if(rolling) patrol(g,h,nose);
  } else {
    g.box(0,1.127,1.364,1.473,.296,.173,steel);
  }
  crew(g,van?1.811:1.342,van?-1.002:-.397,.425,true,false);
  if(van) crew(g,1.764,-.905,.422,false,false);
  g.solid(roof,oval(0,h+0.11,(back+top)/2,1.58,back-top,0.19),color);
  g.solid(oval(0,h+0.11,(back+top)/2,1.55,back-top-0.04,0.19),
    oval(0,h+0.147,(back+top)/2,1.39,back-top-0.21,0.19),snow);
  g.box(0,0.44,nose,1.84,0.18,0.21,rubber);
  g.box(0,0.44,rear,1.84,0.18,0.21,rubber);
  g.box(0,0.73,nose-0.028,0.94,0.26,0.07,rubber);
  for (let j=-1;j<=1;j++) g.box(0,0.73+j*0.075,nose-0.075,0.86,0.019,0.034,rim);
  g.box(0,0.68,rear+0.015,0.58,0.19,0.04,0xc2b48d);
  for (const a of [-1,1]) {
    g.tube([a*0.79,0.956,lower+0.03],[a*0.72,h,top+0.03],0.079,color,5);
    for (const z of [rear-0.16,rear-1.08,0]) g.tube([a*0.88,0.948,z],[a*0.79,h,z-0.025],0.064,color,5);
    g.box(a*0.692,0.737,nose-0.021,0.354,0.23,0.083,white);
    g.glow(a*0.68,0.74,nose-0.119,0xffd694,0.52);
    g.box(a*0.692,0.737,rear+0.021,0.354,0.23,0.083,red);
    g.box(a*0.805,0.737,rear+0.068,0.105,0.23,0.033,gold);
    g.box(a*0.958,1.063,lower+0.44,0.23,0.116,0.17,color);
    g.box(a*0.916,0.836,-0.31,0.061,0.059,0.22,rubber);
    g.tube([a*.881,.997,lower+.241],[a*.963,1.059,lower+.443],.024,rubber,5);
    g.tube([a*.086,.999,lower-.014],[a*.644,1.065,lower+(van?.012:.046)],.014,rubber,5);
    g.box(a*.919,.599,-.061,.015,.516,.013,0x3b2d2b);
    g.box(a*.929,.424,.027,.022,.041,1.437,rubber);
    if (!rolling) for(const z of wheels) tyre(g,a*.81,z,radius,false);
    if(van) {
      g.face([a*0.9,0.961,-0.21],[a*0.9,0.961,back],[a*0.8,h,back],[a*0.8,h,-0.21],color);
      g.box(a*.924,.867,.091,.023,.067,4.231,rescue?0xe72f18:reflector);
      g.box(a*.924,.701,.009,.019,.094,1.922,rescue?0xe72f18:reflector);
    }
    if(rescue) {
      g.box(a*0.878,1.58,0.92,0.086,0.716,0.225,0xde3627);
      g.box(a*0.878,1.58,0.92,0.089,0.22,0.697,0xde3627);
      beacon(g,a*0.59,h+0.13,top+0.45);
    }
  }
  if(van&&!loading) g.box(0,(1+h)*0.5,rear-0.06,0.096,h-0.96,0.155,color);
}

/** Return shuttles use a semicircle in each pullout. The collision and render
 * paths call the same function with simulation time, including on restore. */
const start=52, end=roads.lake.length-49, length=end-start;
const lane=1.94, arc=Math.PI*lane, cruise=11.3, turnSpeed=2.08;
const rampSeconds=3.7, rampLength=rampSeconds*(cruise+turnSpeed)*0.5;
const straightSeconds=2*rampSeconds+(length-2*rampLength)/cruise;
const half=straightSeconds+arc/turnSpeed;
function shuttleMetres(t:number) {
  const seconds=t%half;
  function ramp(k:number){return turnSpeed*k+(cruise-turnSpeed)*k*k/(2*rampSeconds);}
  const s=seconds<rampSeconds?ramp(seconds)
    : seconds<straightSeconds-rampSeconds?rampLength+(seconds-rampSeconds)*cruise
    : seconds<straightSeconds?length-ramp(straightSeconds-seconds)
    : length+(seconds-straightSeconds)*turnSpeed;
  return s+Math.floor(t/half)*(length+arc);
}
const departure=[0,178/cruise,929/cruise,1520/cruise];
function shuttle(time:number, index:number): Bearing {
  const d=shuttleMetres(time+departure[index])%(2*(length+arc));
  const outbound=d<length+arc, u=d%(length+arc);
  if(u<length) {
    const b=roadAt("lake",outbound?start+u:end-u,outbound?lane:-lane);
    if(!outbound) b.yaw+=Math.PI;
    return b;
  }
  const a=(u-length)/lane;
  const b=roadAt("lake",outbound?end:start);
  if(!outbound) b.yaw+=Math.PI;
  b.x+=lane*Math.cos(b.yaw-a);
  b.z+=lane*Math.sin(b.yaw-a);
  b.yaw-=a;
  return b;
}

// Round off the junction at the seam of the village circuit.
const run=roads.village.length;
const from=roadAt("village",run-13,1.76), to=roadAt("village",13,1.76);
const corner=roadAt("village",0,1.76);
function circuit(time:number):Bearing {
  const d=(time*8.42+369)%run;
  if(d>13&&d<run-13) return roadAt("village",d,1.76);
  const t=clamp((d>13?d-run+13:d+13)/26);
  const xy=(key:"x"|"y"|"z")=>from[key]*(1-t)**2+corner[key]*2*t*(1-t)+to[key]*t*t;
  const tangent=(key:"x"|"z")=>(corner[key]-from[key])*(1-t)+(to[key]-corner[key])*t;
  return {x:xy("x"),y:xy("y"),z:xy("z"),yaw:Math.atan2(tangent("x"),-tangent("z"))};
}

export function ploughPose(plough:number):Bearing {
  return plough<=roads.valley.length
    ? roadAt("valley",plough,truckLane)
    : roadAt("pass",plough-roads.valley.length,truckLane);
}

function poses(time:number,plough:number) {
  return [ploughPose(plough),shuttle(time,1),shuttle(time,2),shuttle(time,3),circuit(time)];
}

export function trafficAt(time:number, slide:boolean, plough:number, legacy?:boolean): Circle[] {
  const result: Circle[]=[];
  const cars=poses(time,plough);
  for (let i=0;i<cars.length;i++) {
    const { x,z,yaw }=cars[i], radius=i===0?1.32:0.97;
    const forward=Math.sin(yaw), north=Math.cos(yaw);
    const offsets=i===0 ? [-1.89,0.32,2.04,slide ? 3.49 : 3.28] : [-1.16,1.06];
    for(const d of offsets) result.push({x:x+forward*d,z:z-north*d,r:i===0&&d>3?1.62:radius});
  }
  const incoming=returningPlough(time,plough,legacy);
  if(incoming) result.push(...incoming.colliders);
  return result;
}

export function motorPool(scene:THREE.Scene, palette:Palette,snowLine=12) {
  const trucks=new Foundry(), shovel=new Foundry(), flash=new Foundry();
  const glazing=new THREE.MeshStandardMaterial({
    vertexColors:true,transparent:true,opacity:.198,roughness:.178,
    side:THREE.DoubleSide,metalness:.2,depthWrite:false,
  });
  glazing.forceSinglePass=true;
  const coach={...palette,ice:glazing,enamel:fleetPaint(palette)};
  const localHalo=palette.air.clone();
  localHalo.size=1.87;
  const reliefPaint={...coach,air:localHalo};
  function vehicle(g:Foundry,name:string,finish:Palette=coach) {
    const model=g.mount(scene,finish,name);
    for(const part of model.children) {
      if(part instanceof THREE.Mesh&&part.material===glazing) part.castShadow=false;
    }
    return model;
  }
  spreader(trucks);
  blade(shovel);
  flash.glow(0,0,0,0xff7913,2.2);
  const truck=vehicle(trucks,"P.17 • winter maintenance");
  const wake=ploughWake(truck);
  const bladeNode=shovel.mount(truck,palette,"Adjustable mouldboard");
  const beaconLight=flash.mount(truck,palette,"P.17 • amber beacon",false);
  const cars=[truck,...[0x347375,0x954e3a,0xf04419,0x4d6785].map((color,i)=>{
    const g=new Foundry();
    wagon(g,color,i===2,false,true);
    return vehicle(g,i===2?"Lake ski patrol":"Valley service "+(i+1));
  })];
  const hazard=beaconLight.clone();
  cars[3].add(hazard);
  const axles=cars.map((car,i)=>{
    const van=i===3, lorry=i===0;
    const radius=lorry?wheelHeight:van?0.38:0.327;
    const zs=lorry?[-1.96,1.03,2.29]:van?[-1.46,1.59]:[-1.22,1.25];
    const assembly=new Foundry();
    assembly.local(0,-radius,0,0,()=>{
      for(const sign of [-1,1]) tyre(assembly,sign*(lorry?1.01:0.81),0,radius,lorry);
    });
    const axle=assembly.mount(car,palette,"Driven axle");
    return {radius,nodes:zs.map((z,j)=>{
      const node=j===0?axle:axle.clone();
      if(j) car.add(node);
      node.position.set(0,radius,z);
      return node;
    })};
  });
  const relief=new Foundry(),cutter=new Foundry();
  spreader(relief,true);
  alpineBlade(cutter);
  const returnTruck=vehicle(relief,"P.06 • dam return",reliefPaint);
  const edge=cutter.mount(returnTruck,coach,"Angled spiral blade");
  edge.position.z=-setback;
  edge.rotation.y=-sweep;
  // The wipers have their own tiny animated buffer. Only the linkage and the
  // rubber blades change each frame, rather than the full chassis geometry.
  const linkage=new Foundry();
  for(const side of [-1,1]) {
    const start=linkage.mark();
    const pivot:Point=[side*.159,1.939,-2.545];
    const glass=(x:number,y:number,d:number):Point=>[x*side,y,-2.545+(y-1.939)*.263+d];
    linkage.tube(pivot,glass(.484,2.337,-.018),.015,steel,6);
    linkage.tube(glass(.247,2.104,-.004),glass(.646,2.613,-.004),.019,rubber,6);
    linkage.tube(glass(.312,2.16,-.018),glass(.603,2.518,-.018),.008,rim,5);
    linkage.tube(glass(.159,1.939,-.028),glass(.159,1.939,.059),.031,steel,7);
    linkage.hinge(start,pivot,[0,-.263,1],3.94,.539*side);
  }
  const wipers=linkage.mount(returnTruck,palette,"P.06 • snow sweep",false);
  const flasher=flash.mount(returnTruck,reliefPaint,"P.06 • rotating beacons",false);
  const followers=[1.03,2.29].map(z=>{
    const axle=axles[0].nodes[0].clone();
    returnTruck.add(axle);
    axle.position.z=z;
    return axle;
  });
  const steering=[-1,1].map(side=>{
    const hub=new Foundry();
    hub.local(-side*1.01,-wheelHeight,0,0,()=>tyre(hub,side*1.01,0,wheelHeight,true));
    const wheel=hub.mount(returnTruck,palette,"P.06 • chained steering axle");
    wheel.position.set(side*1.01,wheelHeight,-1.96);
    return wheel;
  });
  const cast=ploughWake(returnTruck,true),throwSnow=bladeThrow(edge),settle=settlingMist(scene);
  const roll=cuttingRoll(edge,palette.concrete.map);
  function returningService(x:number,z:number,time:number,plough:number,legacy?:boolean) {
    const p=returningPlough(time,plough,legacy);
    const separation=p?(p.x-x)**2+(p.z-z)**2:Infinity;
    returnTruck.visible=separation<340**2;
    settle(x,z,time,separation<104**2);
    if(!p||!returnTruck.visible) return;
    const force=p.speed/6.9;
    const rock=Math.sin(p.travel*1.38)*.004+Math.sin(p.travel*4.1)*.002;
    returnTruck.position.set(p.x,p.y-.011,p.z);
    returnTruck.rotation.set(p.pitch,-p.yaw,rock*force,"YXZ");
    edge.position.y=.004*force*Math.sin(p.travel*2.19);
    edge.rotation.z=-rock*force;
    for(const pair of followers) pair.rotation.x=-p.travel/wheelHeight;
    for(const wheel of steering) wheel.rotation.set(-p.travel/wheelHeight,-p.steer,0,"YXZ");
    wipers.visible=(p.x-x)**2+(p.z-z)**2<71*71;
    if(wipers.visible) wipers.pose(Math.min(time,30.6));
    const on=Math.cos(time*9);
    flasher.position.set(on>0?.86:-.86,3.32,-1.673);
    flasher.visible=Math.abs(on)>.48;
    cast(time,p.speed,false);
    const cover=p.speed>.01?roadSnow(nearestRoad(p.blade.x,p.blade.z),snowLine,plough,
      cellStorm(p.blade.x,p.blade.z,time)):0;
    throwSnow(time,p.speed,separation,cover);
    roll(time,p.speed,separation,cover);
  }
  return (x:number,z:number,time:number,slide:boolean,plough:number,legacy?:boolean) => {
    returningService(x,z,time,plough,legacy);
    wake(time,plough,slide);
    const positions=poses(time,plough);
    for (let i=0;i<positions.length;i++) {
      const p=positions[i], car=cars[i];
      car.visible=(p.x-x)**2+(p.z-z)**2<430**2;
      if(!car.visible) continue;
      const fore=i===0?2.115:1.264, dx=fore*Math.sin(p.yaw),dz=-fore*Math.cos(p.yaw);
      const hi=nearestRoad(p.x+dx,p.z+dz).y, lo=nearestRoad(p.x-dx,p.z-dz).y;
      car.position.set(p.x,(hi+lo)/2-(i===0?.011:.004),p.z);
      car.rotation.set(Math.atan2(hi-lo,2*fore),-p.yaw,0.002*Math.sin(5.5*time+i),"YXZ");
    }
    for(let i=0;i<axles.length;i++) {
      if(!cars[i].visible) continue;
      const travel=i===0?plough:i===4?time*8.42:shuttleMetres(time+departure[i]);
      for(const axle of axles[i].nodes) axle.rotation.x=-travel/axles[i].radius;
    }
    const on=Math.sin(time*9.2);
    beaconLight.position.set(on>0 ? 0.86 : -0.86,3.35,-1.5);
    beaconLight.visible=Math.abs(on)>0.52;
    hazard.position.set(on>0?-.59:.59,2.697,-1.183);
    hazard.visible=Math.abs(on)<.64;
    bladeNode.position.set(0,slide?0:0.103,-(slide?3.69:3.48));
    bladeNode.rotation.y=slide?0.27:0.14;
  };
}
