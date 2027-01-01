import { Foundry, type Point, rubber, steel, snow } from "./foundry";

export type Pose = "cold" | "radio" | "wave" | "stand" | "carry";

// A single connected skin per garment. The tint belongs to the band ending
// at that section. Offset and cant let the same cut crease around a joint.
type Section = [y:number, widthRadius:number, depthRadius:number, z:number, tint:number, x?:number, cant?:number];
const sole=0x17191f, leather=0x362e2a, seam=0x333641, nickel=0xb4b5ae;
function shade(c:number,k:number) {
  return ((c>>16)*k<<16)|(((c>>8)&255)*k<<8)|((c&255)*k|0);
}
function shape(g:Foundry,n:number,sections:Section[]) {
  let last:Point[]=[];
  for(const [y,w,d,z,tint,x=0,cant=0] of sections) {
    const row=Array.from({length:n},(_,i):Point=>{
      const a=i*(2*Math.PI/n),u=Math.sin(a);
      return [x+w*u,y+cant*u,z+d*Math.cos(a)];
    });
    if(last.length)g.connect(last,row,tint);
    else g.cap(row,tint);
    last=row;
  }
  g.cap(last,sections[sections.length-1][4]);
}

// Build a local sleeve along the bone with its seam turned away from the
// palm. Rotating the whole profile keeps the knit cuff normal to the wrist.
function along(g:Foundry,a:Point,b:Point,draw:(length:number)=>void) {
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz);
  const x=dx/length,y=dy/length,z=dz/length;
  const s=Math.hypot(x,y),u=s?y/s:1,v=s?-x/s:0;
  g.transform((i,j,k)=>[a[0]+i*u+j*x+k*v*z,a[1]+i*v+j*y-k*u*z,a[2]+j*z+k*s],()=>draw(length));
}

function boot(g:Foundry,side:number,lift:number) {
  // The toe is wider than the instep. A projecting sole, flex at the tongue
  // and snow across the toe keep the boot planted under the gaiter.
  g.local(0,lift,0,-side*.123,()=>{
    shape(g,8,[
      [0,.074,.15,.051,sole],[.034,.082,.164,.052,sole],[.049,.081,.163,.052,0x5b544a],
      [.089,.077,.155,.048,0x272931],[.111,.075,.142,.039,leather],
      [.154,.072,.109,.012,0x463c34],[.204,.074,.088,-.004,0x332f2d],
      [.224,.08,.094,-.006,rubber],
    ]);
    for(let j=0;j<3;j++) {
      const z=.175-.023*j,y=.12+.016*j;
      g.face([-.047,y,z-.019],[0,y+.007,z+.007],[.047,y,z-.019],[0,y-.003,z+.021],0x9d9080);
    }
    g.face([-.042,.108,.154],[.027,.11,.171],[.049,.096,.167],[.011,.091,.206],0x8995a1);
    g.face([-.042,.108,.154],[.011,.091,.206],[-.041,.089,.186],null,0xb4bcc1);
    for(const i of [-1,1]) {
      g.face([i*.069,.046,-.054],[i*.081,.044,.049],[i*.078,.063,.038],
        [i*.072,.074,-.035],0x534740);
    }
  });
}

