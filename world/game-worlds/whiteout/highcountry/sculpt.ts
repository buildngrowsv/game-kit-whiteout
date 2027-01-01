import * as THREE from "three";
import { hash } from "./relief";

// Indexed sweeps retain hard seams where separate surfaces meet. All shades
// below are linear light. Colour variation is independent of the scene's sun.
export type Tint = readonly [number, number, number];
export const needle: Tint = [.029, .053, .059];
export const bark: Tint = [.069, .044, .037];
export const snow: Tint = [.756, .82, .929];
export const granite: Tint = [.106, .124, .145];
export class Sculpture {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly faces: number[] = [];
  point(x: number, y: number, z: number, tint: Tint, light = 1) {
    const index = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.colors.push(tint[0] * light, tint[1] * light, tint[2] * light);
    return index;
  }
  // Profiles progress around the vertical axis in +x, +z order.
  join(lower: number[], upper: number[]) {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      this.faces.push(lower[i], upper[i], lower[j], lower[j], upper[i], upper[j]);
    }
  }
  cap(row: number[], tip: number) {
    for (let i = 0; i < row.length; i++) this.faces.push(row[i], tip, row[(i + 1) % row.length]);
  }
  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    return geometry;
  }
}

function trunk(g: Sculpture, detail: number) {
  let last: number[] = [];
  const rings = detail < 1 ? [-1.6, .17, .45, .96, 1.5, 4.6, 8.6, 13.19] : [-1.6, 2.5, 13.19];
  const n = detail < 1 ? 13 : 5;
  for (const y of rings) {
    const row: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const root = 1 + Math.max(0,Math.min(1,(.66-y)/1.06))*(.26+.38*hash(i,38)**2);
      const radius = Math.max(.021,.216 - .0157 * y) * (.9 + .19 * hash(i, 7)) * root;
      row.push(g.point(Math.cos(a) * radius + y * y * .0013, y, Math.sin(a) * radius, bark, .53 + hash(i, 1)));
    }
    if (last.length) g.join(last, row);
    last = row;
  }
  if (detail === 1) return;
  // Buttress roots descend into the bank. Keep the snow on the actual
  // terrain instead of a level collar that overhangs a steep fall line.
  for (let i=0;i<7;i++) {
    const a = i*.8976 + .24*hash(i,82), dx = Math.cos(a), dz = Math.sin(a);
    const root = g.point(.15*dx,.55+.51*hash(i,48),.15*dz,bark,.76);
    const keel = g.point(.384*dx,.045,.384*dz,bark,.87);
    const inner = g.point(.18*dx-.14*dz,-.74,.18*dz+.14*dx,bark,.47);
    const outer = g.point(.18*dx+.14*dz,-.62,.18*dz-.14*dx,bark,.61);
    const tip = g.point(.556*dx,-1.68,.556*dz,bark,.44);
    g.faces.push(root,inner,keel,root,keel,outer,inner,tip,keel,keel,tip,outer);
  }
}

