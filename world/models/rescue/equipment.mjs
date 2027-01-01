import { crust } from './weather.mjs';
import { hands, lerp, pivot, steps, tau } from './forms.mjs';

function rack(body, kit) {
  const { near, m, pin, box, sweep, drift, rime, fleck, random } = kit;
  for (const z of [.082, .919]) {
    box(body, m.slate, [0, 1.527, z], [1.29, .04, .059], .016);
    for (const s of hands) {
      box(body, m.black, [s * .583, 1.507, z], [.063, .065, .11], .012);
      pin(body, m.alloy, [s * .604, 1.507, z], [s * .622, 1.507, z], .012, .012, 6);
    }
  }
  for (const s of hands) {
    const side = s * .635;
    const rail = [[side, 1.545, -.069], [side, 1.605, -.046], [side, 1.628, -.012],
      [side, 1.628, 1.053], [side, 1.613, 1.092], [side, 1.545, 1.12]];
    sweep(body, m.slate, rail, .016);
    pin(body, m.slate, [side, 1.55, -.069], [side, 1.55, 1.12], .021);
    for (const z of [.256, .769]) pin(body, m.slate, [side, 1.543, z], [side, 1.639, z], .014);
    drift(body, m.snow, steps(near ? 22 : 6, t => [side, 1.643, lerp(-.01, .676, t)]), .009);
    crust(body, kit, 61, .023, .014, .28, (u, v, h) =>
      [side + v, 1.642 + h, lerp(-.016, 1.053, u)]);
  }
  for (let i = 0; i < 9; ++i) {
    const z = lerp(-.057, 1.111, i / 8);
    box(body, m.slate, [0, 1.553, z], [1.27, .034, .047], .01);
  }
  const aft = [[-.582, 1.555, 1.108], [-.538, 1.619, 1.105], [-.51, 1.625, 1.105],
    [.51, 1.625, 1.105], [.538, 1.619, 1.105], [.582, 1.555, 1.108]];
  sweep(body, m.slate, aft, .013);
  if (near) {
    for (const x of [-.331, .331]) pin(body, m.black, [x, 1.563, 1.105], [x, 1.63, 1.105], .01);
    rime(body, 65, (u, v, h) => [lerp(-.532, .532, u), 1.637 + .009 * h, 1.117 - .028 * v], .24);
    crust(body, kit, 82, .022, .014, .27, (u, v, h) =>
      [lerp(-.532, .532, u), 1.636 + h, 1.105 + v]);
    for (let i = 0; i < 109; ++i) {
      const x = lerp(-.565, .565, random());
      fleck(body, i % 3 ? m.snow : m.slush, [x, 1.554 + (random() - .5) * .022, 1.136],
        [.001 + .009 * random(), .0007, 0], [.001, .0058 * random(), 0]);
    }
  }

  // Magnetic beacon, amber Fresnel ribs and an exposed weatherproof cable.
  const lamp = (mat, from, to, a, b = a) =>
    pin(body, mat, [.515, from, .57], [.515, to, .57], a, b, near ? 28 : 12);
  lamp(m.black, 1.552, 1.616, .101, .098);
  lamp(m.alloy, 1.606, 1.628, .102, .098);
  lamp(m.amber, 1.625, 1.753, .096, .085);
  lamp(m.beacon, 1.646, 1.735, .097, .087);
  lamp(m.beacon, 1.751, 1.779, .085, .068);
  lamp(m.amber, 1.779, 1.786, .068, .052);
  if (near) {
    for (let j = 0; j < 5; ++j) {
      lamp(m.amber, 1.642 + .021 * j, 1.648 + .021 * j, .099 - .002 * j);
    }
    for (let j = 0; j < 4; ++j) {
      const a = tau * j / 4 + .165, x = .515 + .095 * Math.cos(a), z = .57 + .095 * Math.sin(a);
      pin(body, m.slate, [x, 1.618, z], [x, 1.634, z], .008, .007, 6);
      pin(body, m.steel, [x, 1.634, z], [x, 1.638, z], .004);
    }
    sweep(body, m.black, [[.515, 1.574, .57], [.419, 1.528, .624],
      [.331, 1.46, .861], [.34, 1.443, 1.277]], .006);
  }
  for (const s of hands) {
    const x = s * .529, z = s < 0 ? .129 : 1.023;
    const mast = s === -1 ? 2.399 : 2.281;
    pin(body, m.black, [x, 1.541, z], [x, 1.668, z], .021, .015);
    pin(body, m.slate, [x, 1.664, z], [x + s * .043, mast, z + .097], .008, .0037);
    if (near) {
      for (let j = 0; j < 4; ++j)
        pin(body, m.alloy, [x, 1.596 + .017 * j, z], [x, 1.601 + .017 * j, z], .018);
      pin(body, m.black, [x + s * .043, mast - .015, z + .097], [x + s * .043, mast, z + .097], .007);
    }
  }
}

