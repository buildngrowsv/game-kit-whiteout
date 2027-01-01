import { Foundry, type Point, type Palette, seeds, oval, mix, steel, rubber, frost, lamp } from "./foundry";

const nickel=0xb2b2a4, oxide=0x735443, shadow=0x10131a;

/** Sectioned rolling stock. The rim folds back into the tyre, then steps out
 * again to support the axle and bolts. All the tread rotates with the axle. */
export function tyre(g:Foundry,x:number,z:number,r:number,chains:boolean) {
  const side=Math.sign(x), n=chains?32:24, step=2*Math.PI/n;
  const seed=seeds(Math.round(9845*r+x*102));
  const p=(a:number,d:number,u:number):Point=>[x+side*d*r,r*(1+u*Math.sin(a)),z+r*u*Math.cos(a)];
  let previous:Point[]=[];
  function ring(d:number,u:number,tint:number) {
    const next=Array.from({length:n},(_,i)=>p(step*i,d,u));
    if(previous.length) g.connect(previous,next,tint);
    else g.cap(next,tint);
    previous=next;
  }
  ring(-.30,.86,rubber);
  ring(-.28,chains?.926:.966,rubber);
  ring(.262,chains?.926:.966,0x10151b);
  ring(.318,.898,0x252930);
  ring(.348,.79,0x1a2026);
  ring(.344,.676,0x21242a);
  ring(.337,.614,shadow);
  ring(.365,.596,0x77736b);
  ring(.365,.568,nickel);
  ring(.306,.507,0x555052);
  ring(.31,.475,0x252629);
  ring(.348,.343,0x77787a);
  ring(.37,.28,0x8e8982);
  ring(.43,.211,0x48434a);
  ring(.448,.188,chains?oxide:steel);
  ring(.45,.158,chains?0xd96d15:0x7c8383);
  g.cap(previous,chains?0xac4d14:steel);
  for(let i=0;i<n;i++) {
    const a=i*step;
    for(const s of [-1,1]) {
      const v=a+(s>0?step*.1:0);
      // Each chevron has two exposed cut faces and a wide drain down the middle.
      const block=(u:number)=>[p(v,.021*s,u),p(v+step*.65,.021*s,u),
        p(v+step*.34,.285*s,u*.988),p(v-step*.33,.285*s,u*.988)];
      const tread=block(.998);
      g.connect(block(chains?.913:.948),tread,0x16181c);
      g.cap(tread,seed()<.14?0x494746:0x282a2e);
      if(chains&&seed()<.79) {
        // Snow packed in the voids. Fractured edges disappear under the links.
        const d=(.051+seed()*.112)*s;
        const t=v+step*.65;
        const tone=seed()>.49?0x7b848c:0x9da3a4;
        const rise=.933+.048*seed();
        g.face(p(t,d,.939),p(t-step*.329,.278*s,.941),p(t-step*.032,.278*s,.937),
          p(t+step*.245,d,rise),tone);
        if(s>0) {
          const k=v+step*.379;
          g.face(p(k,.308,.898),p(k+step*.231,.306,.914),
            p(k+step*(.062+seed()*.71),.35,.81),null,tone);
        }
      }
    }
    g.face(p(a,.329,.86),p(a+.06,.329,.86),p(a+.05,.352,.77),p(a,.352,.77),0x393c3e);
    if(chains&&i%2===0) {
      const steelLink=seed()>.51?0x838581:0x605e58;
      g.tube(p(a,-.28,.99),p(a-.08,.04,1.004),.011,steelLink,4);
      g.tube(p(a-.08,.04,1.004),p(a,.285,.99),.011,steelLink,4);
      g.tube(p(a,.285,.99),p(a+.07,.36,.754),.012,steelLink,5);
      g.tube(p(a+.07,.36,.754),p(a+step*2+.07,.36,.754),.009,steelLink,5);
    }
  }
  const count=chains?10:6;
  for(let i=0;i<count;i++) {
    const a=i*2*Math.PI/count;
    g.tube(p(a,.312,.422),p(a,.343,.422),r*.073,shadow,8,r*.056);
    g.tube(p(a,.35,.285),p(a,.39,.285),r*.05,0x363436,8,r*.046);
    g.tube(p(a,.39,.285),p(a,.427,.285),r*.034,nickel,6,r*.028);
    if(chains) g.tube(p(a,.447,.12),p(a,.469,.12),r*.019,0xb29c7c,5);
  }
}