// Each annual whorl carries four unequal limbs. They spring from a woody
// heel, sag under separate cushions of rime and turn back up at the bud.
// Secondary shoots trail below the snow. Their ribs, tips and undersides
// have separate vertices so a missing pillow exposes an entire green fan.
function bough(g: Sculpture, id: number, detail: number, snowfall: number) {
  const near = detail < 1;
  const ring = Math.floor(id / 4);
  const level = (ring + .47*hash(id,4))/14.7;
  const angle = ring*2.3647 + (id%4)*1.5708 + .68*hash(id,37);
  const dx = Math.cos(angle), dz = Math.sin(angle);
  const y = 2 + level*11.2 + .23*hash(id,8);
  const broken = level < .65 && hash(id,75)<.117;
  const reach = (.21 + 2.49*(1-level)**.74) * (.79+.4*hash(id,9)) * (broken ? .52 : 1);
  const spread = (.058+reach*(near ? .192 : .347))*(.74+.52*hash(id,20));
  const throwSide = (hash(id,5)-.5)*.47;
  const light = .63 + level*.27 + .16*hash(id,42);
  const loaded = !broken && hash(id,64)*1.13 < snowfall;
  const crown = loaded ? snow : needle;
  const descent = (.16 + .364*reach) * (.62 + .51*hash(id,22)) + (loaded ? .138 : 0);
  const rebound = .091+.29*hash(id,28);
  function point(t: number, side: number, lift: number, hue: Tint, shade: number) {
    const r = t*reach;
    const s = side*spread + throwSide*t*t;
    const h = y + lift - descent*t*(1.36-.36*t) + rebound*t**5 - .033*side*side;
    return g.point(.0013*y*y + dx*r-dz*s,h,dz*r+dx*s,hue,shade);
  }
  if (broken) {
    // The old lower growth snaps most often. Small forks survive just
    // behind the fracture, some retaining a tuft on the lee side.
    const root = [point(.02,-.21,.054,bark,.62),point(.02,.19,.045,bark,.85),point(.02,0,-.087,bark,.5)];
    const split = [point(.84,-.076,.037,bark,.83),point(.91,.056,.012,bark,.93),point(.79,0,-.032,bark,.56)];
    g.join(root,split);
    g.cap(split,point(1,.018,-.024,bark,1.9));
    g.faces.push(root[0],split[0],point(.68,-.72,.081,bark,.77));
    g.faces.push(split[1],split[2],point(.94,.81,-.14,needle,.79));
    return;
  }
  let last: number[] = [];
  const samples = detail === 0 ? [0,.138,.27,.42,.59,.71,.84,.94] : near ? [0,.24,.46,.71,.91] : [0,.59];
  for (const t of samples) {
    const key = Math.round(t*100);
    const lump = hash(id,key,42);
    const thickness = (.069 + spread*.37)*(1-.57*t)*(.65+.59*lump);
    const width = (.26+.69*Math.sin(t*Math.PI))*(.62+.54*hash(id,key,78));
    const peak = (.36*lump-.15)*width;
    const row = near ? [
      point(t,-width,-.056,needle,.87),
      point(t,-width*.91,thickness*.23,crown,light*.58),
      point(t,-width*.67,thickness*.84,crown,light*.93),
      point(t,peak,thickness*1.24,crown,light*1.12),
      point(t,width*.59,thickness*.83,crown,light*.93),
      point(t,width*.93,thickness*.14,crown,light*.54),
      point(t,width,-.066,needle,.86),
      point(t,0,-thickness-.06,t<.36 ? bark : needle,.49),
    ] : [
      point(t,-width,-.06,needle,.85), point(t,0,thickness,crown,light),
      point(t,width,-.08,needle,.86), point(t,0,-.21,needle,.51),
    ];
    row.reverse();
    if (last.length) g.join(last,row);
    last = row;
  }
  const leader = point(1.05,.04,.043,needle,1.34);
  g.cap(last,leader);
  for (const side of [-1,1]) {
    const fans = detail===0 ? 6 : near ? 4 : 1;
    for (let j=0;j<fans;j++) {
      const t = .078 + (j+.58*hash(id,j,side))*.83/fans;
      const fork = side*(.35+.62*Math.sin(t*Math.PI));
      const turn = .078 + .17*hash(id,j,side*19);
      const fall = (.18+.51*spread)*(.46+.97*hash(j,id,side*71));
      const swept = fork*(1.12+.76*hash(id,j,side*31));
      const a = point(t-.056,fork*.39,.015,needle,.57);
      const b = point(t+.123,fork*.63,-.029,needle,.79);
      const c = point(t+turn*.52,swept*.84,-fall*.12,needle,1.13);
      const tip = point(t+turn,swept,-fall,needle,.92);
      if (!near) {
        g.faces.push(a,c,b,b,c,tip);
        continue;
      }
      const joint = point(t+.027,swept*.73,-.21*fall,needle,.67);
      const heel = point(t+turn*.49,swept*.91,-fall*.69,needle,.82);
      const bud = point(t+turn*1.09,swept*1.07,-fall*.74,needle,1.48);
      g.faces.push(a,c,b, a,joint,c, c,joint,heel, c,heel,bud, heel,tip,bud, b,c,bud);
      if (loaded && hash(id,j,100+side) > .25) {
        // Rounded cushions are supported by the fork, bulge between the
        // ribs and turn down into individual scallops over the green edge.
        const radius = (.051+.126*spread)*(.67+.62*hash(id,j,113));
        const width = Math.min(.089,radius*1.26/(reach+.18));
        const profile = detail === 0 ? [-1,-.68,0,.68,1] : [-1,0,1];
        let previous:number[] = [];
        for (const u of [0,.52,.86]) {
          const core = fork*.37*(1-u)+swept*u;
          const arc = t + .036 + (turn*.88-.036)*u;
          const base = spread*.18*(1-u) + .032 - (.053+.36*fall)*u*u;
          const roll = .74+.29*Math.sin(u*Math.PI*1.45);
          const section:number[] = [];
          for (const q of profile) {
            const lift = Math.sqrt(Math.max(0,1-q*q));
            const p = point(arc+width*q*roll,core-.17*side*q,
              base+radius*(1.27*lift-.33)*roll,snow,light*(.57+.55*lift-.17*u));
            const k = section.length;
            section.push(p);
            if (previous.length && k) {
              const a=previous[k-1],b=previous[k],c=section[k-1];
              if (side>0) g.faces.push(a,c,b,b,c,p);
              else g.faces.push(a,b,c,c,b,p);
            }
          }
          previous=section;
        }
        const hook = point(t+turn*.92,swept*1.073,-fall*(.38+.23*hash(j,id,71)),snow,light*.66);
        for (let k=1;k<previous.length;k++) {
          if (side>0) g.faces.push(previous[k-1],hook,previous[k]);
          else g.faces.push(previous[k-1],previous[k],hook);
        }
      }
      // Split sprays are pitched in different planes; their fine ends
      // extend past the heavy central tassel and flex in the wind.
      const sprays = detail===0 ? 5 : 2;
      for (let k=0;k<sprays;k++) {
        const s = hash(j,k,id*3+side), bias = hash(id,k,j*2+side);
        const r = t + turn*(.39+.86*s);
        const w = swept*(.89+.35*bias);
        const nose = point(r,w,-fall*(.8+.74*hash(k,id,j+side)),needle,.83+.68*bias);
        const hinge = point(r-.024,w*.92,-fall*(.37+.26*s),needle,.79);
        g.faces.push(k%2 ? heel : bud,hinge,nose);
        if (detail===0 && k%2) {
          const tine = point(r+.017,w*1.07,-fall*(.59+.57*bias),needle,1.44);
          const budTip = point(r+.031,w*1.16,-fall*(.77+.63*bias),needle,1.08);
          g.faces.push(hinge,nose,tine,tine,hinge,budTip);
        }
      }
    }
  }
  if (near) for(let k=0;k<(detail===0 ? 5 : 2);k++) {
    const b = point(.94,.14*hash(k,id),-.028,needle,.88);
    const bud = point(1+.072*hash(id,k),hash(k,id,31)-.5,-.19*hash(id,k,89),needle,1.41);
    g.faces.push(leader,b,bud);
  }
}

