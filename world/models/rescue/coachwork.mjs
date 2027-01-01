import { hands, lerp, steps, profile } from './forms.mjs';
import { crust, icicle } from './weather.mjs';
import { wipers } from './wipers.mjs';
import { Float32BufferAttribute } from 'three';

const nose = -1.865, tail = 1.843, screen = -.856;
const roofFront = -.264, roofBack = 1.284;
const waist = .947, gutter = 1.409;
const flank = [[.22, .75], [.284, .789], [.428, .804], [.462, .815],
  [.61, .822], [.804, .823], [.876, .808], [.926, .781], [waist, .755]];
const shoulders = [[nose, -.073], [-1.843, -.035], [-1.77, -.006],
  [-1.58, 0], [-.48, -.009], [.35, -.008], [1.37, 0], [1.76, -.008],
  [1.824, -.03], [tail, -.065]];
const bonnet = [[nose, .812], [-1.836, .844], [-1.77, .864], [-1.48, .89],
  [-1.05, .928], [screen, waist], [tail, waist]];
const top = z => profile(bonnet, z);
const width = (y, z) => profile(flank, y) + profile(shoulders, z);
const base = z => Math.max(.243,
  .243 + Math.max(0, (Math.abs(z) - 1.645) * .46));
const innerArch = d => .32 + .378 * Math.sqrt(Math.max(0, 1 - (d / .379) ** 2));
const sill = z => {
  const d = Math.abs(Math.abs(z) - 1.2);
  return d > .37900001 ? base(z) : innerArch(d);
};
const outer = (s, y, z, offset = 0) => [s * (width(y, z) + offset), y, z];
const bodyDepth = (side, y) => side === -1
  ? lerp(screen, roofFront, (y - waist) / (gutter - waist))
  : lerp(tail, roofBack, (y - waist) / (gutter - waist));
const cabinWidth = (y, z) => {
  const blend = (y - waist) / (gutter - waist);
  // Carry the rear corner's radius up the tailgate without distorting the roof.
  return lerp(.755, .646, blend) + profile(shoulders, z) * (1 - blend);
};

function stations(near) {
  const knots = new Set([...shoulders, ...bonnet,
    [-1.675], [-1.58], [-.758], [-.6], [.305], [.664], [1.58], [1.68]].map(([z]) => z));
  for (const axle of [-1.2, 1.2]) {
    const n = near ? 30 : 14;
    steps(n, t => knots.add(axle - .379 * Math.cos(Math.PI * t)));
    for (const s of hands) knots.add(axle + s * .38);
  }
  for (const delta of [-.012, -.007, 0, .088, .091, .096]) {
    const z = (.804 - .711 - delta) / .034;
    if (z > nose && z < tail) knots.add(z);
  }
  return [...knots].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > .00001);
}

