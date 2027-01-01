// Val Serein. All the heights in this file, including the tops of the glaciers,
// are world metres. Wheels, foundations and the rendered mesh share this survey.
import { nearestRoad, roads, sites } from "../district";

// The nearest centre line only affects cut-and-fill within 42 metres.
// Reserve 48 m either side of every <=3 m survey leg on a 24 m grid.
// Outside those cells the relief and scatter need no spline search.
const cutCells = new Set<number>();
for (const road of Object.values(roads)) {
  for (const node of road.nodes) {
    const a = Math.floor(node.x/24), b = Math.floor(node.z/24);
    for (let i=a-2; i<=a+2; i++) {
      for (let j=b-2; j<=b+2; j++) cutCells.add(i*65536+j);
    }
  }
}
export function nearCut(x: number, z: number) {
  return cutCells.has(Math.floor(x/24)*65536+Math.floor(z/24));
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function hash(x: number, z: number, seed = 0) {
  let n = Math.imul(x, 0x1f1f3b3d) ^ Math.imul(z, 0x7e4a7c15) ^ seed;
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

export function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = x - i, v = z - j;
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), s), lerp(hash(i, j + 1), hash(i + 1, j + 1), s), t) * 2 - 1;
}

export function lakeRadius(x: number, z: number) {
  const u = (x + 154) / 114, v = (z + 112) / 232;
  return Math.sqrt(u * u + v * v)
    + noise(x / 73, z / 58) * .075 + noise(z / 24, x / 12) * .026 + noise(z / 5, x / 9) * .009;
}

// The narrow, flowing tailrace lies on a rock bench above the main ice
// field. A few centimetres of water wash over load-bearing ice. Its banks
// are part of the wheel survey, including the two tapering ends.
export const tailWater = -6.51;
export function tailSection(z: number) {
  const t = Math.min(1, Math.max(0, (-z - 36) / 180));
  const centre = -49 - 19 * Math.sin(t * 3.86) - 3.2 * noise(z / 32, 12);
  const width = (24.5 + 3.3 * noise(z / 25, 76)) * Math.sqrt(1 - (t * 2 - 1) ** 4);
  // Three rock spurs retain deep, quiet coves below the western hamlet.
  const flank = 6.6 * ease(10,0,Math.abs(z+102)) + 8.4 * ease(14,0,Math.abs(z+146))
    + 4.4 * ease(9,0,Math.abs(z+173)) - 3.8 * ease(11,0,Math.abs(z+126));
  const left = centre - width * (1 + .11 * noise(z / 11, 9) + .046 * noise(z / 3.4, 66)) + flank;
  const right = centre + width * (1 + .12 * noise(z / 14, 47) + .028 * noise(z / 4, 365));
  return {left, right};
}

export function tailDistance(x: number, z: number) {
  if (z > 10 || z < -262 || x < -154 || x > 20) return Infinity;
  const {left, right} = tailSection(z);
  const side = Math.max(left - x, x - right);
  return z > -36 || z < -216 ? Math.hypot(side, Math.max(z+36, -216-z)) : side;
}

export function isFrozenLake(x: number, z: number) {
  // The abutment cuts through the original shoreline. Tyres should change
  // compound response only where the reservoir is actually exposed.
  if (x <= -286 || x >= -22 || z >= 150 || z <= -375) return false;
  if (tailDistance(x,z) <= 0) return sampleGround(x,z) < tailWater;
  return lakeRadius(x, z) <= 1 && sampleGround(x, z) < -28.95;
}

// Positions of the glacial horns. The main pair split the sunset as you enter
// the gallery. Ridges overlap like tiles so the profile changes in reverse.
const horns = [
  // x, z, height, half-width in X and Z, skew of the main arête
  [-555, -1734, 474, 452, 516, .58], [-425, -2010, 494, 520, 740, -.31],
  [-850, -1565, 560, 524, 606, -.66], [-648, -1270, 291, 329, 558, -.42],
  [-1335, -1613, 703, 628, 580, .32], [-1170, -972, 420, 543, 396, -.63],
  [-850, -552, 354, 400, 640, .48], [-1420, -234, 678, 650, 642, .25],
  [-935, 307, 494, 560, 368, -.73], [-676, 497, 359, 317, 465, .47],
  [-456, 1014, 471, 690, 506, .24], [652, 1320, 571, 478, 717, -.44],
  [279, 1112, 399, 513, 625, .88], [941, 541, 686, 620, 611, .32],
  [1090, 5, 465, 382, 550, .36], [830, -346, 498, 314, 433, -.62],
  [1340, -577, 684, 578, 541, .45], [1023, -779, 534, 566, 534, -.41],
  [1174, -1334, 758, 611, 530, .64], [860, -1764, 575, 437, 680, -.35],
  [366, -2180, 614, 494, 680, .46], [23, -1996, 389, 428, 445, -.82],
  [-108, -2559, 757, 911, 866, .77], [-1092, -2608, 779, 678, 698, -.67],
];

// Signed distance from the open basin. The spillway has its own, closer scarp.
export function rim(x: number, z: number) {
  return Math.max(-x - 358, x - 465, -z - 1510, z - 250);
}