/** Body panels terminate at the actual circular opening. The inner returns,
 * flare, salt crust and dark wheel house share that same cross-section. */
export function body(g:Foundry, nose:number, rear:number, axles:number[], radius:number,
  bottom:number, top:number, width:number, paint:number, tandem=false) {
  const truck=radius>.5;
  const lip=truck?1.266:.958, inside=truck?.80:.65;
  const clear=radius+(truck?.067:.049);
  const bevel=tandem?.01:.128;
  const random=seeds(Math.round(1000*(rear-nose)));
  const base=oval(0,bottom,(nose+rear)/2,width*2,rear-nose,bevel);
  const roof=base.map(([x,,z]):Point=>[x,top,z]);
  for(const j of [0,1,3,4,5,7]) {
    const next=(j+1)%8;
    g.face(base[j],base[next],roof[next],roof[j],paint);
  }
  g.cap(roof,paint);
  g.box(0,(top+bottom)/2,(nose+rear)/2,inside*2,top-bottom,rear-nose-.04,shadow);
  const profile:Array<[number,number]>=[[nose+bevel,bottom]];
  for(const axle of axles) {
    const angle=Math.acos(Math.max(0,(bottom-radius)/clear));
    if(bottom<radius) profile.push([axle-clear,bottom]);
    for(let j=0;j<=16;j++) {
      const a=angle*(j/8-1);
      profile.push([axle+clear*Math.sin(a),radius+clear*Math.cos(a)]);
    }
    if(bottom<radius) profile.push([axle+clear,bottom]);
  }
  profile.push([rear-bevel,bottom]);
  for(const s of [-1,1]) {
    const at=(i:number,x:number,dY=0):Point=>[s*x,profile[i][1]+dY,profile[i][0]];
    for(let i=1;i<profile.length;i++) {
      const j=i-1, iz=profile[i][0], jz=profile[j][0];
      const arch=profile[i][1]>bottom+.0001||profile[j][1]>bottom+.0001;
      const edge=arch?lip:width+.012;
      const strip=(u:number,dy:number,v:number,ty:number,col:number)=>
        g.face(at(j,u,dy),at(i,u,dy),at(i,v,ty),at(j,v,ty),col);
      g.face(at(j,width),at(i,width),[s*width,top,iz],[s*width,top,jz],paint);
      strip(inside,0,edge,0,shadow);
      strip(edge,0,edge,.047,arch?rubber:steel);
      strip(edge,.047,width,.067,arch?0x655c53:0x454340);
      if(arch) {
        strip(edge+.001,.043,edge+.001,.05,random()>.37?0xa8a198:0x756858);
        // Slush caught on the return and individual impact streaks on the paint.
        for(let k=0;k<4;k++) {
          const f=random(), y=.012+random()*.027;
          const a=mix(at(j,edge+.002,y),at(i,edge+.002,y),f);
          const b=mix(at(j,edge+.002,y),at(i,edge+.002,y),Math.min(1,f+random()*.58));
          g.face(a,b,[a[0],a[1]-.012-random()*.024,a[2]+.006],null,random()>.65?0xb3b8b3:0x706966);
        }
      }
      const spots=arch?9:Math.ceil((iz-jz)*49);
      for(let k=0;k<spots;k++) {
        const t=random();
        const y=profile[j][1]*(1-t)+profile[i][1]*t+.066+random()**2*(truck?.296:.183);
        if(y>top-.035) continue;
        const z=jz+(iz-jz)*t, x=s*(width+.002+random()*.002);
        const r=.003+random()**3*.023;
        const tint=[0x857973,0xbbbbb4,0x524942,0x605855,0xa29383][Math.floor(random()*5)];
        g.face([x,y,z],[x,y+r*.85,z+r*.31],[x,y+r*.54,z+r*(1.6+random()*2)],[x,y-r*.33,z+r],tint);
      }
    }
  }
}

/** Lightly tinted windscreen, weather strips and the reflection along the
 * upper reveal. The glass is batched separately so occupants stay visible. */