function lower(body, kit, zList) {
  const { near, patch, m, sweep, pin, drift, rime, fleck, box, random } = kit;
  for (const s of hands) {
    const skin = (y, z, off = 0) => outer(s, y, z, off);
    // Build the stripe into the steel pressing. Split each colour at each
    // contour so the ivory never dives under the shoulder when it rises.
    const inf = Infinity;
    const line = z => .711 + .034 * z;
    const bands = near
      ? [[-inf, -.012, m.paint], [-.012, -.007, m.edge], [-.007, 0, m.paint],
        [0, .088, m.stripe], [.088, .091, m.paint], [.091, .096, m.edge],
        [.096, inf, m.paint]]
      : [[-inf, 0, m.paint], [0, .088, m.stripe], [.088, inf, m.paint]];
    for (let j = 1; j < flank.length; ++j) {
      const [lo] = flank[j - 1], [hi] = flank[j];
      for (const [from, to, mat] of hi <= .462 ? [[-inf, inf, m.slate]] : bands) {
        const range = zList.map(z => {
          const floor = Math.max(lo, sill(z)), ceil = Math.min(hi, top(z));
          if (floor >= ceil) {
            const cut = Math.max(lo, Math.min(hi, floor));
            return [z, cut, cut];
          }
          const start = Math.min(ceil, Math.max(floor, line(z) + from));
          const end = Math.max(floor, Math.min(ceil, line(z) + to));
          return [z, start, Math.max(start, end)];
        });
        const active = k => range[k][2] - range[k][1] > 1e-7;
        let start = -1;
        for (let k = 0; k < range.length; ++k) {
          if (start === -1 && active(k)) start = Math.max(0, k - 1);
          if (start === -1 || (active(k) && k + 1 < range.length)) continue;
          const section = patch(body, mat, k - start, 1, (u, v, i) => {
            const [z, a, b] = range[start + i];
            return skin(lerp(a, b, v), z);
          }, s > 0);
          section.userData.roadSpray = true;
          // Keep grain and scratches continuous across the paint breaks.
          const { position, uv } = section.geometry.attributes;
          for (let i = 0; i < position.count; ++i) {
            const y = position.getY(i), z = position.getZ(i);
            uv.setXY(i, (z - .14 * s) * .72, (y - .172) * 1.24);
            // Roll the shoulder highlight across the stripe and aperture lines.
            const dy = (width(y + .019, z) - width(y - .019, z)) / .038;
            const dz = (width(y, z + .026) - width(y, z - .026)) / .052;
            const mag = Math.hypot(1, dy, dz);
            section.geometry.attributes.normal.setXYZ(i, s / mag, -dy / mag, -dz / mag);
          }
          start = -1;
        }
      }
    }
    for (const [a, b] of [[-1.82, -1.58], [-.82, .82], [1.58, 1.82]]) {
      const zz = zList.filter(z => z >= a && z <= b);
      for (const [y, r] of [[.457, .019], [.288, .012]]) {
        if (zz.length < 2) continue;
        const bead = zz.map(z => skin(Math.max(y, base(z) + .016), z, .006));
        for (const end of [bead[0], bead.at(-1)]) end[0] -= s * .017;
        sweep(body, m.black, bead, r);
      }
    }
    // One long front door each side. The rear quarter is fixed.
    const door = [[-.716, waist], [-.721, .926], [-.727, .876], [-.731, .804],
      [-.741, .61], [-.728, .462], [-.727, .428], [-.72, .352], [-.675, .319], [.475, .319],
      [.524, .351], [.53, .428], [.535, .462], [.554, .61], [.558, .804],
      [.56, .876], [.572, .926], [.576, waist]];
    sweep(body, m.black, door.map(([z, y]) => skin(y, z, .004)), .0046, 5);
    box(body, m.edge, skin(.854, .412, -.002), [.029, .06, .176], .013);
    box(body, m.black, skin(.861, .412, .011), [.032, .032, .158], .009);
    if (near) {
      pin(body, m.steel, skin(.821, .44), skin(.821, .44, .012), .011);
      sweep(body, m.steel, [skin(.867, .351, .029), skin(.867, .476, .029)], .003);
      // Fuel door, hinge and cap.
      if (s === 1) {
        const loop = steps(20, t => skin(.84 + .071 * Math.sin(2 * Math.PI * t),
          1.569 + .074 * Math.cos(2 * Math.PI * t), .004));
        sweep(body, m.edge, loop, .004);
      }
    }

    for (const axle of [-1.2, 1.2]) {
      const count = near ? 38 : 16;
      const arch = (t, r, x) => {
        const a = Math.PI * t, z = axle - r * Math.cos(a);
        return [s * x, .32 + r * Math.sin(a), z];
      };
      // Pressed arch, black flared lip and returns under the quarter panel.
      const lip = [[.374, .505], [.374, .808], [.376, .84], [.397, .84],
        [.421, .831], [.426, .799]];
      patch(body, m.black, count, lip.length - 1,
        (t, v, i, j) => arch(t, ...lip[j]), s < 0, 2, .45);
      patch(body, m.black, count, 1,
        (t, v) => [s * .505, lerp(.263, .32 + .38 * Math.sin(Math.PI * t), v),
          axle - .38 * Math.cos(Math.PI * t)], s > 0);
      // Return both ends of the flare into the sill. With the wheels
      // turned these undersides are visible from a low roadside camera.
      for (const h of hands) {
        patch(body, m.black, lip.length - 1, 2, (u, v, i) => {
          const [radius, x] = lip[i];
          const z = axle + h * (radius + .012 * v);
          const y = .32 - .066 * v;
          return [s * lerp(x, Math.min(x, width(y, z) + .011), v * v), y, z];
        }, s !== h);
      }
      sweep(body, m.slate, steps(count, t => arch(t, .419, .833)), .008);
      // Dirty ice trails off the trailing edge towards the mud flap.
      rime(body, 66, (u, v, h) => arch(.004 + .99 * u, .387 + v * .049, .84 + .023 * h - .008 * v), .57);
      // Slush curls over the arch and wraps into the return at the back.
      crust(body, kit, 89, .052, .023, .42, (u, v, h) => {
        const t = .073 + .91 * u;
        return arch(t, .408 + v + h * .37, .84 + h - .21 * v);
      });
      crust(body, kit, 37, .037, .019, .78, (u, v, h) =>
        arch(.766 + .23 * u, .39 + v, .831 + h));
      // The inner flap protects the rear quarter without hiding the tread.
      const flapBottom = axle < 0 ? .179 : .246;
      patch(body, m.black, 7, 3, (u, v) => {
        const cut = (axle > 0 ? .073 : .054) * v ** 3;
        const x = lerp(.597, .817, u) - u * cut;
        return [s * x, lerp(.345, flapBottom + .034 * (u - .3) ** 2, v),
          axle + .402 + .041 * v ** 2 - .011 * u];
      }, s > 0);
      if (near) {
        for (let i = 0; i < 13; ++i) {
          const t = .13 + .765 * random(), length = .012 + .039 * random() ** 2;
          icicle(body, kit, arch(t, .403 + .01 * random(), .842), length, .004 + .005 * random());
        }
        for (let i = 0; i < 97; ++i) {
          const t = .023 + .946 * random(), r = .425 + .122 * random() ** 2;
          const a = arch(t, r, 0);
          if (a[2] < nose || a[2] > tail || a[1] > top(a[2])) continue;
          const at = skin(a[1], a[2], .002);
          fleck(body, i % 3 ? m.slush : m.salt, at,
            [0, .003 * random(), .002 + .012 * random()], [0, .009 * random(), .003]);
        }
      }
      if (near) {
        for (let i = 1; i < 8; ++i) {
          pin(body, m.alloy, arch(i / 8, .394, .833), arch(i / 8, .394, .844), .006);
        }
        for (let i = 0; i < 11; ++i) {
          const p = arch(.69 + random() * .29, .411 + random() * .025, .816);
          pin(body, i % 3 ? m.slush : m.salt, p, [p[0], p[1] - random() * .058, p[2] + .009],
            .006 + .007 * random(), .001, 5);
        }
      }
    }
    // Rocker seam and irregular spray. Flakes are short tapered surface patches.
    drift(body, m.slush, steps(near ? 46 : 10, t => skin(.275, lerp(-.814, .812, t), .012)), .019);
    crust(body, kit, 93, .065, .017, .73, (u, v, h) =>
      skin(.291 + v, lerp(-.803, .811, u), .012 + h));
    if (near) {
      for (let i = 0; i < 21; ++i) {
        const z = lerp(-.79, .795, random()), a = skin(.277, z, .013);
        pin(body, i % 4 ? m.slush : m.salt, a,
          [a[0], .253 - .056 * random() ** 2, z + .014], .003 + .005 * random(), .0007, 4);
      }
      // Tyre throw fans out from the back of each aperture, with wet
      // scours running up across the lower edge of the ivory stripe.
      for (let f = 0; f < 24; ++f) {
        const z0 = f < 5 ? 1.622 : -.777;
        const reach = f < 5 ? .12 : .18 + random() * 1.22;
        const slope = .24 + random() * .79;
        const baseY = .319 + .21 * random();
        for (let i = 0; i < 10; ++i) {
          const z = z0 + reach * random() ** 1.39;
          const y = baseY + Math.min(.38, slope * (z - z0)) + .125 * (random() - .53);
          if (y > top(z) - .039 || y < sill(z)) continue;
          const size = (.0008 + .0063 * random() ** 2) * (1.4 - (y - .3) * 1.64);
          const length = size * (1.1 + random() * 2.3);
          patch(body, i % 3 ? m.salt : m.slush, 2, 1, (u, v) =>
            skin(y + (v - .5) * size * (1 - Math.abs(u - .5) * 1.82) + length * u * slope * .58,
              z + length * u, .0012 + random() * .0005), s > 0);
        }
      }
    }
  }

  for (const side of hands) {
    const z = side < 0 ? nose : tail;
    const upper = [.462, .61, .804, ...flank.map(([y]) => y)
      .filter(y => y > .804 && y < top(z)), top(z)];
    for (const rows of [[base(z), .428, .462], upper]) {
      const panel = patch(body, rows === upper ? m.paint : m.black, 1, rows.length - 1,
        (u, v, i, j) => {
          const y = rows[j];
          return [(2 * u - 1) * width(y, z), y, z];
        }, side < 0);
      if (near && rows === upper) {
        panel.userData.roadSpray = true;
        const { position, uv } = panel.geometry.attributes;
        for (let i = 0; i < position.count; ++i)
          uv.setXY(i, position.getX(i) * .79, (position.getY(i) - .382) * 1.27);
      }
    }
  }
  // Steel undertray tapers inboard around the independent suspension.
  box(body, m.black, [0, .335, 0], [1.027, .223, 3.55], .046);
  box(body, m.slate, [0, .277, 0], [1.567, .071, 1.626], .034);
  box(body, m.black, [0, .788, .05], [1.48, .145, 3.389], .04);
  for (const z of [-1.705, 1.705]) {
    box(body, m.slate, [0, .353, z], [1.55, .133, .202], .043);
  }
}