// The far canopy keeps a broken silhouette with holes between whorls. It is
// modelled all the way around, including from above the trees on the ridge.
function treeline(g: Sculpture, snowfall: number, count: number) {
  const base = [g.point(-.24, -.8, -.18, bark), g.point(.24, -.8, -.18, bark), g.point(0, -.8, .23, bark)];
  g.cap(base, g.point(.14, 11, .04, bark));
  for (let i = 0; i < count; i++) {
    const arc = i * 2.39996;
    const dx = Math.cos(arc), dz = Math.sin(arc);
    const t = i / count, h = 1.28 + 9.52 * t;
    const r = (.37 + 1.88 * (1 - t) ** .81) * (.86 + .22 * hash(i, 24));
    const wing = (.57+.27*hash(i,19)) * r;
    const cap = g.point(.128, h + 2.69+.43*hash(i,108), 0, snow, (.21 + .39 * t) * snowfall);
    const left = g.point(.54*r*dx - wing*dz, h + .28, .54*r*dz + wing*dx, needle, 1.42);
    const right = g.point(.54*r*dx + wing*dz, h + .08, .54*r*dz - wing*dx, needle, .95);
    const tip = g.point(r*dx, h - .43 + .39 * hash(i, 27), r*dz, needle, .79);
    if (count<10) g.faces.push(cap, left, tip, cap, tip, right, left, right, tip);
    else {
      const bud = g.point(.73*r*dx-.084*dz,h+.55*hash(i,43),.73*r*dz+.084*dx,
        hash(i,90)>.73 ? needle : snow,.34*snowfall);
      const tassel = g.point(.69*r*dx-wing*.71*dz,h-.73,.69*r*dz+wing*.71*dx,needle,.66);
      g.faces.push(cap,left,bud,cap,bud,right,bud,tip,right,left,tassel,bud,bud,tassel,tip);
    }
  }
}