export function windscreen(g:Foundry,base:Point[],roof:Point[],closedBack:boolean,glazed=true) {
  for(let i=0;i<8;i++) {
    const j=(i+1)%8;
    const a=base[i],b=base[j],c=roof[j],d=roof[i];
    if(i===0&&closedBack) {
      g.face(a,b,c,d,0x1b252f);
      continue;
    }
    if(glazed) g.face(a,b,c,d,frost(0x83acbf));
    g.face(a,b,mix(b,c,.042),mix(a,d,.042),rubber);
    g.face(d,c,mix(b,c,.94),mix(a,d,.94),rubber);
    g.face(mix(a,d,.939),mix(b,c,.939),mix(b,c,.924),mix(a,d,.924),0x677788);
  }
}

/** Driver, observer and interior are real geometry behind the glazing. */
export function crew(g:Foundry,y:number,z:number,spacing:number,driver:boolean,truck:boolean) {
  const coat=driver?0xe45c1c:0xf6ae24, wool=driver?0x284459:0x8b311e;
  const skin=driver?0xe7a275:0xab6d48;
  g.local((driver?-1:1)*spacing,y,z,0,()=>{
    // Bucket with integral headrest, quilted shoulders and double reflector.
    g.solid(oval(0,-.65,.136,.48,.165,.046),oval(0,-.165,.19,.444,.13,.051),rubber);
    g.box(0,-.042,.19,.259,.222,.109,steel);
    const seam=(h:number,w:number,d:number)=>oval(0,h,.014,w,d,.057);
    const hem=seam(-.64,.41,.295), chest=seam(-.258,.457,.32), neck=seam(-.146,.28,.244);
    g.solid(hem,chest,coat);
    g.solid(chest,neck,wool);
    g.connect(seam(-.412,.45,.319),seam(-.355,.455,.324),0xebe3ad);
    g.tube([0,-.224,-.005],[0,-.121,-.013],.17,wool,9,.13);
    g.solid(oval(0,-.132,-.057,.146,.179,.043),oval(0,.047,-.03,.219,.228,.057),skin);
    g.tube([0,.023,-.022],[0,.115,-.019],.13,wool,10,.117);
    g.tube([0,.113,-.019],[0,.165,-.014],.117,wool,10,.067);
    g.tube([0,.016,-.023],[0,.061,-.023],.137,driver?0x162c3e:0x6a2717,12,.14);
    g.tube([0,-.059,-.129],[0,-.062,-.175],.034,skin,5,.017);
    g.box(0,-.009,-.143,.187,.042,.019,rubber);
    if(truck) {
      // Beard, brow and reflective ski lenses in the two truck cabs.
      g.solid(oval(0,-.144,-.062,.139,.169,.037),oval(0,-.084,-.059,.184,.194,.034),driver?0x604037:0x372b27);
      for(const s of [-1,1]) {
        g.box(.046*s,-.011,-.154,.069,.029,.009,0x3e6578);
        g.box(.046*s,-.003,-.16,.057,.006,.004,0xa9c6cb);
        g.tube([s*.094,-.041,-.076],[s*.063,-.127,-.076],.023,0x543134,6,.015);
      }
      g.box(0,-.087,-.159,.059,.009,.011,0xb7795b);
      g.tube([-.117,-.006,-.027],[-.114,.057,-.026],.058,wool,8,.037);
      g.tube([-.139,.001,-.041],[-.064,-.091,-.166],.009,rubber,5);
      g.box(-.061,-.091,-.166,.032,.019,.022,steel);
    }
    g.box(0,.033,-.16,.219,.019,.083,wool);
    for(const s of [-1,1]) {
      g.tube([s*.09,-.027,-.049],[s*.112,-.027,-.044],.037,skin,6);
      g.tube([s*.097,-.017,-.143],[s*.115,-.008,-.037],.013,rubber,4);
      const shoulder:Point=[s*.18,-.245,.004];
      const elbow:Point=[s*.249,-.395,-.16];
      const hand:Point=driver?[s*.163,-.233,-.44]:[s*.12,-.371,-.343];
      g.tube(shoulder,elbow,.102,coat,8,.086);
      g.tube(elbow,hand,.089,coat,8,.055);
      g.tube(mix(elbow,hand,.42),mix(elbow,hand,.6),.083,0xe7eaca,8,.076);
      g.tube(mix(elbow,hand,.87),hand,.065,rubber,7,.064);
      g.tube(hand,[hand[0],hand[1]+.049,hand[2]-.036],.064,steel,7,.048);
    }
    if(driver) {
      const wheel=(a:number):Point=>[.187*Math.cos(a),-.29+.149*Math.sin(a),-.428-.102*Math.sin(a)];
      g.tube([0,-.29,-.428],[0,-.422,-.658],.045,rubber);
      for(let i=0;i<14;i++) {
        const p=wheel(Math.PI*i/7);
        g.tube(p,wheel(Math.PI*(i+1)/7),.016,shadow,5);
        if(i%7===0) g.tube([0,-.29,-.428],p,.025,rubber,4);
      }
      g.box(0,-.29,-.428,.11,.073,.054,steel);
    } else {
      g.box(0,-.379,-.338,.245,.048,.138,0xcdb692);
      g.box(0,-.345,-.358,.102,.032,.063,steel);
    }
    if(truck) {
      g.tube([.105,-.559,.033],[-.19,-.195,-.126],.032,0x272e32,4);
      g.box(-.108,-.306,-.167,.082,.118,.034,steel);
      g.box(-.109,-.281,-.188,.063,.018,.006,lamp(0xd57534));
    }
  });
}

