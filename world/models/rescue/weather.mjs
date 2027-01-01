import { steps, lerp, profile, tau } from './forms.mjs';
import { Float32BufferAttribute } from 'three';

function tint(mesh, colour) {
  mesh.geometry.setAttribute('color', new Float32BufferAttribute(colour, 3));
}

// A section folded over the two facets of the 26 mm grille roll, the
// narrow horizontal seat, the red fascia, then the rising bonnet. The ice
// is measured away from those faces, including at the broken edges.
const lipY = [[-.04, .7705], [-.02, .788885], [0, .7965], [.0025, .7965],
  [.018, .812], [.052, .839]];
const lipZ = [[-.04, -1.8935], [-.02, -1.885885], [0, -1.8675], [.0025, -1.865],
  [.018, -1.865], [.052, -1.842]];

export function lampCrust(body, kit, side) {
  const { near, m, patch, random } = kit;
  const grain = near ? 21 : 6, rows = near ? 7 : 4;
  const phase = tau * random(), scour = random() * .012;
  const gust = steps(grain, () => random() - .5);
  const grit = steps(grain, () => steps(rows, () => [random(), random()]));
  // Unequal pockets above the two lamps. Leave exposed trim at the warm
  // inner returns. Diagonal grooves mark where packed slush sheared away.
  const pockets = side > 0
    ? [[.353, .031, .44], [.439, .049, .78], [.499, .036, .58],
      [.579, .068, 1.04], [.638, .029, .56], [.684, .027, .85]]
    : [[.328, .027, .39], [.401, .046, .6], [.472, .063, .94],
      [.563, .029, .53], [.624, .044, .76], [.663, .048, 1.07]];
  const cuts = side > 0 ? [[.427, -.44], [.593, .68], [.674, -.28]]
    : [[.389, .43], [.491, -.5], [.649, .71]];
  const at = (x, d, lift) =>
    [x * side, profile(lipY, d) + .67 * lift, profile(lipZ, d) - .8 * lift];
  const colours = [];
  const bank = patch(body, m.snow, grain * (near ? 6 : 4), rows, (u, v, i, j) => {
    const [a, b] = grit[i % (grain + 1)][j];
    const x = lerp(.296, .717, u) + .0017 * (a - .5);
    const drift = gust[Math.round(u * grain)];
    const d = lerp(-.033, .041, v) + .003 * Math.sin(x * 59 + phase)
      + .003 * drift + .0024 * (b - .5);
    let depth = 0, split = 0;
    for (const [centre, half, height] of pockets) {
      const r = (x - centre + d * .28 + drift * .006) / half;
      depth = Math.max(depth, height * (1 - r * r));
    }
    for (const [groove, lean] of cuts) {
      const w = (x - groove + d * lean + .001 * b) / (.006 + .003 * v);
      split = Math.max(split, 1 - w * w);
    }
    const t = (d - scour + .006) / (.007 + .023 * depth);
    const rim = Math.max(0, 1 - t * t);
    const packed = depth * rim ** .65 * (1 - .94 * split);
    const sparkle = a * .18 + .09 * Math.sin(x * 228 + phase + 3 * v);
    const lift = packed * (.017 + .004 * drift + .012 * sparkle)
      + .0018 * rim - .00125 + .0011 * (b - .5);
    // Saturated, grimy melt at the foot and in each compressed groove.
    const shade = .085 + Math.min(1, packed * 1.44) * (.52 + .27 * v + sparkle);
    colours.push(shade * .98, shade, shade * 1.035);
    return at(x, d, lift);
  }, side > 0, 1.77, .3);
  tint(bank, colours);
  if (!near) return;
  // Little grains remain stuck in front of the main pressure ridge.
  for (let k = 0; k <= grain; k++) {
    const [a, b] = grit[k][1];
    if (a < .18) continue;
    const x = lerp(.308, .703, k / grain) + .012 * gust[k];
    const d = -.019 - .014 * b;
    patch(body, k % 3 ? m.slush : m.snow, 3, 2, (u, v, i, j) => {
      const centre = j === 1 && (i === 1 || i === 2);
      const dx = (u - .5) * (.006 + a * .013) * (j === 1 ? 1 : .54);
      return at(x + dx, d + (v - .5) * (.004 + b * .009) + .22 * dx,
        centre ? .002 + grit[k][2][i - 1] * .004 : -.0007);
    }, side > 0, .08, .05);
  }
}