function legs(g:Foundry,pose:Pose,variant:number,fabric:number) {
  const carrying=pose==="carry",cold=pose==="cold",support=variant%2?1:-1;
  for(const s of [-1,1]) {
    const limb=g.mark();
    const hip:Point=[s*.098,.882,.002];
    const x=s*(carrying?.141:cold?.109:pose==="wave"?.182:.153);
    const z=s*support*(carrying?.009:cold?.041:.081);
    const kneeX=.67*x+.033*s;
    const kneeZ=z*.562+(cold?.097:.056)+(s===support?.018:0);
    const crease=shade(fabric,.739);
    g.local(x,0,z,0,()=>boot(g,s,carrying?.011:.001));
    shape(g,7,[
      [.183,.076,.089,z,rubber,x],
      [.228,.088,.101,z,crease,x,-s*.011],
      [.259,.097,.106,z,fabric,x,s*.014],
      [.28,.084,.097,z+.018,crease,x,-s*.008],
      [.346,.09,.096,z*.49+kneeZ*.46,fabric,(x+kneeX)/2],
      [.438,.076,.09,kneeZ-.018,fabric,kneeX,s*.013],
      [.463,.088,.104,kneeZ,crease,kneeX,-s*.012],
      [.521,.085,.106,kneeZ+.009,fabric,kneeX],
      [.571,.087,.098,kneeZ,fabric,kneeX,s*.021],
      [.605,.089,.11,kneeZ*.83,crease,kneeX,-s*.018],
      [.735,.107,.123,kneeZ*.37,fabric,(kneeX+hip[0])/2],
      [.925,.111,.133,-.006,fabric,hip[0]],
    ]);
    // A sewn reinforcement bends over the kneecap.
    const front=kneeZ+.119;
    g.face([kneeX-.051,.55,front-.014],[kneeX+.046,.556,front-.011],
      [kneeX+.058,.491,front-.005],[kneeX-.057,.484,front-.006],shade(fabric,.855));
    g.face([kneeX-.057,.484,front-.006],[kneeX+.058,.491,front-.005],
      [kneeX+.043,.458,front-.025],[kneeX-.044,.455,front-.03],crease);
    if(carrying) {
      // These two equal vertex ranges start nearly half a cycle apart in
      // the batch mixer. The porters face one another along the stretcher.
      g.hinge(limb,hip,[1,0,0],1,support*.216);
    }
  }
}

function parka(g:Foundry,coat:number,trim:number,pose:Pose,lean:number,sway:number) {
  const cold=pose==="cold",fold=shade(coat,.694),hem=shade(coat,.54);
  const jacket:Section[]=[
    [cold?.711:.749,.213,.157,-.011,hem,0,-sway],
    [.795,.236,.177,.005,coat,0,-sway],
    [.917,.22,.159,.011,coat,0,.011],
    [.957,.228,.162,.014,fold,0,-.014],
    [.993,.202,.151,.017,coat],
    [1.006,.207,.153,.019,hem],
    [1.041,.206,.154,.022,cold?fold:rubber],
    [1.066,.211,.157,.028,fold,0,sway],
    [1.138,.232,.171,lean*.69,coat,0,-sway],
    [1.191,.237,.173,lean*.83,coat,0,-sway],
    [1.236,.24,.174,lean*.9,cold?coat:trim,0,-sway],
    [1.313,.251,.163,lean,coat,0,-sway],
    [1.365,.231,.147,lean-.005,fold,0,-sway],
    [1.406,.174,.14,lean-.014,coat,0,-sway],
    [1.442,.114,.118,lean,hem],
  ];
  shape(g,10,jacket);
  const placket=(j:number,s:number):Point=>{
    const [y,,d,z]=jacket[j];
    return [s*.011,y,z+d+.004];
  };
  for(let j=1;j<jacket.length;j++)g.face(placket(j-1,-1),placket(j-1,1),
    placket(j,1),placket(j,-1),j%4===0?steel:rubber);
  for(const s of [-1,1]) {
    const at=(x:number,y:number,z:number):Point=>[s*x,y,z];
    g.face(at(.062,.866,.178),at(.162,.972,.129),at(.171,.944,.125),at(.066,.841,.179),hem);
    g.face(at(.054,.877,.181),at(.162,.974,.135),at(.171,.963,.131),at(.057,.864,.183),fold);
    if(!cold) {
      g.face(at(.112,1.36,lean+.13),at(.157,1.351,lean+.106),
        at(.193,1.298,lean+.091),at(.148,1.306,lean+.116),trim);
      g.face(at(.102,1.364,lean-.129),at(.144,1.359,lean-.119),
        at(.184,1.226,lean-.119),at(.141,1.226,lean-.144),trim);
    }
  }
  if(!cold) {
    g.box(.004,1.025,.182,.083,.042,.017,0x746754);
    g.box(.005,1.027,.192,.051,.026,.009,rubber);
    // Fold-over map pocket and the exposed zip pull.
    g.face([.039,1.178,lean+.166],[.146,1.181,lean+.127],
      [.137,1.079,lean*.65+.125],[.044,1.074,lean*.65+.154],fold);
    g.face([.041,1.176,lean+.171],[.144,1.174,lean+.133],
      [.14,1.149,lean+.136],[.04,1.153,lean+.171],coat);
    g.box(-.004,1.338,lean+.17,.019,.047,.013,nickel);
  }
  // High folded collar. Its back gathers under the hood rather than
  // running straight into the back of the head.
  shape(g,9,[
    [1.35,.146,.14,lean-.022,hem],[1.406,.174,.172,lean-.016,fold,0,-sway],
    [1.449,.156,.161,lean,coat,.003,sway],[1.468,.132,.138,lean+.021,cold?trim:fold],
    [1.494,.115,.122,lean+.026,cold?shade(trim,.79):seam,0,-.014],
  ]);
}

