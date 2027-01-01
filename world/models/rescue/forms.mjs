// Whiteout ’87. Coachbuilder's dimensions in metres, +Y up and -Z downhill.
import { pressing, turned } from './stampings.mjs';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const tau = Math.PI * 2;
export const hands = [-1, 1];
export const lerp = (a, b, u) => a + (b - a) * u;
export const along = (a, b, u) => a.map((x, i) => lerp(x, b[i], u));
export const steps = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
export const profile = (stations, t) => {
  const i = stations.findIndex(([x]) => x >= t);
  if (i <= 0) return (i < 0 ? stations.at(-1) : stations[0])[1];
  const [x, a] = stations[i - 1], [y, b] = stations[i];
  return lerp(a, b, (t - x) / (y - x));
};

export function pivot(parent, name, xyz = [0, 0, 0]) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...xyz);
  parent?.add(group);
  return group;
}

function finish(name, surface, colour, roughness, metalness = 0, light, power = 0) {
  const m = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness, name,
    side: THREE.DoubleSide, emissive: light ?? 0, emissiveIntensity: power });
  m.userData.surface = surface;
  return m;
}

function materials() {
  const glass = finish('blue smoke glazing', 'glass', 0x244055, .16, .34);
  Object.assign(glass, { transparent: true, opacity: .63, depthWrite: false });
  return {
    glass,
    paint: finish('signal vermilion', 'paint', 0xc9331c, .33, .28),
    edge: finish('worn lacquer', 'paint', 0x802518, .5, .18),
    stripe: finish('warm reflective ivory', 'paint', 0xf1e7ce, .37, .2),
    gold: finish('expedition yellow', 'paint', 0xf79d16, .38, .16),
    tyre: finish('winter compound', 'rubber', 0x20252b, .8),
    tread: finish('road contact', 'rubber', 0x38393b, .87),
    black: finish('vulcanised trim', 'rubber', 0x10151c, .6),
    slate: finish('anthracite', 'metal', 0x2a3440, .45, .55),
    steel: finish('zinc plate', 'metal', 0xa6acac, .3, .7),
    alloy: finish('salted steel', 'metal', 0x686c70, .55, .61),
    rust: finish('oxidised seams', 'metal', 0x78462f, .86, .26),
    lens: finish('garnet lens', 'glass', 0x890e0e, .2, .28, 0x9c0701, .27),
    prism: finish('ruby side reflectors', 'glass', 0xb72d20, .24, .31),
    cold: finish('bonded optical silver', 'glass', 0x95a7b3, .18, .69),
    amber: finish('indicator prism', 'glass', 0xf97e08, .22, .2, 0xf45d00, .16),
    brake: finish('brakes', 'glass', 0xff5535, .22, .14, 0xff2405, 1.8),
    head: finish('headlights', 'glass', 0xfff0ca, .2, .17, 0xffcd85, 1),
    beacon: finish('beacon', 'glass', 0xffb419, .21, .17, 0xff7800, 1.15),
    skin: finish('winter complexion', 'skin', 0xcb8966, .75),
    beard: finish('cedar stubble', 'hair', 0x392923, .89),
    hide: finish('deerskin palms', 'leather', 0xd6a574, .72),
    whites: finish('sclera', 'skin', 0xd6bc9f, .46),
    fleece: finish('night watch wool', 'cloth', 0x21304a, .89),
    parka: finish('ski patrol canvas', 'cloth', 0xc32d21, .84),
    visor: finish('polarised copper', 'glass', 0x97462a, .14, .58),
    seat: finish('blue grey moquette', 'cloth', 0x495866, .95),
    belt: finish('waxed webbing', 'leather', 0x5c3622, .7),
    salt: finish('silt', 'snow', 0x76695d, .93),
    slush: finish('hard rime', 'snow', 0x9aa9b3, .82),
    snow: finish('windpack', 'snow', 0xe1ebf0, .81),
  };
}