function bonnetAndRoof(body, kit, stations) {
  const { m, patch, sweep, drift, near, pin, rime, box, fleck, random } = kit;
  // The shoulder's station spacing follows the wheelarch and has nothing
  // to do with the width of a paint mark. Retain its exact mating points,
  // add sections over the long cantilever and unwrap in physical metres.
  const hoodStations = [...new Set([...stations.filter(z => z <= screen),
    ...(near ? steps(22, t => lerp(-1.852, -1.042, t)) : [])])].sort((a, b) => a - b);
  const ribs = [[0,.027],[.19,.026],[.39,.024],[.50,.022],[.54,.02],
    [.582,.014],[.614,.006],[.632,.004],[.65,.005],[.683,.014],[.701,.015],
    [.743,.015],[.812,.012],[.857,.01],[.882,.005],[.91,.009],[1,0]];
  const half = near ? [...new Set([...steps(15,t=>t), ...ribs.map(r=>r[0])])].sort((a,b)=>a-b)
    : [0,.39,.54,.614,.632,.701,.812,.882,1];
  const sections = [...half.slice(1).reverse().map(u=>-u), ...half];
  const fade = (lo, hi, v) => Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
  const bell = x => Math.exp(-x*x);
  const bonnetPoint = (u, z) => {
    const r = Math.abs(u), shoulder = profile(ribs, r);
    const edge = Math.min(fade(nose, nose+.073, z), fade(screen,screen-.07,z));
    // A shallow dished panel, interrupted by two old tool knocks. The
    // louvre slots, shut lines and accumulated snow all follow this skin.
    const press = -.0038*bell((u+.31)/.091)*bell((z+1.52)/.067)
      -.0024*bell((u-.49)/.067)*bell((z+1.206)/.11)
      +.0028*Math.cos((z+1.3)*5.3)*Math.max(0,1-r*r);
    return [width(top(z),z)*u, top(z) + edge*(shoulder+press*(1-fade(.71,.87,r))),z];
  };
  const pigment = [];
  const cover = patch(body, m.paint, sections.length-1, hoodStations.length-1,
    (u,v,i,j) => {
      const x = sections[i], z = hoodStations[j], r = Math.abs(x);
      const recess = bell((r-.632)/.035) + .66*bell((r-.882)/.019);
      const heat = bell((x+.085)/.48)*bell((z+1.314)/.373);
      const scuff = .041*Math.sin(35*x+9*z)*Math.sin(41*z-.62*x);
      const wet = .84 - .23*recess - .224*heat + scuff + .102*Math.cos(4.3*z-3*x);
      pigment.push(wet,wet*(.65+.19*r),wet*(.62+.15*r));
      return bonnetPoint(x,z);
    }, true);
  cover.geometry.setAttribute('color', new Float32BufferAttribute(pigment,3));
  const attr = cover.geometry.attributes;
  for (let i=0; i<attr.position.count; i++)
    attr.uv.setXY(i, attr.position.getX(i)*1.12+.075, (attr.position.getZ(i)-nose)*1.18);
  if (near) {
    // Melt water runs forward along the two low channels. Group a few
    // grains around each fracture instead of evenly speckling every panel.
    let seed = 4187;
    const sample = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const s of hands) {
      for (let i = 0; i < 27; i++) {
        const lane = i < 14 ? .628 + (sample() - .5) * .043 : .847 + (sample() - .5) * .061;
        const z = -1.785 + .708 * sample(), length = .009 + .13 * sample() ** 2;
        const w = .0006 + .0039 * sample();
        patch(body, i % 5 ? m.edge : m.salt, 1, 4, (u, v) => {
          const a = s * (lane + (u - .5) * w * (.18 + .82 * Math.sin(v * Math.PI)) + .0026 * Math.sin(v * 4.1 + i));
          const q = bonnetPoint(a, z + v * length);
          q[1] += .00072;
          return q;
        }, s > 0);
      }
      for (let i = 0; i < 37; i++) {
        const x = s * (.104 + .761 * sample()), z = -1.793 + .68 * sample() ** 2;
        for (let j = 0; j < 4; j++) {
          const q = bonnetPoint(x + .057 * (sample() - .5), z + .074 * (sample() - .5));
          const r = .0007 + .0035 * sample() ** 2;
          q[1] += .0009;
          // Keep the flake normal above the pressing on both handed banks.
          fleck(body, j === 0 ? m.snow : j === 1 ? m.slush : m.salt, q,
            [s * r, 0, r * .32], [-r * .16, r * .19, -s * r * 1.34], sample);
        }
      }
    }
  }
  for (const s of hands) {
    sweep(body, m.black, hoodStations.map(z => bonnetPoint(s * .882, z)), .0045);
    drift(body, m.snow, steps(near ? 35 : 8, t => bonnetPoint(s * .93, lerp(-1.757, -.887, t))), .009);
    crust(body, kit, 62, .055, .016, .28, (u, v, h) => {
      const [x, y, z] = bonnetPoint(s * (.939 + v), lerp(-1.757, -.887, u));
      return [x, y + h, z];
    });
    crust(body, kit, 47, .057, .019, .19, (u, v, h) => {
      const [x, y, z] = bonnetPoint(s * lerp(.354, .957, u), -1.809 + v);
      return [x, y + h, z];
    });
    if (near) {
      const vent = (u, z, off) => {
        const [x, y] = bonnetPoint(u * s, z);
        return [x, y + off, z];
      };
      patch(body, m.edge, 16, 7, (u, v) => vent(.066 + .58 * u, -.998 + v * .1, .0013), s > 0);
      for (let i = 0; i < 12; ++i) {
        const q = .084 + .047 * i;
        patch(body, m.black, 1, 4, (u, v) => vent(q + (u - .5) * .025, -.986 + .077 * v, .003));
        patch(body, m.paint, 3, 5, (u, v) =>
          vent(q + .004 + .017 * u, -.986 + .077 * v,
            .002 + (1 - u ** 2) * .008 * Math.sin(Math.PI * v) ** .39), s < 0);
      }
      box(body, m.black, vent(.484, -1.063, .005), [.036, .014, .02], .006);
      rime(body, 28, (u, v, h) => {
        const [x, y, z] = bonnetPoint(s * (.915 + .08 * v), lerp(-1.724, -.929, u));
        return [x, y + .011 * h, z];
      }, .28);
    }
  }
  const roof = (a, t) => {
    const z = lerp(roofFront, roofBack, t);
    return [a * .646, gutter + .032 * (1 - a ** 4) + .009 * Math.sin(Math.PI * t), z];
  };
  patch(body, m.paint, near ? 18 : 8, near ? 12 : 4, (u, v) => roof(2 * u - 1, v), true, 2, 2);
  for (const s of hands) {
    sweep(body, m.edge, steps(10, t => roof(s, t)), .018);
    sweep(body, m.black, steps(10, t => roof(.968 * s, t)), .009);
    drift(body, m.snow, steps(near ? 57 : 11, t => roof(.987 * s, t)), .019);
    for (const z of [.082, .919]) {
      pin(body, m.black, [s * .6, 1.406, z], [s * .569, 1.535, z], .036, .023);
    }
  }
  for (const t of [0, 1]) {
    patch(body, m.paint, near ? 18 : 8, 1, (u, v) => {
      const [x, y, z] = roof(2 * u - 1, t);
      return [x, lerp(gutter - .01, y, v), z];
    }, t === 0);
    rime(body, 63, (u, v, h) => {
      const [x, y, z] = roof(2 * u - 1, t + (t ? -1 : 1) * v * .083);
      return [x, y + .021 * h, z];
    }, .25);
  }
  crust(body, kit, 126, .111, .024, .19, (u, v, h) => {
    const [x, y, z] = roof(u * 1.97 - .985, .923 + v * .54);
    return [x, y + h, z];
  });
  if (near) {
    for (let i = 0; i < 230; ++i) {
      const [x, y, z] = roof(random() * 1.95 - .975, 1 - random() ** 2 * .26);
      fleck(body, i % 3 ? m.snow : m.slush, [x, y + .004, z],
        [.009 * random(), 0, 0], [.002, 0, .029 * random()]);
    }
  }
}