function tie(cargo, kit, x, depth, height) {
  const { m, near, sweep, patch, box, pin } = kit;
  // Webbing wraps around the lid, down past the case and under the feet.
  // The buckle faces back where a rescuer standing on the bumper can reach it.
  const top = height + .008;
  const path = [[depth - .046, .006], [depth, .017], [depth + .011, .044],
    [depth + .011, top - .041], [depth + .003, top - .014], [depth - .022, top],
    [-depth + .022, top], [-depth - .003, top - .014], [-depth - .011, top - .041],
    [-depth - .011, .044], [-depth, .017], [-depth + .046, .006]];
  const edge = offset => path.map(([z, y]) => [x + offset, y, z]);
  patch(cargo, m.belt, 1, path.length - 1,
    (u, v, i, j) => [x + (u - .5) * .047, path[j][1], path[j][0]]);
  for (const h of hands) {
    sweep(cargo, m.belt, edge(.021 * h), .0043);
    if (near) {
      sweep(cargo, m.rust, edge(.016 * h), .0019, 4);
      for (let j = 0; j < 7; ++j)
        box(cargo, m.stripe, [x + h * .014, top + .001, -.16 + j * .019], [.0019, .001, .008]);
    }
  }
  const buckleZ = depth + .02, y = height * (x < 0 ? .538 : .596);
  box(cargo, m.black, [x, y, buckleZ], [.066, .066, .017], .007);
  for (const h of hands) {
    box(cargo, m.steel, [x, y + .027 * h, buckleZ + .011], [.067, .009, .012], .003);
    box(cargo, m.steel, [x + .029 * h, y, buckleZ + .011], [.009, .054, .012], .003);
  }
  if (near) {
    pin(cargo, m.steel, [x, y - .027, buckleZ + .019], [x, y + .006, buckleZ + .016], .004);
    for (let j = 0; j < 3; ++j)
      pin(cargo, m.black, [x, y - .049 - j * .023, depth + .009],
        [x, y - .049 - j * .023, depth + .014], .003);
    const length = x < 0 ? .113 : .081;
    patch(cargo, m.belt, 3, 8, (u, v) => [
      x + (u - .5) * .036 + .01 * v ** 2, y - .009 - v * length,
      buckleZ + .006 + .009 * Math.sin(v * Math.PI) + (u - .5) ** 2 * .009,
    ], true);
    for (let j = -2; j <= 2; ++j)
      pin(cargo, m.rust, [x + .01 + j * .006, y - length, buckleZ + .008],
        [x + .012 + j * .006, y - length - .012 - .003 * Math.cos(j * 3), buckleZ + .007],
        .0018, .0005, 4);
  }
}