export function spruce(detail: number, snowfall: number) {
  const g = new Sculpture();
  if (detail >= 2) treeline(g, snowfall, detail === 2 ? 12 : 7);
  else {
    trunk(g, detail);
    const count = detail === 0 ? 60 : detail < 1 ? 40 : 24;
    for (let i = 0; i < count; i++) bough(g, Math.floor(i*60/count), detail, snowfall);
  }
  return g.finish();
}

// Avalanche blocks break along several planes. The lip of a softer stratum
// is undercut, leaving slate seams, short ice teeth and a separate snow hat.
export function outcrop(detail: number, snowfall: number) {
  const g = new Sculpture();
  const n = detail === 0 ? 13 : 7;
  const bands = detail === 0 ? [
    [-1.1,.76,.25], [-.11,1.035,.5], [.31,.94,1], [.374,.82,.27],
    [.442,.921,.54], [.79,.74,1], [.852,.59,.42], [.906,.651,.74],
  ] : [[-.9,.87,.54], [.36,1,.7], [.92,.66,.92]];
  let last: number[] = [];
  function ring(y: number, radius: number, color: Tint, shade: number) {
    const row: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i + .25 * hash(i, 36)) * Math.PI * 2 / n;
      const r = radius * (.79 + .35 * hash(i, 76));
      const x = r * Math.cos(a), z = r * Math.sin(a);
      row.push(g.point(x - y * .163, y + .183 * z - .113 * x + hash(i, 11) * .104,
        z, color, shade * (.63 + .54 * hash(i, 5))));
    }
    if (last.length) g.join(last, row);
    last = row;
  }
  for (const [h, radius, shade] of bands) ring(h, radius, granite, shade);
  const crown = snowfall > .35 ? snow : granite;
  ring(.962, .729, crown, .82);
  const lip = last;
  ring(1.074, .52, crown, 1);
  g.cap(last, g.point(-.14, 1.126, 0, crown));
  if (detail === 0 && snowfall > .35) {
    const ice: Tint = [.354, .56, .736];
    for (let i = 0; i < 11; i++) {
      const index = 1 + i % 3;
      const a = 3 * lip[index], b = 3 * lip[index + 1], u = hash(i, 37);
      const [x, y, z] = [0, 1, 2].map(j => g.positions[a + j] * (1 - u) + g.positions[b + j] * u);
      const r = .009 + .028 * hash(i, 57);
      const row: number[] = [];
      for (let j = 0; j < 4; j++) {
        row.push(g.point(x + r*Math.cos(j*1.571), y, z + r*Math.sin(j*1.571), ice, 1.08));
      }
      g.cap(row.reverse(), g.point(x, y - .12 - hash(i, 13) * .33, z, ice, .6));
    }
  }
  return g.finish();
}
