import { crust, icicle, lampCrust } from './weather.mjs';
import { driver, steeringPoint as wheel } from './pilot.mjs';
import { hands, lerp, steps, tau } from './forms.mjs';

export function interior(body, kit) {
  const { near, m, box, pin, sweep } = kit;
  box(body, m.black, [0, .874, -.616], [1.457, .165, .365], .043);
  box(body, m.black, [0, .9, 1.257], [1.426, .083, .857], .027);
  box(body, m.slate, [0, .948, .803], [1.265, .209, .217], .056, [.198, 0, 0]);
  for (const s of hands) {
    const x = s * .354;
    box(body, m.seat, [x, .939, .291], [.485, .418, .146], .06, [.225, 0, 0]);
    box(body, m.slate, [x, 1.209, .371], [.32, .172, .128], .048, [.144, 0, 0]);
    if (near) {
      for (const h of hands) {
        pin(body, m.steel, [x + h * .096, 1.1, .336], [x + h * .096, 1.207, .361], .01);
        box(body, m.slate, [x + h * .199, .959, .218],
          [.098, .348, .137], .039, [.218, h * .18, -.066 * h]);
      }
      for (let i = -3; i <= 3; ++i) {
        const y = .993 + .035 * i;
        box(body, m.slate, [x, y, .225 + (y - .993) * .22], [.306, .009, .018], .004);
      }
      // Upper belt guide at B-pillar. Lower section disappears into its reel.
      box(body, m.black, [s * .678, 1.251, .506], [.053, .071, .043], .017);
      box(body, m.black, [s * .673, 1.066, .475], [.027, .359, .048], .007, [.17, 0, 0]);
      box(body, m.black, [x, 1.028, .792], [.279, .159, .149], .041);
      // Dash vents with deep recesses and horizontal vanes.
      for (const xx of [s * .094, s * .631]) {
        box(body, m.slate, [xx, .912, -.429], [.137, .046, .017], .006);
        for (let i = -1; i <= 1; ++i)
          box(body, m.black, [xx, .912 + i * .011, -.419], [.127, .005, .008]);
      }
    }
  }

  // Cockpit of a pre-airbag municipal car. Two main dials and a short stalk.
  const column = driver(body, kit);
  pin(body, m.black, wheel(0, 0, -.23), wheel(0, 0), .048);
  sweep(column, m.black, steps(near ? 28 : 14, t =>
    wheel(.173 * Math.cos(t * tau), .173 * Math.sin(t * tau))), .016);
  box(column, m.slate, wheel(0, 0), [.174, .074, .044], .012, [-.67, 0, 0]);
  for (const h of hands) pin(column, m.black, wheel(h * .067, 0), wheel(h * .171, -.02), .02);
  if (!near) return;
  box(body, m.slate, [-.35, .967, -.501], [.383, .127, .202], .037);
  for (const x of [-.432, -.276]) {
    pin(body, m.black, [x, .967, -.417], [x, .967, -.391], .059, .056, 16);
    pin(body, m.paint, [x, .967, -.389], [x - .025, .997, -.389], .005, .002);
    for (let i = -5; i <= 5; ++i) {
      const tick = r => [x + Math.sin(i * .413) * r, .967 + Math.cos(i * .413) * r, -.389];
      pin(body, m.stripe, tick(.041), tick(.051), .0015, .0015, 4);
    }
  }
  pin(body, m.black, [0, 1.377, -.285], [0, 1.287, -.185], .013);
  box(body, m.black, [0, 1.275, -.173], [.225, .079, .047], .018);
  box(body, m.alloy, [0, 1.275, -.149], [.204, .068, .007]);
  pin(body, m.slate, [0, .79, -.178], [0, .96, -.105], .012);
  box(body, m.black, [0, .963, -.103], [.063, .055, .055], .022);
  // Map clips, a folded route sheet and the boot-mounted emergency radio.
  box(body, m.slate, [.31, .966, -.594], [.254, .025, .156], .007, [0, .17, 0]);
  box(body, m.stripe, [.301, .981, -.589], [.205, .007, .145], .002, [0, .17, 0]);
  for (const h of hands)
    box(body, m.black, [.303 + h * .084, .986, -.59], [.009, .009, .154], .002, [0, .17, 0]);
  box(body, m.slate, [-.409, .991, 1.229], [.231, .143, .25], .017);
  box(body, m.black, [-.409, 1, 1.357], [.207, .092, .023], .008);
  for (const x of [-.48, -.344])
    pin(body, m.alloy, [x, 1.002, 1.358], [x, 1.002, 1.383], .019);
  for (let i = -2; i <= 2; ++i)
    box(body, m.alloy, [-.41 + i * .016, 1, 1.373], [.005, .054, .006]);
  sweep(body, m.black, [[-.512, .98, 1.285], [-.615, .989, 1.351],
    [-.652, 1.026, 1.397], [-.671, 1.082, 1.312]], .006);
  // A folded blanket with two tie-downs under the rear window.
  box(body, m.seat, [.118, .973, 1.255], [.731, .089, .281], .037);
  for (const s of hands) box(body, m.black, [.118 + .239 * s, .977, 1.255], [.034, .091, .29], .009);
}