// The lens follows the cheek and turns into a strap at the temple. Its
// lower edge rises at the nose. The narrow horizon sits behind the rim.
function goggles(g:Foundry,amber:boolean) {
  const sky=amber?0xc38755:0x93afc2, glass=amber?0x6a371d:0x264258;
  const visor=(s:number,t:number,lift=0):Point=>{
    const u=Math.abs(s),nose=Math.max(0,1-u*4);
    const bottom=1.55+.017*nose+.013*u*u;
    const top=1.621-.014*u*u;
    return [s*.102,bottom+t*(top-bottom),.128-.076*u*u+.006*t*(1-t)+lift];
  };
  for(const sign of [-1,1]) {
    const u=[0,.22,.56,.84,1];
    for(let j=0;j<4;j++){
      const a=sign*u[j],b=sign*u[j+1];
      const pane=(bottom:number,top:number,tint:number,lift:number)=>{
        g.face(visor(a,bottom,lift),visor(b,bottom,lift),visor(b,top,lift),visor(a,top,lift),tint);
      };
      pane(-.033,1.057,rubber,0);
      g.face(visor(a,1.057),visor(b,1.057),visor(b,.956,-.026),visor(a,.956,-.026),seam);
      g.face(visor(a,-.033),visor(b,-.033),visor(b,.053,-.024),visor(a,.053,-.024),rubber);
      if(j===3)continue;
      const corner=j===0?.14:.113;
      pane(corner,.562,glass,.003);
      pane(.562,.68,sky,.003);
      pane(.68,.866,amber?0x9d6037:0x486784,.003);
      if(j===1 && sign<0)pane(.679,.742,0xc2d4db,.004);
    }
    g.face(visor(sign,.152),[sign*.102,1.568,-.038],[sign*.102,1.599,-.044],visor(sign,.85),seam);
    g.face([sign*.102,1.568,-.038],[sign*.061,1.57,-.106],
      [sign*.061,1.595,-.106],[sign*.102,1.599,-.044],rubber);
    g.face([sign*.061,1.57,-.106],[0,1.571,-.119],[0,1.596,-.119],[sign*.061,1.595,-.106],seam);
  }
}

