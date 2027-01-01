import {Foundry,cement,glazing,lamp,larch,oval,rubber,seeds,snow,steel,white} from "./foundry";

const zinc=0x778488, teal=0x35635d, linen=0xc2cbbb, lime=cement(0xded7c7);
const warm=lamp(0xfcd39c), fluorescent=lamp(0xd9ffe2);
const threshold=.102;

function panel(g:Foundry,x:number,b:number,w:number,h:number,z:number) {
  g.face([x-w/2,b,z],[x+w/2,b,z],[x+w/2,b+h,z],[x-w/2,b+h,z],glazing);
  for(const i of [-1,1]) {
    g.box(x+w*.5*i,b+h*.5,z,.058,h+.05,.128,steel);
    g.box(x,b+(i<0?0:h),z,w,.061,.134,zinc);
  }
}

// These apertures have 2.4 m of depth. With the car moving past, the
// curtains, IV stands, shelves and bed rails cross the glazing bars.
function room(g:Foundry,ward:boolean,index:number) {
  const rng=seeds(761+87*index),lit=index%5!==2;
  const outside=5.842, back=3.35;
  const colour=ward ? index%2?0xaaa488:0x909d90 : index%2?0xab7953:0x907558;
  const wall=lit?lamp(colour):0x26353a;
  g.box(0,1.76,back,4.587,2.967,.112,wall);
  g.box(0,1.036,back+.068,4.55,.973,.047,ward?teal:larch(0x734634));
  g.box(0,1.577,back+.081,4.56,.056,.056,linen);
  g.box(0,2.83,4.43,4.43,.07,2.16,lit?lamp(0x7b735e):rubber);
  if(lit){
    g.box(.68,2.708,4.07,1.6,.069,.346,ward?fluorescent:warm);
    g.glow(.68,2.652,4.07,ward?0xd5ffe2:0xffaf70,.34);
  }
  g.box(-1.48,1.45,3.766,1.34,1.769,.322,0x364242);
  for(let j=0;j<4;j++){
    const y=.843+j*.396;
    g.box(-1.48,y,3.934,1.36,.05,.38,linen);
    const bins=[0xc9cead,0x7d9389,0x935446,0xe5d0b1];
    for(let k=0;k<6;k++){
      const x=-2+k*.21, h=.104+rng()*.223;
      if(rng()<.18)continue;
      g.box(x,y+h*.5+.025,3.973,.178,h,.237,bins[Math.floor(rng()*4)]);
      g.box(x,y+h*.56+.025,4.102,.129,.038,.02,0xded6c9);
    }
  }
  if(ward){
    // The bed, blanket and rails are separate from the backdrop.
    g.box(.51,.91,4.38,2.096,.238,.942,linen);
    g.solid(oval(.233,1.007,4.373,1.55,.986,.085),oval(.28,1.264,4.375,1.329,.74,.167),0x5b8681);
    for(const x of [-.55,1.56]){
      g.tube([x,.6,4.82],[x,1.464,4.82],.026,zinc,6);
      g.tube([x,1.463,4.82],[x,1.463,3.91],.026,zinc,6);
    }
    g.box(1.167,1.153,4.413,.523,.226,.761,0xdad9bf);
    g.tube([.046,.6,4.983],[.046,2.168,4.983],.019,zinc,5);
    g.tube([-.034,2.16,4.983],[.241,2.16,4.983],.012,zinc,5);
    g.box(.167,1.966,4.981,.154,.283,.084,0xd8e4d8);
    g.tube([.16,1.82,4.98],[.32,1.2,4.54],.009,linen,4);
  } else {
    // Old dispatch rack. Horizontal scale, switch bank and paired VU lamps.
    g.box(.64,1.118,4.448,2.243,.145,.788,0x784732);
    for(let row=0;row<2;row++){
      const y=1.373+row*.424;
      g.box(.57,y,4.409,1.295,.392,.507,steel);
      g.box(.46,y,4.682,.68,.14,.042,lit?warm:rubber);
      for(let i=0;i<10;i++)g.box(.16+i*.065,y-.038,4.713,.015,i%3?.04:.088,.017,rubber);
      for(const x of [.01,.944,1.105])g.tube([x,y,4.656],[x,y,4.768],.067,rubber,9);
    }
    g.tube([1.37,1.19,4.484],[1.477,2.598,4.451],.017,zinc,5);
    g.box(.76,2.125,3.452,1.81,.767,.086,lamp(0xaea384));
    for(const x of [.197,.897,1.417])g.box(x,2.172,3.507,.249,.278,.021,linen);
  }
  for(const i of [-1,1]){
    const x=1.098*i, b=.713, h=2.034;
    g.box(i*2.225,1.641,4.617,.135,3.257,2.518,lime);
    panel(g,x,b,2.044,h,outside);
    g.box(x,2.344,outside,2.024,.064,.175,steel);
    const blind=lit?Math.floor(rng()*7):14;
    for(let j=0;j<blind;j++){
      const y=2.284-j*.088;
      g.face([x-1.01,y,5.635],[x+1.01,y,5.635],[x+1.01,y-.08,5.584],[x-1.01,y-.08,5.584],j%2?0xb6aa8b:0xa49d86);
    }
    if(ward){
      const drift=rng()*.343+.19;
      for(let j=0;j<11;j++){
        const a=x+i*(1-j*.1*drift),z=5.277+(j%2)*.088;
        const c=a-i*.101*drift;
        g.face([a,.712,z],[c,.712,10.642-z],[c,2.659,10.642-z],[a,2.659,z],j%2?0x87a29c:0x587f7a);
      }
    }
    const cap=oval(x,b-.066,5.969,2.158,.484,.071);
    g.solid(cap,oval(x,b+.042,5.949,2.088,.349,.106),snow);
    g.box(x,b-.149,5.931,2.178,.129,.595,zinc);
  }
  g.box(0,1.762,outside,.166,2.229,.222,steel);
}