// Embossed district fleet plate. The central pass silhouette splits two
// banks of tin numerals so the hatch can still open down the middle.
function fleetPlate(body, kit) {
  const { near, m, sweep } = kit;
  const digit = (centre, lines) => {
    for (const line of lines) {
      const path = line.map(([x, y]) => [centre + .021 * x, .681 + .04 * y, 1.885]);
      sweep(body, m.stripe, path, near ? .00565 : .0063, near ? 7 : 3);
    }
  };
  const oval = [[-.69, -1], [-1, -.75], [-1, .77], [-.66, 1], [.66, 1],
    [1, .77], [1, -.75], [.69, -1], [-.69, -1]];
  digit(-.151, [oval, [[-1, 0], [1, 0]]]);
  digit(-.075, [[[-1, 1], [1, 1], [-.52, -1]]]);
  digit(.075, [oval]);
  digit(.151, [[[.7, -1], [.7, 1], [-1, -.32], [1.16, -.32]]]);
  for (const s of hands) {
    sweep(body, m.gold, [[s * .036, .668, 1.887], [s * .021, .693, 1.887],
      [s * .011, .681, 1.887]], .004);
  }
}

// Corrugated lenses and opposing reflector sockets set into the rear panel.
// These use the existing emissive circuits so the whole car has one lamp state.
function taillight(body, kit, s) {
  const { near, m, box, pin, patch, sweep } = kit;
  const x = s * .577;
  box(body, m.black, [x, .678, 1.855], [.392, .223, .067], .019);
  box(body, m.alloy, [x, .678, 1.883], [.37, .205, .021], .009);
  box(body, m.lens, [x, .678, 1.887], [.362, .196, .021], .009);
  // The chromed rim curls over a neoprene seal. A second, darker layer
  // isolates each lamp so the four warm optical slits read in daylight.
  box(body, m.black, [x, .678, 1.896], [.355, .189, .008], .004);
  box(body, m.lens, [x, .678, 1.899], [.346, .181, .009], .004);
  if (near) {
    for (const h of hands) {
      sweep(body, m.prism, [[x - .172, .678 + .078 * h, 1.904],
        [x - .163, .678 + .088 * h, 1.906], [x + .163, .678 + .088 * h, 1.906],
        [x + .172, .678 + .078 * h, 1.904]], .0045, 5);
      sweep(body, m.steel, [[x - .171, .678 + .095 * h, 1.896],
        [x + .171, .678 + .095 * h, 1.896]], .0021, 5);
    }
  }
  for (let i = 0; i < 4; ++i) {
    const centre = x + (i - 1.5) * .079;
    const point = (a, y, z) => [centre + .216 * y + a, .678 + y, z];
    box(body, m.brake, [centre, .678, 1.906], [.021, .14, .011], .004, [0, 0, -.213]);
    if (!near) continue;
    // Diamond-cut ruby optics over a recessed reflector, cooling ridges
    // on both sidewalls, with the live filament behind the front flutes.
    for (const h of hands) {
      const sections = [[.011, 1.911], [.014, 1.914], [.018, 1.915], [.022, 1.91],
        [.027, 1.908], [.031, 1.903], [.036, 1.903]];
      patch(body, m.prism, sections.length - 1, 4, (u, v, k) => {
        const [w, z] = sections[k], edge = Math.abs(2 * v - 1) ** 3;
        return point(h * w * (1 - .239 * edge), (v - .5) * .157, z - edge * .003);
      }, h < 0);
      patch(body, m.lens, 2, 21, (u, v, k, j) => point(h * (.012 + .009 * u),
        (v - .5) * .139, 1.914 + ((j + k) % 2 ? .003 : -.001)), h < 0);
      patch(body, m.black, 1, 1, (u, v) =>
        point(h * (.031 + .0023 * u), (v - .5) * .127, 1.905), h < 0);
      patch(body, m.amber, 1, 13, (u, v, k, j) => point(h * (.0096 + .0016 * u),
        (v - .5) * .131, 1.915 + (j % 2 ? .001 : -.002)), h < 0);
    }
    patch(body, m.brake, 2, 17, (u, v, k, j) =>
      point((u - .5) * .019, (v - .5) * .136, j % 2 ? 1.9145 : 1.9125));
    // Return the prismatic light to amber at the barrel tips.
    for (const h of hands) {
      patch(body, m.prism, 4, 1, (u, v) =>
        point((u - .5) * .041, h * (.071 + v * .006), 1.914 - .005 * v - .006 * (2 * u - 1) ** 4));
    }
  }
  // Round panel sockets leave the centre clear between the two arrays.
  box(body, m.slate, [s * .317, .677, 1.861], [.077, .206, .035], .009);
  box(body, m.amber, [s * .317, .615, 1.882], [.054, .051, .013], .005);
  box(body, m.alloy, [s * .317, .748, 1.882], [.054, .046, .013], .005);
  const axis = x0 => [s * .317, .677, x0];
  pin(body, m.black, axis(1.846), axis(1.879), .047, .046, near ? 14 : 7);
  pin(body, m.alloy, axis(1.873), axis(1.882), .034, .034, near ? 14 : 7);
  pin(body, m.slate, axis(1.88), axis(1.886), .028, .027, near ? 14 : 7);
  pin(body, m.rust, axis(1.884), axis(1.89), .019, .018, near ? 10 : 6);
  box(body, m.black, [s * .775, .681, 1.821], [.054, .186, .1], .018);
  box(body, m.amber, [s * .774, .727, 1.861], [.042, .062, .041], .009);
  box(body, m.lens, [s * .774, .639, 1.861], [.042, .063, .041], .009);
  if (near) {
    for (const [mat, a, b, y, size, z] of [[m.cold, .317, .048, .748, .039, 1.89],
      [m.amber, .317, .048, .615, .044, 1.89], [m.lens, .774, .036, .639, .057, 1.882],
      [m.amber, .774, .036, .727, .06, 1.882]]) {
      patch(body, mat, 9, 4, (u, v, i, j) => [a * s + (u - .5) * b, y + size * (v - .5),
        z + .0019 * (i % 2) + .001 * (j % 2)]);
    }
    for (const h of hands) {
      pin(body, m.alloy, [x + h * .171, .673, 1.899], [x + h * .171, .673, 1.906], .0055);
      pin(body, m.black, [x + h * .171, .673, 1.906], [x + h * .171, .673, 1.908], .0024);
    }
  }
}