function face(g:Foundry,skin:number,variant:number,shaded:boolean) {
  const shadow=shade(skin,.66),flush=shade(skin,.86);
  const hair=[0x35251c,0x6e4231,0x241e1d,0x553524][variant%4];
  shape(g,10,[
    [1.442,.057,.068,.004,shadow],[1.478,.052,.068,.036,shadow],
    [1.508,.074,.089,.014,flush],[1.547,.093,.104,.003,skin],
    [1.575,.094,.107,-.002,skin],[1.596,.091,.107,-.005,flush],
    [1.62,.094,.112,-.004,skin],[1.667,.087,.106,-.01,skin],
    [1.693,.061,.079,-.013,hair],
  ]);
  for(const s of [-1,1]) {
    const p=(x:number,y:number,z:number):Point=>[s*x,y,z];
    // Sideburns, warm ears and the planes from bridge to cheek and chin.
    g.face(p(.096,1.631,.004),p(.071,1.643,-.093),p(.062,1.504,-.069),p(.084,1.52,-.031),hair);
    g.face(p(.071,1.643,-.093),p(0,1.643,-.132),p(0,1.48,-.089),p(.062,1.504,-.069),hair);
    g.face(p(.093,1.628,.026),p(.086,1.631,.048),p(.082,1.546,.036),p(.091,1.563,.004),hair);
    g.face(p(.091,1.586,.019),p(.102,1.578,-.014),p(.094,1.536,-.014),p(.087,1.528,.006),flush);
    g.face(p(0,1.588,.106),p(.017,1.544,.104),p(.014,1.538,.118),p(0,1.546,.136),skin);
    g.face(p(0,1.546,.136),p(.014,1.538,.118),p(0,1.532,.109),null,shadow);
    g.face(p(.002,1.515,.106),p(.026,1.512,.099),p(.017,1.508,.104),p(0,1.507,.107),0x793e34);
    if(!shaded) {
      g.face(p(.014,1.588,.104),p(.054,1.595,.087),p(.065,1.584,.078),p(.025,1.58,.1),shadow);
      g.face(p(.018,1.578,.105),p(.04,1.58,.098),p(.056,1.576,.088),p(.037,1.57,.098),0x987b65);
      g.face(p(.022,1.578,.106),p(.037,1.58,.102),p(.052,1.577,.093),p(.037,1.572,.103),0x332723);
      g.face(p(.014,1.597,.106),p(.04,1.606,.099),p(.066,1.601,.076),p(.036,1.598,.101),hair);
    }
  }
  if(shaded)goggles(g,variant%3===2);
}

function helmet(g:Foundry,coat:number) {
  shape(g,12,[
    [1.599,.105,.118,-.014,rubber],[1.613,.112,.133,-.009,steel],
    [1.627,.119,.143,-.005,0xaab3b8],[1.638,.115,.135,-.009,snow],
    [1.664,.113,.135,-.009,coat],[1.692,.108,.13,-.011,0xd5dce0],
    [1.729,.08,.099,-.013,snow],[1.747,.044,.057,-.014,snow],
    [1.751,.016,.022,-.013,snow],
  ]);
  for(const s of [-1,1]){
    g.face([s*.112,1.656,.009],[s*.106,1.668,-.04],[s*.109,1.636,-.044],
      [s*.114,1.631,.013],0xd7c7ab);
    g.face([s*.103,1.623,-.023],[s*.096,1.617,.004],[s*.076,1.505,.067],
      [s*.087,1.52,.028],rubber);
    g.face([s*.076,1.505,.067],[s*.087,1.52,.028],[s*.049,1.469,.046],
      [s*.04,1.471,.078],seam);
  }
  g.tube([0,1.659,.113],[0,1.659,.14],.029,rubber,8);
  g.tube([0,1.659,.14],[0,1.659,.146],.021,0xe8d8ac,8);
}

