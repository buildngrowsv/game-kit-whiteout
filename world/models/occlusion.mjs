// Offline visibility bake. Work in the rigid pivot's own space so a sleeve
// never leaves its shadow behind on the chest when the elbow bends. The
// glass, lamp cores and moving weighted tail keep their transmitted light.
function shadow(depth, p, indices, size) {
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const x = p[a], y = p[a + 1], z = p[a + 2];
    const bx = p[b] - x, by = p[b + 1] - y, bz = p[b + 2] - z;
    const cx = p[c] - x, cy = p[c + 1] - y, cz = p[c + 2] - z;
    const area = bx * cy - by * cx;
    if (Math.abs(area) < .01) continue;
    const u0 = Math.ceil(x + Math.min(0, bx, cx)), u1 = x + Math.max(0, bx, cx);
    const v0 = Math.ceil(y + Math.min(0, by, cy)), v1 = y + Math.max(0, by, cy);
    for (let v = v0; v <= v1; v++) {
      for (let u = u0; u <= u1; u++) {
        const s = ((u - x) * cy - (v - y) * cx) / area;
        const r = ((v - y) * bx - (u - x) * by) / area;
        if (s < 0 || r < 0 || r + s > 1) continue;
        const i = u + v * size;
        depth[i] = Math.max(depth[i], z + s * bz + r * cz);
      }
    }
  }
}

export function bakeCreases(meshes, low) {
  if (!meshes.length) return;
  const axes = [0, 1, 2];
  const lo = axes.map(i => Math.min(...meshes.map(m => m.min[i])));
  const hi = axes.map(i => Math.max(...meshes.map(m => m.max[i])));
  const [ox, oy, oz] = axes.map(i => .5 * (lo[i] + hi[i]));
  const diameter = Math.hypot(...axes.map(i => hi[i] - lo[i]));
  if (diameter < .03) return;
  const size = Math.min(low ? 112 : 352, Math.max(80, Math.ceil(490 * diameter)));
  const depth = new Float32Array(size * size), mid = (size - 1) * .5, k = (size - 2) / diameter;
  const work = meshes.map(mesh => ({ mesh, p: new Float32Array(mesh.pos.length),
    lit: new Float32Array(mesh.pos.length / 3), total: new Float32Array(mesh.pos.length / 3) }));
  const steps = low ? 10 : 22;
  for (let j = 0; j < steps; j++) {
    // Equal areas on the sphere via the golden angle.
    const y = (j + .5) * 2 / steps - 1, d = Math.sqrt(1 - y * y);
    const a = j * 2.399963229728653, c = Math.cos(a), s = Math.sin(a);
    const x = c * d, z = s * d;
    depth.fill(-Infinity);
    for (const { mesh, p } of work) {
      const { pos } = mesh;
      for (let i = 0; i < p.length; i += 3) {
        const u = pos[i] - ox, v = pos[i + 1] - oy, w = pos[i + 2] - oz;
        p[i] = mid + k * (u * s - w * c);
        p[i + 1] = mid + k * ((u * c + w * s) * -y + v * d);
        p[i + 2] = u * x + v * y + w * z;
      }
      shadow(depth, p, mesh.faces, size);
    }
    for (const { mesh, p, lit, total } of work) {
      const n = mesh.normal;
      for (let i = 0; i < p.length; i += 3) {
        const cosine = n[i] * x + n[i + 1] * y + n[i + 2] * z;
        if (cosine <= 0) continue;
        total[i / 3] += cosine;
        const sample = depth[Math.round(p[i]) + size * Math.round(p[i + 1])];
        if (sample - p[i + 2] < .7 / (k * cosine)) lit[i / 3] += cosine;
      }
    }
  }
  for (const { mesh, lit, total } of work) {
    for (let i = 0; i < lit.length; i++) {
      const gain = .39 + .61 * (lit[i] / total[i]);
      for (let c = 0; c < 3; c++) mesh.colour[i * 4 + c] = Math.round(mesh.colour[i * 4 + c] * gain);
    }
  }
}
