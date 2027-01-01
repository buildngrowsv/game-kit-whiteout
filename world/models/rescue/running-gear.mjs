import { hands, lerp, pivot, profile, steps, tau } from './forms.mjs';

// A cross-section through the 640 mm winter tyre. The contact solver
// deforms the whole assembly after roll, preserving its 320 mm radius.
const casing = [
  [-.079, .185], [-.091, .197], [-.101, .232], [-.099, .272],
  [-.091, .293], [-.078, .304], [-.043, .307], [0, .308],
  [.043, .307], [.078, .304], [.091, .293], [.099, .272],
  [.101, .232], [.091, .197], [.079, .185],
];
const lip = [[-.084, .188], [-.076, .192], [.079, .192], [.09, .193],
  [.093, .185], [.091, .179], [.078, .175], [.066, .162], [.057, .16]];
const dish = [[.045, .023], [.056, .024], [.071, .041], [.072, .075],
  [.065, .086], [.036, .129], [.034, .162], [.062, .168]];

function tyre(wheel, kit, sign) {
  const { near, patch, m, pin, random } = kit;
  const n = near ? 50 : 26;
  const polar = (x, r, a) => [x * sign, r * Math.cos(a), r * Math.sin(a)];
  const revolved = (mat, profile) => patch(wheel, mat, n, profile.length - 1,
    (u, v, i, j) => polar(...profile[j], u * tau), sign < 0, 4, 1);
  const hub = (mat, x0, x1, radius, pitchRadius = 0, a = 0, seg = 10) =>
    pin(wheel, mat, polar(x0, pitchRadius, a), polar(x1, pitchRadius, a), radius, radius, seg);
  const carcass = revolved(m.tyre, near ? casing : casing.filter((p, i) => i % 2 === 0));
  // A continuous strip around each sidewall avoids the old bright spots
  // repeating every quarter turn.
  const { uv: skin } = carcass.geometry.attributes;
  for (let i = 0; i < skin.count; i++)
    skin.setXY(i, skin.getX(i) * .437 + sign * .039, skin.getY(i) * .93);
  revolved(m.alloy, near ? lip : lip.filter((p, i) => i % 2 === 0));
  if (near) {
    revolved(m.slate, dish.slice(0, 5));
    revolved(m.slate, dish.slice(6));
  } else revolved(m.slate, [dish[0], dish[2], dish[4], dish[6], dish[7]]);
  hub(m.black, -.056, -.034, .163, 0, 0, near ? 34 : 18);
  hub(m.steel, .047, .086, .038, 0, 0, near ? 18 : 8);
  hub(m.slate, .086, .096, .026, 0, 0, 8);

  // Fold the steel around each real aperture. Neighbouring sectors meet
  // at the edges and the rolled throats expose the brake drum behind.
  const edge = [[.162, 0], [.162, .2], [.162, .4], [.162, .6], [.162, .8], [.162, 1],
    [.125, 1], [.086, 1], [.086, .8], [.086, .6], [.086, .4], [.086, .2], [.086, 0], [.125, 0]];
  for (let i = 0; i < 10; ++i) {
    const a = (i + .5) * tau / 10;
    const port = (u, layer) => {
      const t = (u - 2.5 / 14) * tau;
      const r = .122 + [.028, .026, .023][layer] * Math.cos(t);
      const x = .048 + [.001, .006, -.01][layer] - .403 * (r - .121);
      return polar(x, r, a + [.196, .181, .147][layer] * Math.sin(t));
    };
    if (near) {
      patch(wheel, m.slate, 14, 1, (u, v, k) => {
        if (v) return port(u, 0);
        const [r, t] = edge[k % 14];
        return polar(r === .162 ? .034 : r === .086 ? .065 : .044, r, a + (t - .5) * tau / 10);
      });
      patch(wheel, m.alloy, 14, 2, (u, v, k, j) => port(u, j));
    } else {
      patch(wheel, m.black, 7, 1, (u, v) =>
        v ? port(u, 1) : polar(.053, .121, a), sign < 0);
    }
    if (i % 2) continue;
    if (near) hub(m.black, .068, .076, .015, .055, a);
    hub(m.steel, .072, .088, .0105, .055, a, 6);
  }
  if (near) {
    revolved(m.tread, [[.093, .205], [.099, .208], [.097, .211]]);
    revolved(m.tread, [[.099, .257], [.104, .26], [.099, .265]]);
    revolved(m.alloy, [[.091, .182], [.094, .184], [.092, .187]]);
    hub(m.black, .073, .102, .004, .171, .33, 6);
    const wall = [[.197, .091], [.232, .101], [.272, .099], [.293, .091]];
    for (const arc of [.764, 4.79]) {
      patch(wheel, m.alloy, 4, 3, (u, v, i, j) =>
        polar([.092,.098,.098,.091][j], .176 + v * .018, arc + .167 * u));
    }
    for (let i = 0; i < 146; ++i) {
      const angle = random() * tau, r0 = .2 + random() * .074;
      const a = .004 + random() * .036, dr = .001 + random() ** 2 * .016;
      patch(wheel, i % 4 ? m.salt : m.slush, 1, 1, (u, v) => {
        const r = r0 + dr * v;
        return polar(profile(wall, r) + .0007, r, angle + a * u + .022 * v);
      }, sign < 0);
    }
    for (let i = 0; i < 32; ++i) {
      const a = tau * i / 32;
      patch(wheel, m.tread, 1, 2, (u, v) =>
        polar(.101 - .009 * v * v, .266 + v * .023, a + .043 * v + .066 * u), sign < 0);
    }
  }
  // Four interlocking rows of asymmetric chevrons, staggered to avoid one
  // continuous impact. Use true radial caps so the rolling radius is exact.
  const count = near ? 40 : 24, bands = near ? 4 : 2;
  for (let band = 0; band < bands; ++band) {
    const direction = band < bands / 2 ? -1 : 1;
    const inner = near && (band === 1 || band === 2);
    const shoulder = near && !inner;
    const lo = (inner || !near ? .003 : .044) * direction;
    const hi = (inner ? .039 : .087) * direction;
    for (let i = 0; i < count; ++i) {
      const phase = tau * (i + (inner ? 0 : -.349) + (direction < 0 ? .17 : 0)) / count;
      const pitch = tau / count;
      const point = (u, v, shell) => {
        // The shoulder curves over the edge to keep 156 mm of tread
        // across the road. Lug feet overlap the carcass.
        const x = shoulder ? direction * (u === .5 ? .078 : u === 1 ? .096 : .044) : lerp(lo, hi, u);
        const height = shoulder ? (u === .5 ? .3174 : u === 1 ? .291 : .32) : near ? .32 : .32 - .009 * u;
        const a = phase + pitch * (v * .724 - u * (inner ? .486 : .315));
        return polar(x * (shell ? 1 : .923), height - (shell ? 0 : .018), a);
      };
      const block = shoulder ? [[0, 0], [.5, 0], [1, 0], [1, 1], [.5, 1], [0, 1], [0, 0]]
        : [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
      patch(wheel, m.tyre, block.length - 1, 1, (u, v, k) => point(...block[k], v));
      const cap = patch(wheel, m.tread, shoulder ? 2 : 1, 1, (u, v) => point(u, v, 1), sign === direction);
      if (near) {
        // Fit shoulder sipes and compressed salt to the chord of each block.
        const packed = random() + Math.sin(phase * 4.02 + band) * .19;
        const dirt = packed > .93 ? m.salt : packed > .848 ? m.slush : m.black;
        const stripe = packed > .848 ? .192 : .085;
        patch(wheel, dirt, 2, 1, (u, v) => {
          const t = .064 + .866 * u, q = .32 + .156 * (u === .5 ? 1 : .04) + v * stripe;
          const p = cap.geometry.attributes.position;
          const stride = shoulder ? 3 : 2, k = t + q <= 1 ? 0 : stride + 1;
          return [0, 1, 2].map(j => {
            const sample = i => p.array[i * 3 + j];
            const height = (k ? t + q - 1 : 1 - t - q) * sample(k)
              + (k ? 1 - q : t) * sample(1) + (k ? 1 - t : q) * sample(stride);
            return j ? height * 1.0006 : height;
          });
        }, sign === direction);
        if (shoulder && packed > .61) {
          patch(wheel, packed > .918 ? m.slush : m.salt, 2, 1, (u, v) =>
            polar((.065 + .023 * u) * direction, .311 - .012 * u * u + random() * .003,
              phase + pitch * (.579 + .312 * v - .147 * u)), sign === direction);
        }
      }
      if (shoulder && (i + band) % 4 === 0) {
        const pt = point(.5, .415, 1);
        const p = pt.map((q, j) => j === 0 ? q : q * 1.006);
        pin(wheel, m.steel, pt, p, .0033, .003, 5);
      }
    }
  }
}

export function runningGear(root, body, kit) {
  const { near, m, pin, box, sweep } = kit;
  for (const z of [-1.2, 1.2]) {
    pin(body, m.slate, [-.559, .281, z], [.559, .281, z], .048, .048, 10);
    for (const s of hands) {
      const key = (z < 0 ? 'F' : 'R') + (s < 0 ? 'L' : 'R');
      const fork = pivot(root, 'suspension' + key, [.72 * s, .32, z]);
      const wheel = pivot(fork, 'wheel' + key);
      tyre(wheel, kit, s);
      // The upright moves with the suspension, the calliper never spins.
      pin(fork, m.slate, [0, 0, 0], [-s * .26, -.032, 0], .044, .034);
      box(fork, m.edge, [-s * .057, .011, .135], [.069, .122, .057], .012);
      if (!near) continue;
      pin(fork, m.alloy, [-s * .09, .003, 0], [-s * .129, .226, 0], .022, .018);
      pin(fork, m.slate, [-s * .122, .179, 0], [-s * .177, .393, 0], .033, .028);
      sweep(fork, m.edge, steps(39, t => [
        -s * (.134 + t * .035) + .046 * Math.cos(tau * 5.5 * t), .205 + .145 * t,
        .045 * Math.sin(tau * 5.5 * t),
      ]), .006, 4);
      for (const h of hands) {
        pin(body, m.black, [s * .39, .264, z + h * .16], [s * .63, .246, z], .027, .019);
      }
    }
  }
}