export function equipment(body, kit, revision) {
  const { near, m, pin, box, patch, drift, sweep, random, rime, fleck } = kit;
  rack(body, kit);
  const cargo = pivot(body, 'cargo', [-.11, 1.57, .58]);
  const original = revision === 1;
  const finish = original ? m.gold : m.paint;
  const halfW = original ? .361 : .379;
  const depth = original ? .312 : .279;
  const height = original ? .427 : .321;
  const sealY = height * .628;
  const rounded = (mat, h, y, w, d, r) => {
    const part = box(cargo, mat, [0, y, 0], [2 * w, h, 2 * d], r);
    if (!near || mat !== m.paint) return;
    part.userData.roadSpray = true;
    const { position, uv } = part.geometry.attributes;
    for (let i = 0; i < position.count; ++i) {
      const x = position.getX(i), a = y + position.getY(i), z = position.getZ(i);
      uv.setXY(i, .43 + .947 * x + .59 * z, .539 + .927 * a + .241 * z);
    }
  };
  rounded(m.black, .038, .019, halfW - .011, depth - .011, .015);
  rounded(finish, sealY - .017, (sealY + .017) / 2, halfW - .006, depth - .006, .03);
  rounded(m.edge, .026, sealY, halfW, depth, .011);
  rounded(finish, height - sealY, (height + sealY) / 2 + .001, halfW, depth, .039);
  rounded(m.black, .009, sealY, halfW + .001, depth + .001, .004);
  rounded(m.alloy, .019, .045, halfW, depth, .008);

  for (const h of hands) {
    // White diagonal traverses both halves of the shell, broken at the gasket.
    const flash = (off, w, slope, mat) => {
      for (const [a, b, z] of [[.049, sealY - .013, depth - .005],
        [sealY + .009, height - .031, depth + .001]]) {
        patch(cargo, mat, 1, 1, (u, v) => {
          const y = lerp(a, b, v);
          return [off + (u - .5) * w + slope * (y - height * .5), y, z * h];
        }, h === -1);
      }
    };
    if (original) {
      for (const s of hands) flash(.096 * s, .084, -.47, m.slate);
      for (let i = -1; i <= 1; ++i)
        box(cargo, m.black, [h * halfW, height * .341, i * .119], [.033, sealY - .076, .034], .014);
    } else {
      if (h > 0) flash(.035, .117, .888, m.stripe);
      // An ivory first-aid stencil is clear in both cameras, including
      // the lower detail version. Worn through at the corners and latch.
      const cx = h > 0 ? .152 : 0;
      const cy = .122, r = h > 0 ? .047 : .055;
      for (const [x, y, w, b] of [[0, 0, 2, .632], [0, -.652, .632, .678], [0, .652, .632, .678]]) {
        patch(cargo, m.stripe, 1, 1, (u, v) => [
          cx + (x + w * (u - .5)) * r, cy + (y + b * (v - .5)) * r, h * (depth - .0045),
        ], h < 0);
      }
      if (near) {
        for (let j = 0; j < 29; ++j) {
          const a = (2 * random() - 1) * r, b = (2 * random() - 1) * r * .32;
          const t = j % 2;
          const chip = [cx + (t ? b : a), cy + (t ? a : b), h * (depth - .0038)];
          fleck(cargo, j % 3 ? m.edge : m.salt, chip, [.001 + random() * .006, .001, 0],
            [-.0004, .001 + .002 * random(), 0]);
        }
      }
    }
    // Keeper plates and return handles.
    box(cargo, m.slate, [h * halfW, sealY * .81, 0], [.023, .083, .207], .011);
    sweep(cargo, m.black, [[h * halfW, sealY * .8, -.077], [h * (halfW + .022), sealY * .6, -.071],
      [h * (halfW + .022), sealY * .6, .071], [h * halfW, sealY * .8, .077]], .013);
    for (const s of hands) {
      const x = s * (halfW - .068);
      box(cargo, m.alloy, [x, .058, depth * h], [.058, .078, .017], .006);
      box(cargo, m.steel, [x, .063, (depth + .011) * h], [.041, .033, .012], .005);
      if (original) {
        box(cargo, m.slate, [s * (halfW - .024), height - .041, h * (depth - .024)],
          [.087, .097, .083], .021);
      }
      if (near) {
        pin(cargo, m.alloy, [x, .069, (depth + .015) * h], [x, .069, (depth + .023) * h], .006);
        for (const j of hands) {
          pin(cargo, m.steel, [h * halfW, sealY * .81 + .022 * j, s * .086],
            [h * (halfW + .019), sealY * .81 + .022 * j, s * .086], .005);
        }
      }
    }
    tie(cargo, kit, h * (halfW - .135), depth, height);
    rime(cargo, 52, (u, v, d) => [lerp(-halfW + .008, halfW - .008, u),
      height + d * .022, h * (depth - .034 - .099 * v)], .2);
    rime(cargo, 41, (u, v, d) => [lerp(-halfW + .043, halfW - .043, u),
      height - .019 + .011 * d - .017 * v, h * (depth - .007 + .012 * d)], .19);
    crust(cargo, kit, h > 0 ? 78 : 49, .074, .019, .2, (u, v, d) =>
      [lerp(-halfW + .032, halfW - .032, u), height + d, h * (depth - .054 + v)]);
    crust(cargo, kit, h > 0 ? 68 : 47, .024, .012, .31, (u, v, d) =>
      [lerp(-halfW + .04, halfW - .043, u), height - .025 + d * .6 + v, h * (depth - .005 + d)]);
    drift(cargo, m.slush, steps(near ? 24 : 7, t =>
      [lerp(-halfW + .054, halfW - .06, t), .056, h * (depth - .001)]), .011);
  }
  const handle = [[-.093, height, 0], [-.089, height + .025, 0],
    [.089, height + .025, 0], [.093, height, 0]];
  sweep(cargo, m.black, handle, .013);
  if (original) {
    for (const z of [-.151, -.094, .094, .151])
      box(cargo, m.slate, [0, height, z], [.447, .025, .023], .011);
  }
  if (!near) return;
  // Chips, latch scratches and frost retained in the lid's recessed edge.
  for (let i = 0; i < 244; ++i) {
    const x = (random() - .5) * .66;
    const y = i % 3 ? height - .031 - .123 * random() ** 2 : .059 + .11 * random();
    const z = depth + (y > sealY - .008 ? .0018 : -.0045);
    fleck(cargo, i % 6 === 0 ? m.rust : i % 3 ? m.snow : m.alloy, [x, y, z],
      [.001 + .005 * random(), .002, 0], [.001, .001 + .009 * random() ** 2, 0]);
  }
  for (const s of hands) {
    for (const layer of [0, 1, 2]) {
      const y = .084 + .006 * layer;
      sweep(cargo, m.rust, [[s * (halfW - .075), y, depth + .014],
        [s * (halfW - .028), y + .004, depth -.004],
        [s * (halfW - .018), y + .008, depth - .006]], .0015, 4);
    }
  }
  // Small enamel cold-chain indicator and opposing snowflake branches.
  const px = -.17, py = .144;
  pin(cargo, m.slate, [px, py, depth - .009], [px, py, depth + .002], .039, .039, 18);
  for (let i = 0; i < 6; ++i) {
    const a = i * tau / 6;
    const mark = (r, d) => [px + r * Math.cos(a) - d * Math.sin(a),
      py + r * Math.sin(a) + d * Math.cos(a), depth + .004];
    pin(cargo, m.stripe, mark(0, 0), mark(.029, 0), .002, .002, 5);
    for (const h of hands) pin(cargo, m.stripe, mark(.015, 0), mark(.022, .009 * h), .0015, .0015, 4);
  }
}
