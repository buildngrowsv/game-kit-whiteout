import { expression } from './face.mjs';
import { hands, steps, tau, along, pivot } from './forms.mjs';

// The driver stays in the seat. Use the column as the construction datum so
// the grip and the gloves still meet if cockpit proportions change.
export const steeringPoint = (x, y, z = 0) => [
  -.352 + x, .986 + y * .783 + z * .621, -.254 - y * .621 + z * .783,
];

export function driver(body, kit) {
  const { near, m, sweep, pin, box, patch } = kit;
  const x = -.352;
  // Author the wheel, hands and head in cabin coordinates. Rebase each
  // assembly at its own articulated pivot before export.
  function frame(name, at) {
    const joint = pivot(body, name, at);
    return pivot(joint, name + "Template", at.map(v => -v));
  }
  const head = frame("driverHead", [x, 1.11, .045]);
  const column = frame("column", steeringPoint(0, 0));
  let support = body;
  const pt = (a, b, c) => [x + a, b, c];

  // Lofts are measured at the chin, jaw, nose bridge, temples and crown.
  // An elliptical cross-section flattens towards the face, rounding at the back.
  function form(mat, rings, power = 1) {
    return patch(support, mat, near ? 24 : 12, rings.length - 1, (u, v, i, j) => {
      const [y, width, depth, offset] = rings[j];
      const sin = Math.sin(u * tau), cos = Math.cos(u * tau);
      return pt(sin * width, y, offset - depth * Math.sign(cos) * Math.abs(cos) ** (cos > 0 ? power : 1));
    }, true);
  }

  // Cold-weather smock, folded collar and a charcoal shoulder harness.
  form(m.parka, [[.781, .154, .111, .106], [.904, .186, .131, .091],
    [.965, .202, .129, .081], [1.028, .191, .121, .079], [1.055, .16, .107, .081],
    [1.077, .098, .088, .079], [1.088, .049, .058, .067]], .73);
  form(m.black, [[1.039, .116, .095, .057], [1.063, .125, .111, .058],
    [1.089, .12, .107, .06], [1.109, .108, .094, .065], [1.12, .074, .067, .069]]);
  form(m.fleece, [[1.061, .118, .107, .061], [1.068, .117, .113, .062],
    [1.082, .119, .112, .065], [1.089, .102, .102, .068]]);
  pin(body, m.skin, pt(0, 1.061, .057), pt(0, 1.165, .036), .063, .058);
  support = head;
  expression(head, kit, pt);
  // Rolled brim, double reflective thread and a gathered navy wool crown.
  form(m.fleece, [[1.221, .083, .1, .034], [1.229, .091, .106, .035],
    [1.249, .093, .11, .038], [1.265, .091, .105, .042], [1.291, .088, .1, .051],
    [1.316, .074, .079, .061], [1.331, .047, .055, .074],
    [1.336, .019, .027, .086], [1.339, .001, .001, .09]]);
  form(m.stripe, [[1.238, .094, .111, .038], [1.245, .094, .111, .038]]);
  form(m.parka, [[1.252, .094, .111, .038], [1.261, .094, .11, .04]]);

  // The bronze snow goggles sit above the hat band while driving.
  const shield = (t, y, z = 0) => pt(.089 * t, y + .086,
    -.081 + .054 * t ** 2 + .042 * t ** 8 + z);
  patch(head, m.black, near ? 22 : 8, 2, (u, v) => {
    const t = u * 2 - 1;
    return shield(t, 1.181 + .041 * v + .006 * t ** 2 + .009 * Math.exp(-80 * t * t));
  }, true);
  for (const s of hands) {
    const seam = [[.128, 1.069, .108], [.143, 1.078, .032], [.121, 1.057, -.014],
      [.087, 1.036, -.036], [.019, .989, -.059]];
    patch(body, m.parka, 4, seam.length - 1, (u, v, i, j) => {
      const [a, b, c] = seam[j];
      return pt((a + .021 * u - .016 * v * u) * s, b - .053 * u, c + .014 * u * u - .008 * Math.sin(u * Math.PI));
    }, s < 0);
    sweep(body, m.edge, seam.map(([a, b, c]) => pt(s * a, b, c)), .004);
    if (near) {
      const line = steps(9, u => pt((.047 + u * .109) * s, .983 + .024 * u,
        -.048 + .037 * u ** 2));
      sweep(body, m.stripe, line, .007);
    }
    const shoulder = pt(.17 * s, 1.023, .081), elbow = pt(.233 * s, .922, -.069);
    const grip = steeringPoint(.15 * s, .087);
    const wrist = along(elbow, grip, .814);
    const sleeve = [shoulder, along(shoulder, elbow, .16), along(shoulder, elbow, .46),
      along(shoulder, elbow, .598), along(shoulder, elbow, .64), along(shoulder, elbow, .77),
      elbow, along(elbow, grip, .13), along(elbow, grip, .195), along(elbow, grip, .24),
      along(elbow, grip, .411), along(elbow, grip, .54), along(elbow, grip, .61),
      along(elbow, grip, .66), along(elbow, grip, .69), wrist];
    const cloth = sweep(column, m.parka, sleeve, [.063, .071, .068, .068, .061, .071,
      .066, .054, .063, .058, .051, .046, .054, .051, .046, .035], near ? 15 : 7);
    cloth.userData.sleeve = true;
    const piping = sweep(column, m.stripe, [along(elbow, grip, .461), along(elbow, grip, .555)],
      [.053, .051], near ? 13 : 7);
    piping.userData.sleeve = true;
    pin(column, m.belt, along(elbow, grip, .733), wrist, .044, .039);
    if (near) {
      for (const h of hands) {
        const p = sweep(column, m.edge, [.24,.32,.415,.59,.73].map(t => {
          const a = along(elbow, grip, t);
          return [a[0] + s * h * (.06 - t * .02), a[1] + .007, a[2]];
        }), .0025, 4);
        p.userData.sleeve = true;
      }
    }
    // The driver's palms bear on the top of the rim. The fingertips
    // turn around the same tilted circle as the steering wheel itself.
    const around = (a, radius, z) => steeringPoint(s * radius * Math.cos(a), radius * Math.sin(a), z);
    sweep(column, m.hide, [wrist, along(wrist, grip, .47), around(.524, .187, .013),
      around(.524, .193, -.005), around(.524, .191, -.013)],
      [.035, .035, .032, .026, .015], near ? 16 : 7);
    sweep(column, m.hide, [along(wrist, grip, .53), around(.602, .148, .021),
      around(.685, .147, .012), around(.731, .151, .001), around(.742, .155, -.004)],
      [.021,.017,.014,.009,.004], near ? 10 : 6);
    for (let i = 0; i < 4; ++i) {
      const theta = .364 + .109 * i, n = near ? 12 : 5;
      const finger = (t, edge = 0) => {
        const a = -.445 + t * (3.638 - .093 * Math.abs(2 - i));
        const r = .024 + .002 * Math.sin(t * 4.23) + edge;
        return around(theta + .014 * t, .173 + r * Math.cos(a), -r * Math.sin(a));
      };
      sweep(column, m.hide, steps(n, t => finger(t)), steps(n, t =>
        (.0111 - .00052 * Math.abs(2 - i)) * (1 - .69 * t ** 8)), near ? 10 : 5);
      if (near) {
        for (const t of [.28, .539]) {
          const path = steps(5, q => {
            const p = finger(t + .018 * Math.sin(q * Math.PI), .006 + .004 * Math.sin(q * Math.PI));
            const h = (q - .5) * .015;
            return [p[0] - s * .47 * h, p[1] + .69 * h, p[2] - .55 * h];
          });
          sweep(column, m.belt, path, .0009, 4);
        }
      }
    }
    if (near) {
      // Protective leather wraps on the palm, stitched finger guards and
      // tension folds on the outside of each gauntlet.
      for (let i = 0; i < 3; ++i) {
        const t = .741 + .042 * i, n = along(elbow, grip, t);
        sweep(column, m.slate, steps(8, u => [n[0] + s * .041 * Math.sin(Math.PI * u),
          n[1] + .037 * Math.cos(Math.PI * u), n[2] + .012 * Math.cos(Math.PI * u)]), .0023, 4);
      }
      // Smoked bronze visor facets and glints, gold ear cup selector.
      sweep(head, m.black, [shield(s * .954, 1.203), pt(.092 * s, 1.281, .063),
        pt(.079 * s, 1.277, .108), pt(.046 * s, 1.272, .139), pt(0, 1.272, .146)], .008);
      patch(head, m.visor, 10, 3, (u, v) => {
        const q = (.103 + u * .788) * s;
        return shield(q, 1.186 + .031 * v + .004 * q ** 2, -.002);
      }, s === 1);
      sweep(head, m.alloy, steps(8, t => shield(s * (.354 + .414 * t), 1.209 + .004 * t, -.003)), .0013, 4);
      for (const [mat, a, b, r] of [[m.black, .071, .096, .043],
        [m.slate, .092, .115, .038], [m.edge, .114, .119, .029], [m.alloy, .118, .122, .013]]) {
        pin(head, mat, pt(s * a, 1.183, .032), pt(s * b, 1.183, .032), r, r, 18);
      }
      sweep(head, m.slate, [pt(.103 * s, 1.201, .039), pt(.104 * s, 1.251, .041),
        pt(.084 * s, 1.298, .046), pt(.051 * s, 1.332, .056), pt(0, 1.341, .065)], .009);
    }
  }
  if (!near) return column;
  // The headset mic follows his head, the coiled lead has slack down to the radio.
  sweep(head, m.black, [pt(-.106, 1.181, .038), pt(-.106, 1.15, -.016),
    pt(-.095, 1.132, -.052), pt(-.056, 1.127, -.089), pt(-.03, 1.127, -.093)], .004);
  box(head, m.slate, pt(-.025, 1.127, -.093), [.04, .019, .021], .008);
  sweep(body, m.black, steps(44, t => pt(-.094 - .043 * t + .006 * Math.sin(14 * tau * t),
    1.156 - .155 * t, .035 - .075 * t + .006 * Math.cos(14 * tau * t))), .003, 5);
  const belt = [pt(-.326, 1.251, .506), pt(-.282, 1.15, .353), pt(-.22, 1.107, .171), pt(-.147, 1.074, .041),
    pt(-.096, 1.038, -.038), pt(-.03, .979, -.06), pt(.063, .901, -.063),
    pt(.161, .836, .024)];
  patch(body, m.black, 1, belt.length - 1, (u, v, i, j) => {
    const [a, b, c] = belt[j];
    return [a + (u - .5) * .028, b + (u - .5) * .035, c];
  });
  box(body, m.slate, pt(-.15, 1.02, -.019), [.054, .085, .032], .009, [.172, .226, -.088]);
  return column;
}