function rear(body, kit) {
  const { near, m, box, pin, rime, fleck, sweep, patch, random } = kit;
  box(body, m.black, [0, .674, 1.831], [1.539, .261, .062], .031);
  box(body, m.edge, [0, .816, 1.839], [1.471, .036, .067], .014);
  box(body, m.slate, [0, .681, 1.866], [.519, .157, .021], .009);
  box(body, m.black, [0, .681, 1.877], [.488, .133, .009]);
  fleetPlate(body, kit);
  sweep(body, m.black, [[0, .811, 1.864], [0, .956, 1.845]], .006);
  pin(body, m.alloy, [0, .828, 1.854], [0, .828, 1.877], .019);
  pin(body, m.black, [0, .828, 1.876], [0, .828, 1.881], .012);
  for (const s of hands) {
    taillight(body, kit, s);
    for (let j = 0; j < 3; ++j) {
      const y = .891 + .019 * j;
      box(body, m.black, [.075 * s, y, 1.845], [.114, .011, .009], .004);
      if (!near) continue;
      // Overlapping stamped louvers, shadows under the vanes and a slim
      // rubbed lip where opening the warm hatch melts the intervening ice.
      const slot = (u, v, d) => [s * (.016 + .118 * u), y + .0043 + .0071 * v,
        1.845 + Math.sin(Math.PI * u) ** .27 * d];
      patch(body, m.edge, 9, 3, (u, v, i, k) => slot(u, v, [.005, .009, .008, -.001][k]), s < 0);
      sweep(body, m.paint, steps(8, u => slot(u, .26, .009)), .0019, 4);
    }
    if (near) {
      for (const h of hands) pin(body, m.alloy, [s * .213, .681 + h * .041, 1.877],
        [s * .213, .681 + h * .041, 1.89], .006);
      sweep(body, m.edge, [[s * .664, .807, 1.848], [s * .664, .914, 1.846],
        [s * .653, .954, 1.84]], .006);
    }
    rime(body, 65, (u, v, h) => [s * lerp(.013, .738, u),
      .83 + .025 * v, 1.85 + .012 * h - Math.min(.006, .034 * v)], .19);
    crust(body, kit, 84, .031, .021, .28, (u, v, h) => [
      s * lerp(.019, .733, u), .836 + h, 1.852 + v]);
    crust(body, kit, 51, .026, .015, .35, (u, v, h) => [
      s * lerp(.02, .737, u), .845 + v, 1.858 + h]);
    rime(body, 41, (u, v, h) => [s * lerp(.085, .768, u),
      .549 + .016 * h, 1.936 - .087 * v], .54);
  }
  // Scraped-off central step and a high pocket where melt collects below the door.
  rime(body, 67, (u, v, h) => [lerp(-.39, .329, u), .557 + .019 * v,
    1.891 + .018 * h - .016 * v], .41);
  rime(body, 96, (u, v, h) => [lerp(-.719, .739, u), .835 + .011 * h,
    1.847 + .038 * v], .26);
  crust(body, kit, 142, .046, .029, .56, (u, v, h) =>
    [lerp(-.748, .755, u), .555 + h, 1.895 + v]);
  crust(body, kit, 65, .035, .024, .53, (u, v, h) =>
    [lerp(-.276, .318, u), .561 + h, 1.885 + v]);

  // Dirty spare-wheel cradle. Two steel ties and a recovery eye on the right.
  box(body, m.slate, [.075, .306, 1.625], [.782, .14, .392], .045);
  box(body, m.black, [.074, .335, 1.805], [.81, .087, .074], .028);
  for (const x of [-.176, .327]) {
    sweep(body, m.alloy, [[x, .28, 1.47], [x, .232, 1.517], [x, .232, 1.751],
      [x, .246, 1.79], [x, .288, 1.823], [x, .387, 1.837]], .013);
  }
  box(body, m.slate, [.487, .318, 1.694], [.077, .13, .232], .018);
  sweep(body, m.edge, [[.466, .316, 1.789], [.459, .287, 1.833], [.462, .248, 1.855],
    [.493, .236, 1.862], [.518, .259, 1.854], [.519, .29, 1.829], [.512, .321, 1.787]], .012);
  // The rolled silencer is blackened inside; the lip is the only bright edge.
  const pipe = (a, r, z) => [-.48 + r * Math.cos(a * tau), .246 + r * Math.sin(a * tau), z];
  pin(body, m.slate, pipe(0, 0, 1.311), pipe(0, 0, 1.782), .085);
  pin(body, m.black, pipe(0, 0, 1.772), pipe(0, 0, 1.798), .056);
  const rings = [[.058, 1.76], [.059, 1.886], [.061, 1.902], [.059, 1.914],
    [.058, 1.943], [.056, 1.95], [.052, 1.949]];
  patch(body, m.alloy, near ? 22 : 12, rings.length - 1, (u, v, i, j) => pipe(u, ...rings[j]));
  patch(body, m.black, near ? 22 : 12, 1, (u, v) => pipe(u, .052, lerp(1.797, 1.949, v)), true);
  if (!near) {
    // Preserve broad dirt marks through the level change.
    rime(body, 76, (u, v, h) => [lerp(-.751, .751, u),
      .443 + .079 * v, 1.95 + .002 * h], .91);
    return;
  }
  patch(body, m.rust, 22, 1, (u, v) => pipe(u, .061, lerp(1.845, 1.858, v)));
  patch(body, m.steel, 22, 1, (u, v) => pipe(u, .052 + .004 * v, 1.9504 + .0003 * v));
  for (let j = 0; j < 113; ++j) {
    const t = random(), z = lerp(1.787, 1.9, random());
    patch(body, j % 3 ? m.salt : m.slush, 1, 1, (u, v) =>
      pipe(t + u * .026, .0598 + .0014 * u, z + .012 * v));
  }
  // Ice hangs from the lower seam or runs down the bumper in thin dark streaks.
  crust(body, kit, 95, .023, .012, .81, (u, v, h) =>
    [lerp(-.75, .752, u), .404 - h, 1.905 + v]);
  for (let i = 0; i < 46; ++i) {
    const x = lerp(-.753, .753, random()), len = .011 + .096 * random() ** 2;
    const z = 1.89 + .025 * random();
    icicle(body, kit, [x, .411, z], len, .003 + .009 * random(), -.122);
  }
  for (let i = 0; i < 965; ++i) {
    const x = lerp(-.737, .732, random()), r = random();
    const hatch = i < 310, plate = i >= 310 && i < 396;
    const z = hatch ? 1.848 : plate ? 1.89 : 1.951;
    const y = hatch ? .835 + .104 * r ** 2 : plate ? .636 + .102 * r : .521 - .066 * r;
    const size = .00073 + .00497 * random() ** 2;
    const material = i % 5 === 0 ? m.snow : i % 3 ? m.salt : m.slush;
    fleck(body, material, [plate ? x * .283 : x, y, z],
      [size * .81, size * .19, 0], [-.0013, size * (i % 9 ? 1.9 : 6.91), .0007]);
  }
  for (let i = 0; i < 34; ++i) {
    const x = lerp(-.719, .721, random());
    fleck(body, i % 4 ? m.salt : m.slush, [x, .49, 1.951], [.008 * random(),
      .002, 0], [.003, .067 * random(), 0]);
  }
}

