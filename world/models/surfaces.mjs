// Material recipes are functions of UV coordinates and deterministic grain.
// The exporter embeds a height-derived tangent normal and a linear packed
// occlusion, roughness and metalness map alongside the sRGB pigment.
import { clamp, grain, mix, noise, png, rgb, tau } from "../materials/raster.mjs";

const resolutions = {
  cloth: 192, hair: 96, skin: 96, leather: 96, rope: 80,
  paint: 80, metal: 80, snow: 80, rubber: 80, pane: 128, spray: 160,
};
const wave = t => Math.cos(tau * t);
const scale = n => 255 * clamp(n);

// Each sample gives relief, reflected colour, roughness multiplier and the
// amount of cold surface deposit. Most dyes are carried by the mesh vertices.
function sample(kind, u, v, g) {
  const stain = noise(u, v, 7), speck = noise(u, v, 32);
  switch (kind) {
    case "cloth": {
      // Two threads over, two under. Offset the next row by one crossing.
      const a = u * 40 + .08 * stain, b = v * 40 + .08 * speck;
      const warp = .5 - .5 * wave(a), weft = .5 - .5 * wave(b);
      const rib = (Math.floor(a) + Math.floor(b)) % 4 < 2 ? warp : weft;
      const fibre = .53 * rib + .21 * warp * weft + .18 * g + .11 * stain;
      return [fibre, .81 + .23 * fibre, .98 - .09 * rib, 0];
    }
    case "hair": {
      const sweep = 21 * u + .32 * wave(2 * v + u) + .22 * stain;
      const lock = .13 * wave(sweep) + .08 * wave(2 * sweep) + .08 * g;
      return [lock, .85 + lock, .87 - .52 * lock, 0];
    }
    case "skin": {
      const pore = clamp((g - .31) * 6) * (.55 + .43 * speck);
      return [.055 * g - .18 * pore, .975 + .045 * stain - .16 * pore, .9 + .17 * stain + .07 * pore, 0];
    }
    case "leather": {
      const grainFold = Math.abs(speck + .23 * stain);
      return [.34 * grainFold + .14 * g, .84 + .21 * grainFold + .06 * g, .92 - .24 * grainFold, 0];
    }
    case "rope": {
      const lay = wave(5 * u - 12 * v + .08 * stain);
      return [.19 * lay + .17 * g, .9 + .08 * lay, .91 - .08 * lay, 0];
    }
    case "metal": {
      const brush = noise(u, v, 5, 64);
      return [.08 * brush + .032 * g, .93 + .12 * brush + .032 * g, .87 + .24 * brush, 0];
    }
    case "rubber":
      return [.1 * g + .04 * stain, .92 + .12 * speck, .96 + .08 * g, 0];
    case "snow":
      return [.23 * g + .18 * speck, .94 + .08 * g, .94 - .19 * speck, 0];
    case "paint":
      return [.032 * speck + .021 * g, .975 + .045 * stain, .87 + .21 * speck, 0];
    case "pane": {
      // Keep the central pane clear and register frost against the gasket.
      // The in-game wipers clear the swept sectors in a separate shader.
      const margin = Math.min(u, 1 - u, v, 1 - v);
      const rim = clamp((.095 - margin + .066 * stain + .032 * speck) * 17);
      const branch = Math.abs(wave(11 * u + 8 * v + .51 * speck));
      const frost = rim * (.63 + .28 * branch + .24 * g);
      return [.21 * frost, 1, .12 + .72 * frost, frost];
    }
    case "spray": {
      // Splashes collect low on each sill and break up into vertical rivulets.
      const streak = noise(u + .009 * speck, v, 51, 4);
      const wet = clamp(.16 + .44 * stain + .33 * speck + .28 * streak + .28 * g);
      const ledge = clamp((v - .22) * 1.62) * clamp((1 - v) * 15);
      const chalk = clamp(wet * 1.9 + (g > .414 ? .24 : 0)) * ledge;
      return [.18 * chalk + .04 * g, .95 - .13 * wet, .76 + .22 * chalk + .08 * g, chalk];
    }
    default: throw new Error("Missing surface " + kind);
  }
}