/** Reuse the local aggregate height scan as etched paint, rust pits and road
 * salt. Sampling in the truck frame keeps the abrasion on its own panel. */
export function fleetPaint(palette:Palette) {
  const paint=palette.enamel.clone();
  const relief=palette.concrete.map;
  if(!relief)return paint;
  paint.metalness=.177;
  paint.roughness=.447;
  paint.customProgramCacheKey=()=>"Serein service enamel";
  paint.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:relief};
    const shared="varying vec3 panelP,panelN;\n";
    shader.vertexShader=shared+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      panelP=position;
      panelN=normal;
    `);
    shader.fragmentShader=shared+"uniform sampler2D patina;\n"+shader.fragmentShader
      .replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 metalUV=vec2(mix(panelP.x,panelP.z,abs(panelN.x)),panelP.y);
        float upward=abs(panelN.y);
        vec2 capUV=panelP.xz*vec2(.66,.82);
        vec2 wetUV=mix(metalUV,capUV,upward);
        float brine=texture2D(patina,wetUV*.593+vec2(.781,.117)).r;
        float pepper=texture2D(patina,wetUV*1.917+vec2(.389,.183)).r;
        // Rivulets wash down the box sides. Spray from the axles meets them
        // along a ragged tide line, leaving dry salt on the painted panels.
        float wash=texture2D(patina,metalUV*vec2(1.382,.147)+vec2(.27,.571)).r;
        float exterior=max(smoothstep(.814,1.067,abs(panelP.x)),smoothstep(2.17,2.51,abs(panelP.z)));
        float hot=smoothstep(.11,.52,diffuseColor.r-diffuseColor.b);
        float skin=max(exterior,1.-smoothstep(1.651,1.871,panelP.y));
        float tide=1.-smoothstep(.52,1.748,panelP.y-1.261*(brine-.5)-.83*(wash-.5));
        float salt=smoothstep(.139,.292,abs(pepper-.489)+.102*brine+.33*(wash-.5));
        float scuff=smoothstep(.109,.284,abs(pepper-brine)+.28*abs(wash-.51));
        float stain=smoothstep(.016,.187,.541-wash+(pepper-.5)*.49);
        float run=skin*stain*(1.-upward)*(.106+.29*hot+.144*tide);
        diffuseColor.rgb*=mix(1.,clamp(.286+.785*brine+.449*pepper,.437,1.18),skin);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.031,.019),run);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.103,.079,.064),scuff*skin*(.39+.268*hot));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.369,.376,.381),salt*(.065+tide*.392+upward*.117+.097*hot)*skin);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+skin*(.197*salt+.268*scuff+.126*hot-.23*run-.142*brine),.31,.91);
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        // Relief from that same enamel field. Cap at grazing angles so the
        // narrow safety strips cannot turn inside out under a grazing lamp.
        float depth=(brine*.0048+pepper*.0018-scuff*.0013)*skin;
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 da=cross(dy,normal),db=cross(normal,dx);
        float area=dot(dx,da);
        vec3 wear=(da*dFdx(depth)+db*dFdy(depth))*sign(area)/max(.000001,abs(area));
        normal=normalize(normal-wear/(1.+length(wear)*4.));
      `);
  };
  return paint;
}