function wool(g:Foundry,tint:number,trim:number,variant:number) {
  const fall=variant%2?.021:-.027;
  shape(g,10,[
    [1.6,.099,.116,-.009,rubber],[1.615,.108,.127,-.007,shade(tint,.69)],
    [1.646,.109,.129,-.007,trim],[1.658,.104,.125,-.011,shade(trim,.81)],
    [1.677,.105,.124,-.013,tint,0,.007],[1.713,.085,.105,-.023,tint,fall*.33,.01],
    [1.742,.048,.063,-.043,tint,fall,.014],[1.747,.022,.027,-.052,shade(tint,.73),fall],
  ]);
  // Short stitches around the turned hem. A plaited scarf covers the jaw.
  for(let i=-5;i<=5;i++) {
    const a=i*.246,x=Math.sin(a)*.108,z=Math.cos(a)*.132-.007;
    g.face([x-.004,1.617,z],[x,1.643,z+.002],[x+.005,1.618,z+.001],null,shade(trim,.73));
  }
  shape(g,9,[
    [1.427,.106,.136,-.023,shade(trim,.6)],[1.469,.121,.145,-.021,trim,0,.014],
    [1.493,.117,.137,-.009,shade(trim,.69),0,-.009],[1.512,.111,.131,-.007,trim,0,.007],
    [1.519,.104,.121,-.012,shade(trim,.84)],
  ]);
}

/** Open, lined storm hood. Keep the edging attached to the parka as the
 * wearer looks around inside it. The crown falls behind the knitted cap. */
function hood(g:Foundry,coat:number,lean:number) {
  const fabric=shade(coat,.81),lining=shade(coat,.46);
  const cut=[
    [1.343,.137,.124,-.008,.794],
    [1.369,.171,.167,-.072,.775],[1.432,.177,.178,-.017,.802],
    [1.497,.149,.174,.014,.977],[1.535,.151,.177,.028,.898],
    [1.639,.148,.176,.032,.949],[1.701,.132,.152,.026,1.12],
    [1.743,.103,.122,.014,1.346],[1.765,.054,.072,.006,1.484],
  ];
  let prev:Point[]=[];
  for(let j=0;j<cut.length;j++) {
    const [y,w,d,z,gap]=cut[j];
    const ring=Array.from({length:9},(_,k):Point=>{
      const a=gap+(Math.PI-gap)*k/4;
      return [w*Math.sin(a),y-.017*Math.cos(a),lean+z+d*Math.cos(a)];
    });
    if(j) {
      for(let k=0;k<8;k++)g.face(prev[k],prev[k+1],ring[k+1],ring[k],j===1||j===4?fabric:coat);
      for(const edge of [0,8]) {
        const inside=([x,y,z]:Point):Point=>[x*.811,y-.004,z-.014];
        g.face(prev[edge],ring[edge],inside(ring[edge]),inside(prev[edge]),lining);
      }
    }
    prev=ring;
  }
  g.cap(prev,fabric);
  g.face(prev[0],prev[8],[-.064,1.724,lean+.062],[.064,1.724,lean+.062],fabric);
  for(const s of [-1,1]) {
    g.tube([s*.113,1.48,lean+.111],[s*.087,1.352,lean+.148],.005,0xc7bca2,4);
    g.tube([s*.087,1.36,lean+.148],[s*.079,1.329,lean+.156],.011,rubber,5);
  }
}

function head(g:Foundry,coat:number,trim:number,pose:Pose,variant:number,lean:number) {
  const cold=pose==="cold",helmeted=!cold&&(variant%2===0||pose==="carry"||pose==="wave");
  const skin=[0xb97854,0xd39c7b,0x935e45,0xe3ab87][variant%4];
  const pitch=cold?.159:pose==="carry"?.197:pose==="wave"?-.071:.056;
  const turn=pose==="radio"?.297:pose==="wave"?-.119:variant%2?.191:-.164;
  if(cold&&(variant%3===0||variant===5))hood(g,coat,lean);
  const z=lean+.05, neck=g.mark();
  g.local(0,0,z,turn,()=>{
    g.transform((a,b,d)=>[a,1.49+(b-1.49)*Math.cos(pitch)-d*Math.sin(pitch),
      d*Math.cos(pitch)+(b-1.49)*Math.sin(pitch)],()=>{
      face(g,skin,variant,pose==="wave"||variant%2===0);
      if(helmeted)helmet(g,coat);
      else wool(g,cold?coat:0x253344,cold?trim:coat,variant);
    });
  });
  const sweep=pose==="radio"?.069:cold?.091:pose==="carry"?.06:.227;
  g.hinge(neck,[0,1.443,z],[.096,1,.121],.81+variant*.047,sweep);
}

