// Tangent faces for stamped and folded sheet metal. Each bevel shares the
// neighbouring planes' normals. Twenty-four points bound the whole pressing.
import * as THREE from 'three';

function indexed(pos, normal, uv, index) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function pressing(size, radius) {
  const pos = [], normal = [], uv = [], index = [];
  const r = Math.min(radius, ...size.map(axis => axis * .475));
  const half = size.map(axis => axis / 2);
  const point = (mask, face) => 3 * mask + face;
  for (let mask = 0; mask < 8; ++mask) {
    for (let axis = 0; axis < 3; ++axis) {
      const signs = half.map((x, i) => mask & (1 << i) ? 1 : -1);
      const p = half.map((x, i) => signs[i] * (x - (i === axis ? 0 : r)));
      pos.push(...p);
      normal.push(...signs.map((s, i) => i === axis ? s : 0));
      uv.push((p[0] + .57 * p[2]) * 3, (p[1] + .39 * p[2]) * 3);
    }
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  function triangle(i, j, k) {
    a.fromArray(pos, i * 3);
    b.fromArray(pos, j * 3).sub(a);
    c.fromArray(pos, k * 3).sub(a);
    if (b.cross(c).dot(a) > 0) index.push(i, j, k);
    else index.push(i, k, j);
  }
  function quad(i, j, k, l) {
    triangle(i, j, k);
    triangle(k, l, i);
  }
  for (let mask = 0; mask < 8; ++mask) {
    triangle(point(mask, 0), point(mask, 1), point(mask, 2));
    for (let i = 0; i < 3; ++i) {
      const j = (i + 1) % 3, k = (i + 2) % 3;
      if (!(mask & (1 << i))) {
        const next = mask | (1 << i);
        quad(point(mask, j), point(next, j), point(next, k), point(mask, k));
      }
      if (!(mask & ((1 << j) | (1 << k)))) {
        quad(point(mask, i), point(mask | (1 << j), i), point(mask | (1 << j) | (1 << k), i),
          point(mask | (1 << k), i));
      }
    }
  }
  return indexed(pos, normal, uv, index);
}

// Lathe with shared cap centres. Wire ends and small fasteners share their
// perimeter normals, while larger castings preserve the lip on each end.
export function turned(length, r, end, n, smooth) {
  const pos = [], normal = [], uv = [], index = [];
  const slope = (r - end) / length, radial = 1 / Math.hypot(1, slope);
  const step = Math.PI * 2 / n;
  for (let j = 0; j < 2; ++j) {
    const h = j ? 1 : -1, radius = j ? end : r;
    const ring = pos.length / 3;
    for (let i = 0; i <= n; ++i) {
      const x = Math.sin(i * step), z = Math.cos(i * step);
      pos.push(radius * x, length * .5 * h, radius * z);
      normal.push(x * radial, slope * radial, z * radial);
      uv.push(i / n, j);
    }
    const centre = pos.length / 3;
    pos.push(0, length * .5 * h, 0);
    normal.push(0, h, 0);
    uv.push(.5, .5);
    const cap = smooth ? ring : centre + 1;
    for (let i = 0; i < n; ++i) {
      const k = (i + 1) % n;
      if (!smooth) {
        const x = Math.sin(i * step), z = Math.cos(i * step);
        pos.push(radius * x, length * .5 * h, radius * z);
        normal.push(0, h, 0);
        uv.push(x * .5 + .5, z * .5 + .5);
      }
      index.push(centre, cap + (j ? i : k), cap + (j ? k : i));
      if (j) index.push(i, i + 1, ring + i, i + 1, ring + i + 1, ring + i);
    }
  }
  return indexed(pos, normal, uv, index);
}