function maps(kind, embed) {
  const n = resolutions[kind], count = n ** 2;
  const height = new Float32Array(count), value = new Float32Array(count), frost = new Float32Array(count);
  const packed = new Int32Array(count), normals = new Int32Array(count);
  const send = (name, pixels) => embed(kind + "-" + name, png({ pixels, width: n, height: n }));
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
    const i = y * n + x;
    const [h, dye, roughness, salt] = sample(kind, (x+.5)/n, (y+.5)/n, grain(x, y));
    height[i] = h;
    value[i] = dye;
    frost[i] = salt;
    packed[i] = rgb(scale(.96 + .11*h), scale(roughness), scale(1 - .91*salt));
  }
  const at = (x, y) => height[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
    const du = at(x - 1, y) - at(x + 1, y);
    const dv = at(x, y - 1) - at(x, y + 1);
    const k = 127.5 / Math.hypot(du, dv, 1);
    normals[y*n + x] = rgb(127.5 + k*du, 127.5 + k*dv, 127.5 + k);
  }
  const tints = new Map();
  function pigment(base) {
    if (!tints.has(base)) {
      const pixels = new Int32Array(count);
      const r = base >> 16, g = (base >> 8) & 255, b = base & 255;
      for (let i = 0; i < count; ++i) {
        const v = value[i];
        pixels[i] = mix(rgb(v*r, v*g, v*b), 0xe4ecef, frost[i]);
      }
      tints.set(base, send(base.toString(16), pixels));
    }
    return tints.get(base);
  }
  return { pigment, packed: send("orm", packed), normal: send("normal", normals) };
}

export function paintShop(doc, append) {
  const families = new Map(), materials = new Map();
  function embed(name, bytes) {
    const source = doc.images.push({ name, mimeType: "image/png", bufferView: append(bytes) }) - 1;
    return { index: doc.textures.push({ name, source }) - 1 };
  }
  return (source, level, road) => {
    const surface = source.userData.surface;
    const distant = level && surface !== "glass";
    // Lamp circuits stay individually addressable across both resolutions.
    const name = distant ? (surface === "metal" ? "far-metal" : "far-matte")
      : (road ? "spray-" : "") + source.name;
    if (materials.has(name)) return materials.get(name);
    const kind = road ? "spray" : source.transparent ? "pane" : surface;
    const colouredMap = !level && (kind === "spray" || kind === "pane");
    const tintScale = !level && surface === "hair" ? 5 : 1;
    const tint = 1 / tintScale;
    const pbr = {
      baseColorFactor: [tint, tint, tint, source.opacity],
      roughnessFactor: distant ? .7 : source.transparent ? .9 : road ? .61 : Math.min(1, 1.08 * source.roughness),
      metallicFactor: distant ? (surface === "metal" ? .55 : 0) : source.metalness,
    };
    const entry = { name, doubleSided: source.side === 2, extras: { surface }, pbrMetallicRoughness: pbr };
    if (source.transparent) entry.alphaMode = "BLEND";
    if (source.emissive.getHex()) {
      entry.emissiveFactor = source.emissive.toArray().map(v => clamp(v * source.emissiveIntensity));
    }
    if (!level && kind !== "glass") {
      if (!Object.hasOwn(resolutions, kind)) throw new Error("No material recipe for " + kind);
      if (!families.has(kind)) families.set(kind, maps(kind, embed));
      const family = families.get(kind);
      pbr.baseColorTexture = family.pigment(colouredMap ? source.color.getHex() : 0xffffff);
      pbr.metallicRoughnessTexture = family.packed;
      entry.occlusionTexture = { ...family.packed, strength: .62 };
      entry.normalTexture = { ...family.normal, scale: surface === "skin" ? .38 : .72 };
    }
    const binding = { id: doc.materials.push(entry) - 1, density: 1, colouredMap, tintScale };
    materials.set(name, binding);
    return binding;
  };
}