type Reach = { elbow:Point; wrist:Point; tip:Point };

function reach(s:number,pose:Pose,variant:number,lean:number):Reach {
  if(pose==="wave" && s>0) return {
    elbow:[.427,1.492,.085],wrist:[.394,1.757,.149],tip:[.379,1.939,.173],
  };
  if(pose==="radio" && s<0) return {
    elbow:[-.254,1.165,lean+.24],wrist:[-.189,1.392,lean+.206],tip:[-.14,1.52,lean+.189],
  };
  if(pose==="carry") return {
    // Each porter stands 1.407 m from centre. The grip ends at 1.161 m,
    // leaving the palms centred over the rails at z=.246 and y=.819.
    elbow:[s*.305,1.121,.107],wrist:[s*.286,.896,.208],tip:[s*.296,.751,.284],
  };
  if(pose==="cold") {
    if(variant%3===0)return {
      elbow:[s*.226,1.095+s*.066,lean+.159],
      wrist:[-s*.072,1.188+s*.068,lean+.228+s*.042],
      tip:[-s*.199,1.213+s*.069,lean+.184+s*.026],
    };
    if(variant%3===1)return {
      elbow:[s*.178,1.127,lean+.208],wrist:[s*.084,1.349,lean+.244],tip:[s*.026,1.468,lean+.212],
    };
  }
  if(pose==="cold"||pose==="radio"||(pose==="stand"&&s===(variant%3===0?-1:1)))return {
    elbow:[s*.32,1.097,lean+.018],wrist:[s*.195,.973,.184],tip:[s*.112,.891,.153],
  };
  return {
    elbow:[s*.288,1.083,.009],wrist:[s*.263,.862,.118],tip:[s*.245,.732,.173],
  };
}

function glove(g:Foundry,wrist:Point,tip:Point,raised:boolean,side:number) {
  along(g,wrist,tip,length=>{
    const thumb=tip[1]>wrist[1]?-side:side;
    const end=raised?length*.561:length;
    shape(g,7,[
      [-.01,.035,.03,0,rubber],[.01,.045,.042,0,0x292a2d],
      [end*.488,.055,.042,.003,0x302e2c],[end*.761,.053,.041,.009,0x272629],
      [end,.042,.027,.016,sole],
    ]);
    const thumbBase:Point=[thumb*.037,.036,.013];
    const joint:Point=[thumb*.068,.065,.023];
    g.tube(thumbBase,joint,.022,0x353032,5,.021);
    g.tube(joint,[thumb*(raised?.081:.055),.094,.041],.022,sole,5,.012);
    if(raised) {
      for(let j=0;j<4;j++) {
        const x=thumb*(.038-j*.026),y=length-[.011,0,.009,.025][j];
        g.tube([x,end*.772,.012],[x*1.32,y,.023],.016,0x322e2b,5,.011);
      }
    } else {
      for(let j=0;j<3;j++) {
        const x=-.033+j*.022;
        g.face([x,end*.77,.044],[x+.017,end*.77,.047],
          [x+.019,end*.96,.042],[x,end*.986,.038],0x3c3835);
      }
    }
  });
}

