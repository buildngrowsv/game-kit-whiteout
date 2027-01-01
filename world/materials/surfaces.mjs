// Each swatch returns a pixel sampler. The noise periods are integer counts
// across one tile so a surface can repeat around a cylinder or across a floor.
import { clamp, frac, grain, mix, noise, shade, tau } from "./raster.mjs";

const { abs, cos, sin, floor, min, max } = Math;
const seam = t => .5 - abs(frac(t) - .5);

export function stone(base, vein, strength = 1) {
  return (u, v, g) => {
    const bed = noise(u, v, 4, 7), chip = noise(u, v, 18, 30);
    const streak = noise(u, v + u + .14 * bed, 5, 57);
    const seam = abs(noise(u + .031 * chip, v + .052 * bed, 5, 8) + .024 * g);
    const line = clamp(1 - seam * 39) * (.67 + chip);
    const value = bed * 55 + chip * 43 + streak * 37 + g * 39;
    return shade(mix(base, vein, line), value * strength + (g > .47 ? 19 : 0));
  };
}

export function masonry(cols, rows, base, mortar, warp = 1) {
  return (u, v, g) => {
    const y = v * rows + warp * (.095 * noise(u, v, 7, 9) + .019 * g);
    const row = floor(y);
    const x = u * cols + .5 * (row & 1) + warp * (.18 * noise(u, v, 7, 5) + .025 * g);
    const tile = grain((floor(x) + 2 * cols) % cols, (row + rows) % rows);
    const distance = min(seam(x) * rows / cols, seam(y));
    const lit = frac(x) < .1 || frac(y) < .12;
    const bevel = (lit ? 26 : -29) * clamp(1 - distance * 8);
    const dye = shade(base, tile * 52 + bevel + noise(u, v, 25) * 33);
    return shade(mix(mortar, dye, (distance - .013) * 20), 24 * g);
  };
}

export function wood(base, bark = false) {
  return (u, v, g) => {
    const x = bark ? v : u, y = bark ? u : v;
    const bend = noise(x, y, 4, 9);
    const field = y + bend * .066 + noise(x, y, 2, 3) * .09;
    const ring = frac(19 * field + .19 * sin(tau * 17 * field));
    const fibre = noise(x, field, 11, 84);
    const channel = clamp(1 - 16 * abs(ring - .12));
    const fissure = bark ? 63 * clamp(.87 - 9 * abs(fibre)) : 0;
    return shade(base, (ring - .5) * 36 - 33 * channel - fissure + 35 * bend + 52 * fibre + g * 24);
  };
}

export function metal(base, oxide, wear = 1) {
  return (u, v, g) => {
    const wash = noise(u, v, 7), grit = noise(u, v, 36);
    const bloom = clamp((wash + .57 * grit + .23 * g - .23) * 6);
    const scar = noise(u, v, 4, 124);
    const nick = scar > .35 ? 24 : 0;
    return shade(mix(base, oxide, bloom * wear), wash * 18 + grit * 29 + scar * 32 + g * 26 + nick);
  };
}

export function weave(base, threads = 52) {
  return (u, v, g) => {
    const t = tau * threads, x = cos(t * u), y = cos(t * v);
    const line = x + y + sin(t * .5 * (u + v)) * (x - y);
    return shade(base, 7 * line + 19 * noise(u, v, 6, 17) + 17 * g);
  };
}

export function damask(base, silk) {
  const cloth = weave(base);
  return (u, v, g) => {
    const x = frac(u * 5 + .5) - .5, y = frac(v * 4 + .5) - .5;
    const d = abs(x) + abs(y);
    const scroll = abs(d - .28 - .074 * cos(4 * Math.atan2(y, x)));
    const leaf = abs(x * y) < .004 && d < .2;
    const stitch = min(abs(d - .5), scroll);
    const tint = leaf ? .84 : clamp(1.2 - 30 * stitch);
    return mix(cloth(u, v, g), shade(silk, 42 * g), tint);
  };
}

export function leather(base) {
  return (u, v, g) => {
    const dye = noise(u, v, 7);
    const crack = abs(noise(u + .03 * dye, v, 44, 61) + .09 * g);
    const scuff = max(0, noise(u + v, v, 9, 107) - .19);
    return shade(base, dye * 34 - 28 * clamp(1 - 12 * crack) + 127 * scuff + g * 29);
  };
}

export function skin(base) {
  return (u, v, g) => shade(base, g * 15 + noise(u, v, 13) * 14 +
    noise(u, v, 4, 5) * 17 - (g < -.445 ? 17 : 0));
}

export function scales(body, edge, spots) {
  return (u, v, g) => {
    const n = noise(u, v, 5, 7);
    const y = 14 * v, x = u * 9;
    // The lower half of each scallop overlaps the previous row by half a pitch.
    const arc = (a, b) => abs(Math.hypot(a, b * .44) - .5);
    const d = min(arc(seam(x), frac(y / 2) * 2), arc(seam(x + .5), frac((y + 1) / 2) * 2));
    const tint = mix(body, spots, clamp((n - .14) * 14));
    return shade(mix(tint, edge, clamp(1.35 - 24 * d)), 23 * g + n * 26 - 27 * clamp(1 - d * 9));
  };
}