function alps(x: number, z: number, edge: number) {
  const u = x + 46 * noise(z / 167, x / 226) + 15 * noise(x / 68, z / 97);
  const v = z + 64 * noise(x / 289, z / 114) + 25 * noise(z / 61, x / 92);
  let spine = 0;
  for (const [px, pz, h, rx, rz, skew] of horns) {
    if (Math.abs(u - px) > rx * 1.8 || Math.abs(v - pz) > rz * 1.4) continue;
    const b = (v - pz) / rz, a = (u - px) / rx + skew * b;
    const weathering = hash(px,pz,17);
    const flank = Math.max(Math.abs(a) + (.29 + .22*weathering) * Math.abs(b),
      (.53 - .24*weathering) * Math.abs(a) + Math.abs(b));
    const cornice = Math.max(0,.045+.087*weathering-flank);
    spine = Math.max(spine, h * (1 - flank - cornice*weathering*.53));
  }
  // Fold finer gullies into the flanks, not into the flat lakebed.
  const fold = (p: number, q: number) => 1 - 2 * Math.abs(noise(p, q));
  const flutes = 72 * fold(u / 128, v / 192) + 35 * fold((u + v * .42) / 64, v / 107)
    + 19 * fold((u - v * .4) / 32, v / 39) + 9 * fold(u / 17, v / 26);
  const sill = 56 + 162 * ease(65, 750, edge) + 101 * noise(x / 380, z / 313);
  return Math.max(10, Math.max(sill, spine) + flutes * (.56 + .44 * ease(90, 300, edge)));
}

function valley(x: number, z: number) {
  const low = -z * .017 + 4 * noise(x / 137, z / 141);
  const couloir = noise(x / 44.5, z / 55.2);
  const ridge = ease(44, 186, x + couloir * 12)
    * ease(-1318, -946, z) * ease(-245, -536, z);
  const moat = ease(10, -254, x) * ease(-1201, -710, z);
  const drift = noise(x / 8, z / 10) * .36 + noise((x + z * .32) / 3, z / 6) * .14;
  let y = low + ridge * (54 + 14 * noise(x / 127, z / 107)) - 12 * moat
    + couloir * (4 + 8 * ridge) + 1.4 * noise(z / 18, x / 21) + drift;

  // Benches for the chalet meadow and the maintenance depot.
  const village = ease(-257, -174, x) * ease(176, 100, x) * ease(-1550, -1470, z) * ease(-1028, -1107, z);
  const depot = ease(-81, -30, x) * ease(239, 182, x) * ease(-35, 13, z) * ease(245, 187, z);
  y = lerp(y, -1.14 - .0175 * z + .004 * x + drift * .51, village);
  y = lerp(y, .028 * x + .004 * z + drift * .53, depot);

  const shore = lakeRadius(x, z);
  y = lerp(-29, y, ease(1, 1.56, shore));
  // A tongue of glacial till above the west crash barrier supports a stand
  // of mature trees. Its steep toe runs right down to the reservoir.
  const tongue = ease(-57,-24,z) * ease(67,34,z) * ease(-44,-23,x) * ease(1.015,1.104,shore);
  y = lerp(y,-2.4 + .086 * (x+19) + .93 * couloir + drift, tongue);
  // Terrace on the far bank, with a rock tooth carrying the west abutment.
  const shelf = ease(-440, -353, x) * ease(-254, -288, x) * ease(-341, -254, z) * ease(30, -52, z);
  y = lerp(y, -21 - (x + 290) * .175 + drift + couloir * .6, shelf);
  const bank = tailDistance(x,z);
  if (bank < 45) {
    const bed = tailWater - .118 + drift * .04;
    const pack = .68 + .33 * noise(z / 7, x / 9) + drift * .34;
    const headland = ease(-63,-88,x) * ease(-70,-105,z) * ease(-208,-179,z);
    const moraine = (1.6 + 1.3 * couloir + headland*(2.53+1.43*noise(x/19,z/14))) * ease(2.2, 10, bank);
    const race = bed + pack * ease(-1.03, 2.8, bank) + moraine;
    const fade = 22 + 23 * ease(-35,-79,x);
    y = lerp(race, y, ease(5, fade, bank));
    // On the road side the cut rises to the gallery, with no second
    // depression between the strip of moving water and its service road.
    const spur = ease(-57,-34,x) * ease(-36,-58,z) * ease(-233,-202,z);
    y = lerp(y, Math.max(y,race), spur * ease(45,29,bank));
  }
  const dx = (x + 58 + 3.3 * noise(x / 19, z / 12)) / 32;
  const dz = (z + 248 + 6.2 * noise(x / 17, z / 31)) / 53;
  const abutment = ease(1, 0, Math.sqrt(dx * dx + dz * dz));
  return lerp(y, 30 + couloir * 4 + 5 * noise(x / 11, z / 18), abutment);
}

