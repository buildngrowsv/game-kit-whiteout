import { Float32BufferAttribute } from 'three';
import { hands, lerp, profile, steps, tau } from './forms.mjs';

// The same continuous skin carries the eyelids, jaw, cheek and nasal bridge.
const skull = [
  [1.101, .008, .014, -.026], [1.106, .027, .042, -.016],
  [1.115, .045, .071, .001], [1.13, .061, .087, .016],
  [1.162, .076, .094, .023], [1.183, .081, .092, .024],
  [1.202, .079, .096, .029], [1.227, .083, .098, .031], [1.259, .079, .093, .039],
  [1.283, .065, .079, .04], [1.298, .036, .043, .045], [1.304, .002, .004, .049],
];
const sections = [1, 2, 3].map(k => skull.map(row => [row[0], row[k]]));
const furrow = t => Math.exp(-t * t);
function surface(y, x) {
  const [width, depth, z] = sections.map(rings => profile(rings, y));
  const b = Math.abs(x);
  const muscle = (x0, y0, w, h) => furrow((b - x0) / w) * furrow((y - y0) / h);
  const cheek = .0072 * muscle(.043, 1.174 - .039 * x, .021, .017)
    - .0037 * muscle(.049, 1.151, .018, .018);
  const socket = -.0056 * muscle(.031, 1.193, .021, .012)
    + .0074 * muscle(.025, 1.209, .027, .012)
    + .0028 * muscle(.032, 1.185, .018, .004)
    - .0019 * muscle(.03, 1.181, .017, .003);
  const nose = .017 * muscle(0, 1.17, .01, .031)
    + .0114 * muscle(0, 1.16, .011, .009) + .013 * muscle(.012, 1.156, .006, .006)
    - .0022 * muscle(.019, 1.155, .004, .009);
  const lip = .004 * muscle(.006, 1.142, .015, .004) + .004 * muscle(0, 1.136, .016, .003)
    - .0026 * muscle(.022, 1.139, .004, .005) - .0016 * muscle(0, 1.131, .017, .004);
  return z - depth * Math.max(0, 1 - (x / width) ** 2) ** .34 - cheek - socket - nose - lip;
}