/** Ground floor lobby with receiving desk, sliding leaves and a working
 * third floor above the receded curtain wall. The local front faces +Z. */
export function receiving(g:Foundry,clinic:boolean) {
  const trim=clinic?0x9d3422:0xac5b25;
  g.box(0,-.14,8.104,23.31,2*(threshold+.14),4.929,cement(0x777e84));
  for(const x of [-9,-6,-3,0,3,6,9])g.box(x,threshold+.003,8.1,.021,.006,4.75,0x454847);
  g.box(0,threshold+.012,8.074,4.25,.023,2.911,rubber);
  for(let k=0;k<13;k++)g.box(0,threshold+.028,6.824+.201*k,4.231,.009,.037,0x3e4241);
  g.box(0,3.445,4.537,23.75,.852,2.692,lime);
  g.box(0,6.186,4.537,23.75,.621,2.692,lime);
  g.box(0,4.987,4.522,5.381,2.51,2.737,lime);
  for(const i of [-1,1]){
    const x=i*7.123;
    g.box(i*11.72,3.318,4.514,.312,6.611,2.687,lime);
    g.box(i*2.563,3.318,4.508,.474,6.611,2.706,lime);
    g.box(x,.38,4.631,8.997,.626,2.526,clinic?lime:steel);
    if(!clinic)g.box(x,1.733,4.521,9,3.383,2.651,steel);
    for(const k of [0,1]) {
      const centre=i*(4.912+4.441*k);
      const floors=clinic?[0,1]:[1];
      for(const floor of floors){
        const y=floor*3.173;
        g.local(centre,y,0,0,()=>room(g,clinic,k+(i<0?2:0)+floor*4));
        g.box(centre,y+2.908,5.681,4.413,.311,.45,lime);
      }
    }
    // Fall pipe, drain shoes, slotted radiator and stripe at the canopy edge.
    const post=i*11.753;
    g.tube([post,.431,6.087],[post,8.339,6.087],.081,steel,9);
    g.tube([post,.516,6.087],[post,.203,6.392],.095,rubber,9);
    for(let j=0;j<5;j++)g.tube([post,.69+j*1.66,6.087],[post,.781+j*1.66,6.087],.112,zinc,8);
    g.box(i*2.225,1.69,6.076,.254,3.27,.712,steel);
    g.box(i*2.195,1.723,6.478,.214,3.26,.119,trim);
    g.box(i*3.252,.882,10.125,.326,.289,.087,0xf0cd70);
    for(const y of [1.19,1.375])g.box(i*3.252,y,10.118,.311,.079,.061,linen);
    g.tube([i*3.21,3.585,6.112],[i*3.21,3.585,10.082],.055,zinc,6);
    g.tube([i*3.211,2.93,9.923],[i*2.278,3.885,9.924],.067,larch(0xa45b31),6);
  }
  g.box(0,1.44,3.341,4.671,3.065,.32,lamp(clinic?0xb68e64:0xb9854a));
  g.box(0,1.917,3.528,2.693,1.147,.124,teal);
  for(let j=0;j<7;j++)g.box(-1.125+j*.373,1.991+(j%3)*.077,3.612,.251,.41,.05,j%4?0xd0c4ad:0xc57d39);
  g.box(0,.601,4.038,4.415,1.12,.676,larch(0x894c32));
  g.box(0,1.226,4.133,4.521,.159,.901,linen);
  g.box(0,2.911,4.808,2.43,.112,.336,clinic?fluorescent:warm);
  g.glow(.34,2.74,4.704,0xffcdad,.43);
  g.box(0,3.221,6.043,4.494,.561,1.123,steel);
  g.box(0,2.956,6.233,4.613,.094,.562,zinc);
  for(let j=0;j<9;j++)g.box(0,3.795,6.652+.48*j,6.274,.131,.124,zinc);
  for(let j=0;j<13;j++)g.box(-3.549+j*.59,4.036,11.141,.073,.368,.037,0xb2ada1);
}

/** One sliding leaf. Leave the whole space above the kick strip glazed. */
export function leaf(g:Foundry,side:number) {
  const x=side*1.046;
  panel(g,x,.109,2.025,2.789,6.245);
  g.box(x,.429,6.247,2.033,.602,.104,steel);
  g.box(x,1.258,6.269,2.031,.086,.129,zinc);
  g.box(x,2.439,6.269,2.035,.069,.129,zinc);
  g.tube([side*.214,.994,6.431],[side*.214,1.681,6.431],.035,0xc8ad86,8);
  for(const y of [1.014,1.65])g.tube([side*.214,y,6.249],[side*.214,y,6.431],.026,steel,6);
}

export function transferCart(g:Foundry) {
  const z=8.21;
  g.solid(oval(0,.827,z,1.109,.725,.047),oval(0,.894,z,1.142,.771,.074),zinc);
  g.box(0,.416,z,1.016,.069,.623,teal);
  for(const i of [-1,1]){
    const x=i*.503;
    for(const j of [-1,1]){
      const a=z+j*.294;
      g.tube([x,.269,a],[x,1.079,a],.026,zinc,7);
      g.tube([x-.045,.208,a],[x+.045,.208,a],.083,rubber,11);
      g.tube([x-.057,.208,a],[x+.057,.208,a],.038,zinc,7);
      g.tube([x,.208,a],[x,.356,a],.04,zinc,6);
    }
    g.tube([x,1.079,z-.295],[x,1.079,z+.295],.029,steel,7);
  }
  for(let i=0;i<3;i++)g.box(.233,.484+i*.082,z,.331,.078,.473,i%2?0xdeded1:0x9bbaae);
}