function front(body, kit) {
  const { near, m, box, pin, sweep, patch, rime, fleck, random } = kit;
  box(body, m.black, [0, .678, -1.854], [1.491, .237, .079], .026);
  for (const s of hands) {
    const x = .542 * s;
    box(body, m.alloy, [x, .684, -1.892], [.281, .176, .025], .011);
    box(body, m.black, [x, .684, -1.902], [.272, .164, .016], .007);
    box(body, m.cold, [x, .684, -1.906], [.265, .158, .012], .006);
    box(body, m.head, [x, .684, -1.91], [.25, .14, .008], .004);
    box(body, m.amber, [.722 * s, .68, -1.886], [.067, .146, .044], .013);
    box(body, m.black, [.758 * s, .686, -1.805], [.047, .091, .111], .011);
    box(body, m.amber, [.778 * s, .686, -1.805], [.019, .078, .102], .007);
    if (near) {
      // Curved prism sheet with etched seams behind the removable chip
      // guard. The silver channels remain legible when the lamp is lit.
      const refraction = (u, v) => -1.916 - .005 * (1 - (u * 2 - 1) ** 4) * (1 - (v * 2 - 1) ** 4);
      const glass = (u, v, d) => [x + (u - .5) * .248, .684 + (v - .5) * .137, refraction(u, v) - d];
      patch(body, m.head, 44, 8, (u, v, i, j) => glass(u, v,
        (i % 2 ? .0015 : -.0004) + (j % 2 ? .0004 : .0011)), true);
      for (let j = 1; j < 11; ++j) {
        patch(body, j % 2 ? m.cold : m.stripe, 1, 6, (u, v) =>
          glass(j / 11 + u * .0045, v, .0029));
      }
      for (let j = 1; j <= 3; ++j)
        patch(body, m.stripe, 8, 1, (u, v) => glass(u, j * .25 + .006 * v, .003));
      for (let j = -2; j <= 2; ++j)
        pin(body, m.slate, [x + j * .048, .609, -1.93], [x + j * .048, .759, -1.93], .0025);
      for (const y of [.609, .759]) {
        pin(body, m.alloy, [x - .136, y, -1.93], [x + .136, y, -1.93], .0037);
        for (const h of hands) pin(body, m.steel, [x + h * .127, y, -1.894],
          [x + h * .127, y, -1.936], .006);
      }
      patch(body, m.amber, 12, 8, (u, v, i, j) => [.722 * s + .057 * (u - .5),
        .68 + .132 * (v - .5), -1.908 - .003 * (i % 2) - .002 * (j % 2)], true);
      for (const h of hands) {
        rime(body, 18, (u, v, d) => [x + lerp(-.127, .127, u),
          .684 + h * (.078 + .008 * v), -1.912 - .006 * d], .23);
      }
    }
    // Amber fog lamps recessed into the lower apron.
    box(body, m.black, [s * .537, .362, -1.857], [.234, .102, .077], .016);
    box(body, m.amber, [s * .537, .362, -1.901], [.193, .066, .022], .01);
    if (near) {
      patch(body, m.amber, 28, 2, (u, v, i) => [s * .537 + (u - .5) * .18, .362 + (v - .5) * .054,
        -1.913 - .003 * (i % 2)], true);
      for (const h of hands) {
        pin(body, m.alloy, [s * .537 + h * .105, .362, -1.888],
          [s * .537 + h * .105, .362, -1.903], .006);
      }
    }
    lampCrust(body, kit, s);
  }
  if (near) {
    for (let i = -13; i <= 13; ++i) {
      const x = i * .027;
      patch(body, m.slate, 2, 1, (u, v, k) =>
        [x + (u - .5) * .008, .585 + .192 * v, k === 1 ? -1.9 : -1.894]);
    }
    for (let i = 0; i < 233; ++i) {
      const x = (random() * 2 - 1) * .755;
      const y = .431 + random() ** 1.39 * .095;
      const length = .004 + .031 * random() ** 3;
      fleck(body, i % 4 ? m.salt : m.slush, [x, y, -1.951],
        [.005 * random() + .002, .002, 0], [.004, length, -.0006]);
    }
    crust(body, kit, 82, .036, .014, .61, (u, v, h) =>
      [lerp(-.745, .745, u), .552 + h, -1.899 + v]);
  }
  for (let j = 0; j < 5; ++j) {
    box(body, m.slate, [0, .589 + .041 * j, -1.898], [.748, .013, .019], .004);
  }
  // Diagonal grille reinforcement ties in with the cooler's stripe.
  sweep(body, m.alloy, [[-.117, .588, -1.914], [.001, .777, -1.914]], .013);
  sweep(body, m.steel, [[-.05, .588, -1.914], [.068, .777, -1.914]], .009);
  box(body, m.slate, [0, .316, -1.773], [.723, .072, .223], .027, [-.097, 0, 0]);
  if (near) {
    for (let i = -3; i <= 3; ++i)
      box(body, m.black, [i * .058, .318, -1.879], [.031, .021, .018], .006);
    box(body, m.slate, [-.284, .388, -1.879], [.106, .063, .067], .009);
    sweep(body, m.edge, [[-.31, .401, -1.907], [-.31, .393, -1.936],
      [-.292, .356, -1.941], [-.263, .351, -1.941], [-.245, .383, -1.911]], .008);
  }
  for (const s of hands)
    pin(body, m.alloy, [s * .245, .315, -1.874], [s * .245, .315, -1.903], .013);
}