// Extend the gallery's profile out behind the face, including where a point
// becomes nearer to the depot road. Switching centre lines there cuts a deep
// discontinuity into the same rock buttress.
function valleyBank(x: number, z: number) {
  const axis = roads.valley.nodes;
  let lo = 0, hi = axis.length - 1;
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1;
    if (axis[mid].z > z) lo = mid;
    else hi = mid;
  }
  const a = axis[lo], b = axis[hi], t = (z - a.z) / (b.z - a.z);
  const yaw = lerp(a.yaw, b.yaw, t);
  const dx = x - lerp(a.x, b.x, t);
  return { d: dx * Math.cos(yaw), s: lerp(a.s, b.s, t), y: lerp(a.y, b.y, t) };
}

export function sampleGround(x: number, z: number): number {
  const edge = rim(x, z);
  if (edge >= 350) return alps(x, z, edge);
  const road = nearCut(x,z) ? nearestRoad(x,z) : null;
  if (road && road.distance <= road.width / 2 + 1.7) return road.y - .1;
  let y = valley(x, z);
  if (edge > -30) y = lerp(y, alps(x, z, edge), ease(-30, 350, edge));
  if (edge > 169) return y;

  // The concrete gallery sits at the foot of a sheer rock face. Anchor its
  // right side in granite and taper away before the depot and pass junctions.
  if (z < 0 && z > -352 && x > 0) {
    const scarp = ease(0, -73, z) * ease(-352, -206, z);
    const wall = x - 5 - 50 * ease(-37, -190, z);
    const buttress = 214 + 36 * noise(x / 120, z / 98) + 17 * noise(z / 37, x / 65);
    y = lerp(y, buttress, scarp * ease(22, 188, wall));
  }
  if (x > 0 && x < 190 && z < 0 && z > -305) {
    const bank = valleyBank(x, z);
    if (bank.d > 0 && bank.d < 113) {
      const span = ease(7, 38, bank.s) * ease(295, 219, bank.s);
      const gneiss = 12 * noise(x / 13, z / 16) + 6 * noise(x / 6, z / 7);
      const flank = Math.max(0, bank.d - 18.5) * 1.38 + gneiss * ease(18, 46, bank.d);
      y = lerp(y, bank.y - .1 + flank, span * ease(113, 74, bank.d));
    }
  }

  // The crowned, ploughed surface and piles are drawn by the road owner.
  if (!road || road.distance > 42) return y;
  const d = road.distance, shoulder = road.width / 2 + 1.7;
  const yard = road.id === "ridge" ? Math.min((x-sites.lodge.x)**2 + (z-sites.lodge.z)**2, (x-sites.relay.x)**2 + (z-sites.relay.z)**2)
    : road.id === "lake" ? Math.min((x-sites.crew.x)**2 + (z-sites.crew.z)**2, (x-sites.tram.x)**2 + (z-sites.tram.z)**2) : Infinity;
  const inhabited = road.id === "village" || road.id === "depot" ? 1 : ease(48, 25, Math.sqrt(yard));
  const lip = lerp(shoulder, 19, inhabited);
  // Wind loads the back of the cut in continuous tongues of powder. The
  // wheel surface and the terrain share this relief and its tapered toes.
  const scour = d < 15 ? .39 * noise((x+.28*z)/2.54,z/3.73) + .28 * noise(z/5.12,x/4.11) : 0;
  const bank = .31 * (1 - inhabited * .94) * (1 + .51*noise(x / 5, z / 6) + scour)
    * ease(shoulder, shoulder + 2.82, d) * ease(15, 9.5, d);
  y = lerp(road.y - .1, y, ease(lip, lerp(26,42,inhabited), d)) + bank;
  // A frost-shattered slab rises behind the lamp service path at the
  // gallery entrance. It breaks into a steeper buttress at the outer door.
  if (road.id === "valley" && road.offset > 12 && road.s > 20 && road.s < 64) {
    const exposure = ease(20,31,road.s)*ease(64,47,road.s)*ease(41,29,d);
    const toe = 13.13 + .56*noise(x/6,z/5);
    const ribs = .97 + .38*noise(x/6.3,z/7) + .23*noise(z/2.5,x/3.8);
    const ramp = .94*Math.max(0,d-toe)*ribs + 1.53*ease(14,16.9,d);
    y = lerp(y, Math.max(y,road.y + ramp), exposure*ease(12,13.7,d));
  }
  // South of the buttress the exposed roots occupy a shallow shelf. Carry
  // the snow up behind the bole and down into the path, with a shallow
  // melt hollow at the trunk. The shelf is beyond the service corridor.
  if (x > 13.5 && x < 27 && z > -30 && z < -12) {
    const apron = ease(13.5,17,x)*ease(27,21,x)*ease(-30,-24.4,z)*ease(-12,-18,z);
    const u = x - 19.4, v = z + 23;
    const r = Math.hypot(u+.19*v,v*.87);
    const trunk = .182*ease(2.58,.91,r)*ease(.19,.84,r);
    const powder = .32+.055*u-.037*v + .103*noise(x/2.24,z/2.7) + .044*noise(z/1.08,x/.86);
    y = lerp(y,powder+trunk,apron);
  }
  return y;
}