// Build fractured clumps over a curved host in panel coordinates. u follows
// the seam, v and h are metres across and proud of it. The outer crust is
// picked up in patches by the slipstream, revealing dirty refrozen ice below.
export function crust(parent, kit, n, width, height, dirt, at) {
  if (!kit.near) return;
  const { m, patch, random } = kit;
  const wet = random() * tau, chips = [];
  const shape = steps(n, (u, i) => {
    const field = .58 + .26 * Math.cos(23 * u + wet) + .19 * Math.sin(54 * u)
      + .135 * Math.cos(131 * u - wet) + .26 * (random() - .5);
    const depth = Math.max(.045, field) * Math.min(1, u * 9, (1 - u) * 9);
    const skew = random() * .35 + .17 * Math.sin(42 * u + wet);
    if (i > 1 && i < n - 1 && field > .31 && random() > .31)
      chips.push([u, depth, skew]);
    return [depth, skew];
  });
  // Two passes relax the high spots along the ridge, keeping the loose
  // crystals below distinct from the rounded main deposit.
  for (let pass = 0; pass < 2; ++pass) {
    const original = shape.slice();
    for (let i = 1; i < n; ++i) {
      shape[i] = original[i].map((v, k) => .38 * v + .31 * (original[i - 1][k] + original[i + 1][k]));
    }
  }
  const colours = [];
  const bank = patch(parent, m.snow, n, 4, (u, v, i, j) => {
    const [power, skew] = shape[i];
    const centre = j > 0 && j < 4;
    const heightScale = centre ? (.84 + .14 * random()) * Math.sin(Math.PI * v) ** .64 : -.08;
    const shadow = (centre ? .69 + random() * .44 : .33 + random() * .38)
      * (.48 + .52 * power);
    const salt = dirt * (.43 + random() * .83);
    const shade = shadow * (1 - salt * .72);
    colours.push(shade + salt * .079, shade, shade * (1.045 - .219 * salt));
    return at(u, (v - .45 + skew) * width * power * (.902 + random() * .18),
      height * (power * .6 + .2 * ((shape[i - 1]?.[0] ?? power) + (shape[i + 1]?.[0] ?? power))) * heightScale);
  }, false, n * .031, .13);
  tint(bank, colours);

  // Low clumps catch against the melt line.
  for (const [u, power, skew] of chips) {
    const centre = width * power * (skew + random() - .44);
    const rise = height * power * (.27 + .438 * random());
    const r = (.004 + random() * .009) * (.5 + power * .5);
    const du = (.34 + random() * .924) / n;
    const tilt = random() - .5, colour = [];
    const chip = patch(parent, m.snow, 3, 2, (a, b, i, j) => {
      const top = (i === 1 || i === 2) && j === 1;
      const t = (a - .5) * (j === 1 ? 2 : 1.18);
      const shade = (top ? 1 : .45 + random() * .45) * (1 - dirt * random() * .86);
      colour.push(shade + dirt * .034, shade, shade * (1.044 - dirt * .201));
      return at(u + du * (t + .26 * b + .1 * random()),
        centre + r * ((b - .5) * 1.8 + t * tilt), top ? rise + .19 * r : rise * .726 - .0006);
    });
    tint(chip, colour);
  }
}

// Thin curtains by a warm exhaust or panel seam. Root and shoulder are wide,
// facets alternate silver and smoked ice, then taper to a refracting point.
export function icicle(parent, kit, at, length, width, wind = .2) {
  const { m, patch, random } = kit;
  const colour = [], curve = random() * .12 - .06;
  const face = steps(4, () => .34 + .63 * random());
  face[4] = face[0];
  const facets = patch(parent, m.slush, 4, 3, (u, v, i, j) => {
    const t = [0, .179, .52, 1][j];
    const r = width * [1, .77, .341, .063][j];
    const shade = face[i] * lerp(.65, 1.4, t);
    colour.push(shade, shade * 1.02, shade * 1.09);
    return [at[0] + r * Math.cos(tau * u) + curve * length * t,
      at[1] - t * length, at[2] + r * Math.sin(tau * u) * .62 + length * t * wind];
  }, false, .15, .21);
  tint(facets, colour);
}