export function fittings(body, kit) {
  const { m, box, pin, near, drift } = kit;
  for (const s of hands) {
    const bumper = box(body, m.black, [0, .48, s * 1.856], [1.633, .151, .188], .048);
    const rubStrip = box(body, m.slate, [0, .489, s * 1.918], [1.493, .076, .063], .016);
    if (near) {
      for (const panel of [bumper, rubStrip]) {
        panel.userData.roadSpray = true;
        const { position, uv } = panel.geometry.attributes;
        for (let j = 0; j < position.count; ++j) {
          const x = position.getX(j), y = position.getY(j), z = position.getZ(j);
          uv.setXY(j, 1.05 * x + .15 * s + z * .23, .47 + (y + .24 * z) * 1.62);
        }
      }
    }
    for (const h of hands) {
      box(body, m.black, [h * .795, .479, s * 1.729], [.087, .152, .291], .028);
      box(body, m.slate, [h * .793, .49, s * 1.839], [.084, .131, .122], .018);
      if (near) {
        for (const x of [.121, .687]) {
          pin(body, m.black, [h * x, .487, s * 1.944], [h * x, .487, s * 1.952], .018, .018, 9);
          pin(body, m.alloy, [h * x, .487, s * 1.949], [h * x, .487, s * 1.953], .012, .012, 6);
          pin(body, m.rust, [h * x, .487, s * 1.952], [h * x, .487, s * 1.954], .006, .006, 6);
        }
        drift(body, m.slush, steps(18, t => [h * .814, .544, s * lerp(1.578, 1.873, t)]), .022);
      }
    }
  }
  front(body, kit);
  rear(body, kit);
}