export function expression(head, kit, pt) {
  const { m, near, patch, pin, sweep, random } = kit;
  const face = (x, y, d = 0) => pt(x, y, surface(y, x) - d);
  const colour = [];
  const front = near ? 56 : 14, back = near ? 12 : 6;
  const levels = near ? [...steps(38, t => lerp(1.101, 1.218, t)),
    1.227, 1.239, 1.259, 1.283, 1.298, 1.304] : skull.map(r => r[0]);
  const bust = patch(head, m.skin, front + back, levels.length - 1, (u, v, i, j) => {
    const y = levels[j], [width, depth, z] = sections.map(r => profile(r, y));
    const arc = Math.PI * (i <= front ? i / front - .5 : .5 + (i - front) / back);
    const a = i <= front && near ? arc - .208 * Math.sin(2 * arc) : arc;
    const x = width * Math.sin(a);
    const point = i <= front ? face(x, y) : pt(x, y, z - depth * Math.cos(a));
    // Clipped beard rises from the chin to the sideburns.
    const boundary = 1.131 + .044 * Math.abs(Math.sin(a)) ** 3
      + .009 * furrow((Math.abs(x) - .026) / .011);
    const beard = Math.max(0, Math.min(1, (boundary - y + random() * .0042) / .01));
    // Cold-flushed cheeks under the goggle band. Recesses retain their
    // colour when the radio and windscreen briefly reflect the beacon.
    const mask = (x0, y0, w, h) => furrow((Math.abs(x) - x0) / w) * furrow((y - y0) / h);
    const recess = .55 * mask(.03, 1.2, .023, .009) + .33 * mask(.027, 1.184, .017, .007)
      + .27 * mask(.017, 1.16, .005, .015) + .43 * mask(.009, 1.152, .011, .004)
      + .36 * mask(.046, 1.229, .065, .009) + .25 * mask(.05, 1.147, .013, .012);
    const shade = (1 - beard * (.86 + random() * .1)) * (1 - Math.min(.8, recess));
    const red = mask(.04, 1.17, .026, .019) + .7 * mask(0, 1.161, .015, .012);
    colour.push(shade, shade * (.99 - .225 * red), shade * (.99 - .17 * red));
    return point;
  }, true, 1.4, .95);
  bust.geometry.setAttribute('color', new Float32BufferAttribute(colour, 3));

  for (const side of hands) {
    const g = (x, y, d) => face(side * x, y, d);
    const eyeLine = 1.193 + side * .00053;
    const lid = (t, h, d) => {
      const q = Math.max(0, Math.sin(Math.PI * t)) ** .84;
      return g(.0158 + t * .031, eyeLine + .0014 * t + q * h, .0011 + d * q);
    };
    const ball = patch(head, m.whites, near ? 12 : 5, 4, (u, v) =>
      lid(u, -.0037 + .0088 * v, .0023 + .0016 * Math.sin(Math.PI * v)), side > 0);
    const tone = [], uv = ball.geometry.attributes.uv;
    for (let i = 0; i < uv.count; ++i) {
      const shade = .43 + .48 * Math.sin(Math.PI * uv.getX(i)) * (1 - uv.getY(i) ** 2);
      tone.push(shade, shade, shade);
    }
    ball.geometry.setAttribute('color', new Float32BufferAttribute(tone, 3));
    const iris = (a, r, z) => g(.0312 + r * Math.sin(tau * a),
      eyeLine + .00135 + r * Math.cos(tau * a), z);
    patch(head, m.beard, near ? 14 : 6, 1,
      (u, v) => iris(u, .00485 * v, .0055 - .0009 * v));
    if (near) {
      patch(head, m.black, 12, 1, (u, v) => iris(u, .00281 * v, .0058));
      pin(head, m.stripe, iris(.148 * side, .0027, .005), iris(.148 * side, .0027, .006), .00084);
      for (const h of hands) {
        const tint = [];
        const surface = patch(head, m.skin, 18, 6, (u, v) => {
          const hollow = furrow((v - .74) / .16) * Math.sin(Math.PI * u);
          const gain = .82 - (h > 0 ? .31 : .14) * hollow - .22 * (1 - v) ** 3;
          tint.push(gain, gain * (.84 + .16 * v), gain * (.78 + .22 * v));
          const margin = h > 0 ? .0046 : .0036;
          return lid(u, h * (margin + v * .006), .0038 - .0058 * v ** 2 - .0011 * hollow);
        }, side === h);
        surface.geometry.setAttribute('color', new Float32BufferAttribute(tint, 3));
      }
      sweep(head, m.beard, steps(10, t => lid(t, .0046, .004)),
        steps(10, t => .00039 + .00046 * Math.sin(t * Math.PI)), 4);
      for (let j = 0; j < 68; ++j) {
        const x = .009 + .054 * random();
        const y = 1.126 + .013 * random() + .019 * (x / .063) ** 3;
        if (x >= profile(sections[0], y)) continue;
        patch(head, j % 3 ? m.beard : m.belt, 1, 1, (u, v) =>
          g(x + .0008 * u, y - v * .0021, .00044));
      }
      // Individual outward-growing hairs break the eyebrow silhouette.
      for (let i = 0; i < 20; i++) {
        const u = (i + .32) / 20, x = .01 + .044 * u;
        const y = eyeLine + .0089 + .0064 * Math.sin(u * 2.97) + .002 * u;
        const reach = .0049 + .0013 * Math.sin(12.8 * u + side);
        sweep(head, m.beard, [g(x, y, .0023), g(x + .0012, y + reach * .66, .00291),
          g(x + .0019 + .0027 * u, y + reach, .0027)], [.00022, .00043, .000083], 3);
      }
    }
    patch(head, m.beard, near ? 12 : 5, 2, (u, v) =>
      g(.01 + .044 * u, eyeLine + .011 + .0064 * Math.sin(u * 2.97) + .002 * u
        + .006 * (v - .5) * Math.sin(.309 + 2.766 * u) ** .49, .002 + .00052 * Math.sin(v * Math.PI)), side > 0);
    const moustache = steps(near ? 9 : 4, t => g(.024 * t, 1.146 - .0062 * t ** 3, .002));
    sweep(head, m.beard, moustache, moustache.map((_, i) =>
      .0031 - .00167 * (i / (moustache.length - 1)) ** 4), near ? 6 : 4);
    if (near) {
      patch(head, m.belt, 8, 1, (u, v) =>
        g(.005 + .007 * u, 1.153 + v * .0016 * Math.sin(u * Math.PI), .00054));
      sweep(head, m.belt, steps(10, u => g(.021 * u, 1.139 - .00078 * u, .0004)),
        .00105, 4);
      for (let i = 0; i < 9; ++i) {
        const x = .082 + random() * .004;
        sweep(head, m.beard, [pt(side * x, 1.246, -.004 + .004 * i), pt(side * .084, 1.221, .002 + .003 * i),
          pt(side * .079, 1.183 + .023 * random(), .003 * i)], [.003, .0039, .0006], 4);
      }
    }
  }
}