export function coachwork(body, kit) {
  const zList = stations(kit.near);
  lower(body, kit, zList);
  bonnetAndRoof(body, kit, zList);
  glazing(body, kit);
}

// Place each opening directly in the cabin shell. Independent panes meet the
// metal under a rolled rubber seal, never two coincident tinted layers.
function glazing(body, kit) {
  const { m, near, sweep, drift, patch, box, pin, random, rime, fleck } = kit;
  const sideStation = (s, y, z, off = 0) => [s * (cabinWidth(y, z) + off), y, z];
  const sideY = [.947, .982, 1.354, gutter];
  for (const s of hands) {
    const pillar = (y, k) => {
      const t = (y - waist) / (gutter - waist);
      return [bodyDepth(-1, y), lerp(-.753, -.188, t), lerp(.556, .451, t),
        lerp(.598, .493, t), lerp(1.405, 1.128, t), bodyDepth(1, y)][k];
    };
    const point = (i, u, y, off = 0) => {
      const z = lerp(pillar(y, i), pillar(y, i + 1), u);
      return sideStation(s, y, z, off);
    };
    for (let j = 0; j < sideY.length - 1; ++j) {
      for (let k = 0; k < 5; ++k) {
        const pane = j === 1 && k % 2 === 1;
        const material = pane ? m.glass : k === 2 && j === 1 ? m.black : m.paint;
        const low = sideY[j], high = sideY[j + 1];
        const rowCount = k === 4 ? (near ? 14 : 6) : 2;
        patch(body, material, k === 4 && near ? 7 : 3, rowCount,
          (u, v) => point(k, u, lerp(low, high, v)), s > 0);
        if (!pane) continue;
        const loop = [
          point(k, 0, low), point(k, .5, low), point(k, 1, low),
          point(k, 1, high), point(k, .5, high), point(k, 0, high), point(k, 0, low),
        ];
        sweep(body, m.black, loop, .016);
        if (near) {
          sweep(body, m.alloy, loop.map(([x, y, z]) => [x + s * .012, y, z]), .0048);
          rime(body, 48, (u, v, h) => point(k, u, low + .009 + v * .029, .013 + .007 * h), .21);
          for (let i = 0; i < 52; ++i) {
            fleck(body, i % 3 ? m.slush : m.snow,
              point(k, random(), low + .003 + .174 * random() ** 3, .005),
              [0, 0, .005 * random()], [-s * .001, .007 * random(), .002]);
          }
        }
      }
    }
    // Painted rain gutter, front quarterlight post and the angled door seam.
    sweep(body, m.paint, steps(11, t => sideStation(s, gutter, lerp(roofFront, roofBack, t))), .024);
    sweep(body, m.black, steps(6, t => {
      const y = lerp(waist, gutter, t);
      return sideStation(s, y, pillar(y, 2) + .021, .009);
    }), .005);
    sweep(body, m.black, steps(12, t => sideStation(s, waist + .01, lerp(-.78, 1.426, t))), .011);
    pin(body, m.black, sideStation(s, .986, -.575), [s * .885, 1.017, -.573], .042, .026);
    box(body, m.black, [s * .891, 1.046, -.578], [.169, .123, .098], .027, [0, -.23 * s, 0]);
    box(body, m.steel, [s * .878, 1.047, -.534], [.143, .092, .011], .005, [0, -.23 * s, 0]);
    drift(body, m.snow, steps(near ? 12 : 5, t => [s * lerp(.817, .958, t), 1.104, -.578]), .008);
  }

  for (const s of hands) {
    const rear = s === 1;
    const bottom = rear ? 1.015 : .98, high = 1.361;
    const paneHalf = rear ? .884 : .94;
    const pane = (u, y, off = 0) => {
      const z = bodyDepth(s, y);
      const bow = (1 - u * u) * Math.sin(Math.PI * (y - waist) / (gutter - waist)) * .015;
      return [u * cabinWidth(y, z), y, z + s * (bow + off)];
    };
    const n = near ? 14 : 6;
    for (const [y0, y1] of [[waist, bottom], [bottom, high], [high, gutter]]) {
      const band = y0 === bottom;
      patch(body, band ? m.glass : m.paint, n, band ? n : 4, (u, v) =>
        pane((2 * u - 1) * (band ? paneHalf : 1), lerp(y0, y1, v)), !rear);
      if (!band) continue;
      for (const h of hands) {
        patch(body, m.paint, 2, n, (u, v) =>
          pane(lerp(paneHalf, 1, u) * h, lerp(y0, y1, v)), h !== s);
        const edge = steps(n, t => pane(h * paneHalf, lerp(y0, y1, t), .004));
        sweep(body, m.black, edge, rear ? .0115 : .014);
        drift(body, m.slush, steps(near ? 23 : 7, t =>
          pane(h * (paneHalf - .013), lerp(y0, y1, t), .011)), rear ? .009 : .007);
        if (near) {
          // The wiper clears the centre and leaves a fan of crusted snow in
          // each lower corner. Two differently fractured layers catch light.
          const accum = steps(64, t => {
            const fan = Math.max(0, 1 - 4 * t) ** 3;
            return (.009 + .054 * fan + .023 * t ** 7 + .006 * Math.cos(31 * t))
              * (.47 + random()) * (rear ? 1 : .61);
          });
          for (let layer = 0; layer < 2; ++layer) {
            patch(body, layer ? m.snow : m.slush, 64, 1, (u, v, i) => {
              const y = lerp(y0, y1, u);
              return pane(h * (paneHalf - (v ? accum[i] * (layer ? .87 : 1.48) : 0)),
                y, .011 + .002 * layer);
            }, h !== s);
          }
        }
        const post = steps(n, t => pane(h, lerp(waist, gutter, t)));
        // Fold the pillar into the steel so that an orbiting camera never
        // sees an open pipe at the bottom of the hatch or windscreen.
        const foot = post[0];
        post.unshift([foot[0] * .995, foot[1] - .018, foot[2] - s * .029]);
        sweep(body, m.paint, post, rear ? .025 : .021);
        if (rear) sweep(body, m.black, steps(n, t =>
          pane(.962 * h, lerp(waist + .009, gutter, t), .003)), .005);
      }
    }
    for (const y of [bottom, high]) {
      sweep(body, m.black, steps(n, t => pane((2 * t - 1) * paneHalf, y, .004)), rear ? .012 : .014);
      rime(body, 75, (u, v, h) => pane((2 * u - 1) * paneHalf,
        y + (y === bottom ? -.005 + .034 * v : .012 + .013 * v),
        .013 + (y === bottom ? .008 : .006) * h), .16);
    }
    if (near) {
      crust(body, kit, rear ? 152 : 93, .022, .008, .18, (u, v, h) =>
        pane((u * 2 - 1) * paneHalf, bottom + .004 + v, .008 + .54 * h));
      // Compact berms at the extremes of the moving blade's arc.
      for (const side of hands) {
        crust(body, kit, rear ? 41 : 24, .027, .014, .28, (u, v, h) =>
          pane(side * (paneHalf - u * .27), bottom + .013 + v + (1 - u) ** 3 * .022, .009 + .711 * h));
      }
      for (let i = 0; i < 187; ++i) {
        const u = (2 * random() - 1) * paneHalf;
        const y = bottom + .011 + (.047 + .152 * u ** 6) * random() ** 2;
        const r = .0008 + .0038 * random();
        patch(body, i % 3 ? m.snow : m.slush, 1, 1, (a, b) =>
          pane(u + r * a + .004 * b, y + b * r, .012 + random() * .001));
      }
    }
    if (rear) {
      // A narrow rubber divider with a steel spine. The hot filaments sit
      // directly inside each lite, returning to the copper bus at the edge.
      sweep(body, m.black, steps(n, t => pane(0, lerp(waist - .009, gutter, t), .004)), .011);
      if (near) {
        sweep(body, m.slate, steps(n, t => pane(0, lerp(waist, gutter, t), .015)), .0034, 4);
        for (const h of hands) {
          patch(body, m.rust, 1, 10, (u, v) =>
            pane(h * (.838 + .006 * u), lerp(bottom + .013, high - .013, v), -.001));
          for (let j = 1; j <= 11; ++j) {
            patch(body, m.alloy, 7, 1, (u, v) => pane(h * (.015 + .825 * u),
              lerp(bottom, high, j / 12) + (v - .5) * .00128, -.001));
          }
        }
      }
    }
    wipers(body, kit, rear);
  }
}
