import { crc32, deflateSync } from "node:zlib";

// Top-left origin. Use 0xRRGGBB pigments or CLEAR for a cutout.
export const CLEAR = -1;
export const tau = 2 * Math.PI;
export const clamp = n => Math.max(0, Math.min(n, 1));
export const frac = n => n - Math.floor(n);
const byte = n => Math.max(0, Math.min(255, Math.round(n)));
export const rgb = (r, g, b) => (byte(r) << 16) | (byte(g) << 8) | byte(b);
export const shade = (c, n) => rgb((c >> 16) + n, ((c >> 8) & 255) + n, (c & 255) + n);
export function mix(a, b, t) {
  const f = clamp(t);
  return rgb((a >> 16) * (1 - f) + (b >> 16) * f,
    ((a >> 8) & 255) * (1 - f) + ((b >> 8) & 255) * f,
    (a & 255) * (1 - f) + (b & 255) * f);
}

// Signed grain in [-.5, .5). Integer cell coordinates wrap at the tile edges.
export function grain(x, y) {
  let h = Math.imul(x + 41, 76114373) ^ Math.imul(y + 17, 9365851);
  h = Math.imul(h ^ (h >>> 15), 176095621);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296 - .5;
}
export function noise(u, v, cols, rows = cols) {
  const x = frac(u) * cols, y = frac(v) * rows;
  const i = Math.floor(x), j = Math.floor(y), k = (i + 1) % cols, l = (j + 1) % rows;
  const a = x - i, b = y - j;
  const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
  return (grain(i, j) * (1 - s) + grain(k, j) * s) * (1 - t) +
    (grain(i, l) * (1 - s) + grain(k, l) * s) * t;
}

export function paint(sample, width = 256, height = width) {
  const pixels = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      pixels[y * width + x] = sample((x + .5) / width, (y + .5) / height, grain(x, y));
    }
  }
  return { pixels, width, height };
}

// Cells run left to right, then down. Three.js samples the first row at high V.
export function sheet(cells, cols = 2, size = 160) {
  const rows = cells.length / cols;
  if (!Number.isInteger(rows) || !rows) throw new RangeError("Incomplete atlas row");
  return paint((u, v, g) => {
    const x = u * cols, y = v * rows;
    return cells[Math.floor(x) + cols * Math.floor(y)](frac(x), frac(y), g);
  }, size * cols, size * rows);
}

function chunk(type, data) {
  const block = Buffer.alloc(data.length + 12);
  block.writeUInt32BE(data.length);
  block.write(type, 4, "ascii");
  block.set(data, 8);
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4);
  return block;
}

export function png({ pixels, width, height }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  const channels = pixels.includes(CLEAR) ? 4 : 3;
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  const rows = Buffer.alloc(height * (1 + channels * width));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    rows[offset++] = 1; // Sub filter, one difference per channel.
    let last = 0, alpha = 0;
    for (let x = 0; x < width; x++) {
      const color = pixels[y * width + x];
      const next = color === CLEAR ? 0 : color;
      rows[offset++] = (next >> 16) - (last >> 16);
      rows[offset++] = (next >> 8) - (last >> 8);
      rows[offset++] = next - last;
      if (channels === 4) {
        const opacity = color === CLEAR ? 0 : 255;
        rows[offset++] = opacity - alpha;
        alpha = opacity;
      }
      last = next;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(rows, { level: 4 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// A few normalized drawing primitives for insignia and inlays.
export function polygon({ pixels, width, height }, ink, points) {
  const vertices = points.map(([x, y]) => [x * width, y * height]);
  for (let y = 0; y < height; y++) {
    const row = y * width, scan = y + .5, cuts = [];
    let [a, b] = vertices.at(-1);
    for (const [x, z] of vertices) {
      if ((b > scan) !== (z > scan)) cuts.push(a + (x - a) * (scan - b) / (z - b));
      a = x;
      b = z;
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i < cuts.length; i += 2) {
      const left = Math.max(0, Math.round(cuts[i])), right = Math.min(width, Math.round(cuts[i + 1]));
      if (left < right) pixels.fill(ink, row + left, row + right);
    }
  }
}

export function oval(image, ink, x, y, rx, ry = rx) {
  polygon(image, ink, Array.from({ length: 72 }, (_, i) => {
    const t = i * tau / 72;
    return [x + rx * Math.cos(t), y + ry * Math.sin(t)];
  }));
}

export function line({ pixels, width, height }, ink, thickness, points) {
  const radius = thickness * height / 2;
  let [a, b] = [points[0][0] * width, points[0][1] * height];
  for (let i = 1; i < points.length; i++) {
    const x = points[i][0] * width, y = points[i][1] * height;
    const dx = x - a, dy = y - b, d = dx * dx + dy * dy || 1;
    const left = Math.max(0, Math.floor(Math.min(a, x) - radius));
    const top = Math.max(0, Math.floor(Math.min(b, y) - radius));
    for (let j = top; j < height && j <= Math.max(b, y) + radius; j++) {
      for (let k = left; k < width && k <= Math.max(a, x) + radius; k++) {
        const u = k + .5 - a, v = j + .5 - b;
        const t = clamp((u * dx + v * dy) / d);
        if ((u - t * dx) ** 2 + (v - t * dy) ** 2 <= radius ** 2) pixels[j * width + k] = ink;
      }
    }
    a = x;
    b = y;
  }
}