// The same profiles drive the pressed panels, their shut lines and the ice
// packed against them. Sheet co-ordinates remain explicit for PBR re-authoring.
export function workshop(detail) {
  const near = detail === 0, m = materials();
  let seed = 198712;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function mesh(parent, mat, geometry, xyz, rotation) {
    const item = new THREE.Mesh(geometry, mat);
    if (xyz) item.position.set(...xyz);
    if (rotation) item.rotation.set(...rotation);
    parent.add(item);
    return item;
  }

  function box(parent, mat, at, size, bevel = 0, rotation) {
    const g = !bevel || (!near && bevel < .023) ? new THREE.BoxGeometry(...size)
      : near && bevel >= .021 ? new RoundedBoxGeometry(...size, 1, bevel) : pressing(size, bevel);
    return mesh(parent, mat, g, at, rotation);
  }

  function pin(parent, mat, a, b, r, end = r, sides = near ? 10 : 6) {
    const direction = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const small = Math.max(r, end) < .011;
    const n = small && sides <= 10 ? Math.min(near ? 5 : 4, sides) : sides;
    const g = turned(direction.length(), r, end, n, small);
    const item = mesh(parent, mat, g, along(a, b, .5));
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return item;
  }

  function patch(parent, mat, n, h, at, flip = false, uScale = 1, vScale = 1) {
    const g = new THREE.BufferGeometry(), pos = [], uv = [], indices = [];
    for (let j = 0; j <= h; ++j) {
      for (let i = 0; i <= n; ++i) {
        pos.push(...at(i / n, j / h, i, j));
        uv.push(uScale * i / n, vScale * j / h);
        if (!i || !j) continue;
        const d = j * (n + 1) + i, c = d - 1, b = d - n - 1, a = b - 1;
        if (flip) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return mesh(parent, mat, g);
  }

  // Swept sections with a transported normal. Interpolating the tangent only
  // at the joins keeps the coach lines crisp without smoothing across corners.
  function sweep(parent, mat, points, radius, sides = near ? 7 : 4) {
    const path = points.map(p => new THREE.Vector3(...p));
    const normal = new THREE.Vector3(0, 1, 0), binormal = new THREE.Vector3();
    const frames = path.map((p, i) => {
      const tangent = path[Math.min(i + 1, path.length - 1)].clone()
        .sub(path[Math.max(0, i - 1)]).normalize();
      if (Math.abs(tangent.dot(normal)) > .996) normal.set(1, 0, 0);
      binormal.crossVectors(tangent, normal).normalize();
      normal.crossVectors(binormal, tangent).normalize();
      return [normal.clone(), binormal.clone()];
    });
    return patch(parent, mat, sides, path.length - 1, (u, v, i, j) => {
      const r = typeof radius === 'number' ? radius : radius[j];
      return path[j].clone().addScaledVector(frames[j][0], Math.cos(tau * u) * r)
        .addScaledVector(frames[j][1], Math.sin(tau * u) * r).toArray();
    });
  }

  // Scalloped buildup. Stationary drifts have a windward lip, a recessed
  // attachment skirt and small granular breaks in the ridgeline.
  function drift(parent, mat, points, r, stretch = [1, 1, 1]) {
    const phase = tau * random(), scale = 3 + random() * 7;
    const path = steps(points.length - 1, (t, i) => r * (.79 + random() * .29)
      * Math.min(1, .1 + 10 * t, .08 + 10 * (1 - t))
      * (.96 + Math.sin(1.91 * i + phase) * .083 + .26 * Math.sin(t * scale * tau + phase)
        + .23 * Math.cos(t * tau * 2.6 + phase)));
    const ice = sweep(parent, mat, points, path, near ? 7 : 4);
    const p = ice.geometry.attributes.position, n = near ? 8 : 5;
    const colours = [];
    for (let i = 0; i < p.count; ++i) {
      const centre = points[Math.floor(i / n)];
      const k = .94 + random() * .12;
      const shade = Math.min(1.07, .68 + .22 * random() + .26 * (p.getY(i) - centre[1]) / r);
      colours.push(shade * .97, shade, Math.min(1, shade * 1.04));
      p.setXYZ(i, centre[0] + stretch[0] * k * (p.getX(i) - centre[0]),
        centre[1] + stretch[1] * k * (p.getY(i) - centre[1]),
        centre[2] + stretch[2] * k * (p.getZ(i) - centre[2]));
    }
    ice.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    ice.geometry.computeVertexNormals();
  }
  // Irregular accumulation on a sheet of metal or glass. The feathered edge
  // is displaced in the panel tangent and rolls down towards its host. Dirt
  // is concentrated at the melt line rather than painted across every cap.
  function rime(parent, n, at, dirty = 0) {
    const count = near ? n : Math.ceil(n * .28);
    const phase = tau * random(), bands = near ? 4 : 2;
    const ridges = steps(count, t => Math.max(.035,
      .56 + .24 * Math.sin(tau * t * 3 + phase) + .24 * Math.cos(tau * t * 5 - phase)
      + .28 * Math.sin(t * 59 + phase) + .39 * (random() - .5))
      * Math.min(1, t * 9 + .02, 9.02 - t * 9));
    // Low-frequency scallops along the windward edge, granular variation
    // across its face. Tuck the margins beneath the underlying steel.
    const depth = ridges.map((r, i) => r * .35 + .235 *
      ((ridges[i - 1] ?? r) + (ridges[i + 1] ?? r))
      + .09 * ((ridges[i - 2] ?? r) + (ridges[i + 2] ?? r)));
    const colours = [];
    const sheet = patch(parent, m.snow, count, bands, (u, v, i) => {
      const h = depth[i] * (Math.sin(Math.PI * v) ** .69 * (.844 + .252 * random())) - .053;
      const grime = dirty * (.73 + .4 * random()) * (1 - h * .46);
      const shade = (.38 + h * .55 + random() * .28) * (1 - grime);
      colours.push(shade + .084 * grime, shade, shade * (1.041 - grime * .23));
      const edge = depth[i] * .895 + ridges[i] * .105;
      return at(u, edge * v, h);
    });
    sheet.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  }

  // Small patches of packed grit, preserving the underlying face orientation.
  function fleck(parent, mat, at, along, across, sample = random) {
    // Slanted spalls sit on the surface tangent, with one torn corner.
    const skew = .96 * (sample() - .5), cut = .24 + .491 * sample();
    return patch(parent, mat, 1, 1, (u, v) => at.map((p, i) =>
      p + along[i] * .74 * ((u - .5) * (1 - cut * v) + skew * (v - .5))
        + across[i] * .822 * ((v - .5) * (1 - cut * (1 - u)) - skew * (u - .5))));
  }

  return { m, near, random, mesh, box, pin, patch, sweep, drift, rime, fleck };
}