function handset(g:Foundry,lean:number) {
  g.local(-.145,1.489,lean+.153,-.264,()=>{
    g.box(0,0,0,.069,.14,.048,rubber);
    g.box(.002,.013,.026,.058,.083,.01,steel);
    for(let i=0;i<4;i++)g.box(0,.013+i*.01,.034,.041,.004,.007,sole);
    g.box(.036,.016,.005,.011,.035,.015,0xb04120);
    g.tube([-.02,.065,0],[-.02,.104,0],.011,seam,5);
    g.tube([-.02,.099,0],[-.029,.212,.001],.006,rubber,5,.003);
    g.tube([.014,.069,0],[.014,.081,0],.01,nickel,5);
  });
}

function arm(g:Foundry,coat:number,trim:number,pose:Pose,variant:number,s:number,lean:number,sway:number) {
  const raised=pose==="wave"&&s>0;
  const shoulder:Point=[s*.215,1.321-s*sway,lean-.019];
  const {elbow,wrist,tip}=reach(s,pose,variant,lean);
  const fold=shade(coat,.712),deep=shade(coat,.568);
  along(g,shoulder,elbow,length=>{
    shape(g,7,[
      [-.077,.042,.037,0,fold],[-.044,.079,.071,0,coat],
      [length*.12,.098,.097,0,coat],[length*.36,.097,.094,-.006,coat,0,.009],
      [length*.478,.091,.089,-.005,pose==="cold"?fold:trim,0,.008],
      [length*.713,.085,.085,-.004,coat,0,-.013],
      [length*.784,.08,.072,0,fold,0,.015],
      [length*.912,.086,.084,.002,coat,0,-.011],
      [length+.031,.074,.072,0,coat],[length+.066,.042,.046,0,fold],
    ]);
  });
  const hinge=g.mark();
  along(g,elbow,wrist,length=>{
    shape(g,7,[
      [-.061,.042,.041,0,deep],[-.029,.072,.071,0,fold],
      [length*.11,.086,.083,.001,coat],[length*.302,.079,.075,0,coat,0,-.009],
      [length*.397,.074,.071,-.002,fold,0,.01],[length*.61,.079,.075,.004,coat],
      [length*.733,.066,.066,.006,coat,0,-.007],[length*.791,.069,.071,.002,deep],
      [length*.86,.068,.069,0,trim],[length*.931,.061,.062,0,coat],
      [length,.048,.05,0,seam],
    ]);
  });
  glove(g,wrist,tip,raised,s);
  if(raised)g.hinge(hinge,elbow,[.092,.074,1],4.3,.454);
  if(pose==="radio"&&s<0)handset(g,lean);
}

/** Figures look down local +Z. The head, signalling arm and each porter's
 * legs retain their existing batch hinges. No separately drawn accessories. */
export function person(g:Foundry,coat:number,pose:Pose,variant:number) {
  const cold=pose==="cold";
  const trim=cold?[0xcc4f35,0x833c49,0xd19137,0x537068,0x877aa0,0xac5940][variant%6]:0xe9d790;
  const fabric=[0x25354a,0x394246,0x323b40,0x333245][variant%4];
  const lean=cold?.109:pose==="carry"?.078:pose==="radio"?.043:.024;
  const sway=pose==="wave"?-.026:pose==="carry"?.003:variant%2?.014:-.011;
  legs(g,pose,variant,fabric);
  parka(g,coat,trim,pose,lean,sway);
  head(g,coat,trim,pose,variant,lean);
  arm(g,coat,trim,pose,variant,-1,lean,sway);
  arm(g,coat,trim,pose,variant,1,lean,sway);
}

export function huddle(g:Foundry,count:3|6) {
  const coats=[0xce5b35,0x77936c,0x365481,0xca972b,0x894156,0x8ea9bc];
  for(let i=0;i<count;i++) {
    const x=i%3-1,row=Math.floor(i/3),h=[.94,.8,1.03,1.07,.98,.96][i];
    g.local(x*.87+row*.33,0,-row*.87+.16*Math.abs(x),x*.68+row*.23,()=>{
      g.transform((a,b,d)=>[a*h,b*h,d*h],()=>person(g,coats[i],"cold",i));
    });
  }
}
