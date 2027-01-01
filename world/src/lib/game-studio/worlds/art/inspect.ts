// @genflick-pure
import { bladeSpindles, rigs, scarfJoints, type HeroKey } from "./rig.ts";
import { KIT_LIMITS } from "../../kits/contract.ts";
import { GAME_PART_BYTES } from "../../web-package-layout.ts";

export const HERO_BYTES = GAME_PART_BYTES;
type NodeSpec = {
  name: string; mesh?: number; skin?: number; children?: number[]; translation?: number[];
  matrix?: number[]; rotation?: number[]; scale?: number[];
};
type Primitive = { indices: number; attributes: Record<string, number>; material: number; mode?: number;
  targets?: { POSITION: number; NORMAL?: number }[] };
type Model = {
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  asset: { version: string; extras: {
    format: string; elementId: string; revision: number; sourceDigest: string;
    metres: number; forward: string; up: string; rights: string;
  } };
  scene: number;
  scenes: { nodes: number[] }[];
  nodes: NodeSpec[];
  skins?: { joints: number[]; skeleton: number; inverseBindMatrices: number }[];
  meshes: { primitives: Primitive[]; weights?: number[]; extras?: { targetNames?: string[] } }[];
  buffers: { byteLength: number }[];
  bufferViews: { buffer: number; byteOffset: number; byteLength: number; byteStride?: number }[];
  accessors: { type: string; count: number; componentType: number; bufferView: number; byteOffset?: number; normalized?: boolean }[];
  images: { bufferView: number; mimeType: string }[];
  textures: { source: number }[];
  materials: { name: string; extras: { surface: string }; normalTexture?: { index: number };
    occlusionTexture?: { index: number }; pbrMetallicRoughness: {
      baseColorTexture?: { index: number }; metallicRoughnessTexture?: { index: number };
    } }[];
  animations: { name: string; channels: { sampler: number; target: { node: number; path: string } }[];
    samplers: { input: number; output: number; interpolation: string }[] }[];
};

export type HeroInfo = {
  key: HeroKey;
  elementId: string;
  revision: number;
  sourceDigest: string;
  rights: string;
  clips: string[];
  levels: { triangles: number; vertices: number; calls: number }[];
};

const finite = (v: number) => Number.isFinite(v) && Math.abs(v) < 8;
const integer = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n < max;

/** Hero files use the two-scene glTF subset produced by game-world-art.
 * Refuse linked files, executable extensions, alternate bind axes and cycles
 * before handing the buffer to Three. This is separate from inline kit limits. */
export function inspectHero(bytes: Uint8Array, key: HeroKey): HeroInfo | null {
  if (bytes.length < 28 || bytes.length > HERO_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (i: number) => view.getUint32(i, true);
  const bin = 28 + word(12);
  if (word(0) !== 0x46546c67 || word(4) !== 2 || word(8) !== bytes.length || word(16) !== 0x4e4f534a ||
      bin > bytes.length || word(12) > KIT_LIMITS.manifestBytes || bin % 4 || word(bin - 4) !== 0x004e4942 ||
      word(bin - 8) !== bytes.length - bin) return null;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(20, bin - 8));
    let refused = false;
    const model: Model = JSON.parse(text, (name, value) => {
      if (name === "uri" || name === "extensions" ||
          name === "sparse" || name === "__proto__" ||
          name === "prototype" || name === "constructor") refused = true;
      return value;
    });
    const meta = model.asset.extras, spec = rigs[key];
    const archived = meta.format === "genflick-hero-1";
    const validFormats = (x: string[] | undefined) => archived ? x === undefined
      : Array.isArray(x) && x.length === 1 && x[0] === "KHR_mesh_quantization";
    if (refused || model.asset.version !== "2.0" || (!archived && meta.format !== "genflick-hero-2") ||
        !validFormats(model.extensionsUsed) || !validFormats(model.extensionsRequired) ||
        meta.elementId !== spec.elementId || !integer(meta.revision, 2147483648) || meta.revision < 1 ||
        !/^[a-f0-9]{64}$/.test(meta.sourceDigest) || meta.metres !== 1 || meta.up !== "Y" || meta.forward !== "-Z" ||
        typeof meta.rights !== "string" || !meta.rights.trim() || model.scene !== 0 || model.scenes.length !== 2 ||
        model.nodes.length > 256 || model.meshes.length > 128 || model.materials.length > 128 ||
        model.buffers.length !== 1 || model.buffers[0].byteLength !== bytes.length - bin ||
        !model.images.length || model.images.length > 48 || model.animations.length > 32 || !model.animations.length ||
        model.textures.length !== model.images.length || model.textures.some(t => !integer(t.source, model.images.length))) return null;
    for (const mat of model.materials) {
      const pbr = mat.pbrMetallicRoughness;
      const maps = [pbr.baseColorTexture, pbr.metallicRoughnessTexture, mat.occlusionTexture, mat.normalTexture];
      if (typeof mat.name !== "string" || typeof mat.extras?.surface !== "string" ||
          maps.some(m => m !== undefined && !integer(m.index, model.textures.length)) ||
          (!mat.name.startsWith("far-") && mat.extras.surface !== "glass" && maps.some(m => !m))) return null;
    }
    let end = 0;
    for (const part of model.bufferViews) {
      if (part.buffer !== 0 || !integer(part.byteOffset, bytes.length - bin) || part.byteOffset % 4 || part.byteOffset < end ||
          !integer(part.byteLength, bytes.length - bin + 1) || part.byteLength < 1 ||
          (part.byteStride !== undefined && (archived || part.byteStride !== 4)) ||
          bin + part.byteOffset + part.byteLength > bytes.length) return null;
      end = part.byteOffset + part.byteLength;
    }
    const widths = new Map([["SCALAR", 1], ["VEC2", 2], ["VEC3", 3], ["VEC4", 4], ["MAT4",16]]);
    const sizes = new Map([[5120, 1], [5121, 1], [5123, 2], [5125, 4], [5126, 4]]);
    let elements = 0;
    for (const a of model.accessors) {
      const width = widths.get(a.type), size = sizes.get(a.componentType);
      const packed = !archived && a.componentType === 5120 && a.type === "VEC3" && a.normalized === true;
      if (!size || !width || !integer(a.bufferView, model.bufferViews.length) ||
          (a.byteOffset ?? 0) !== 0 || !integer(a.count, 1_500_001) || a.count === 0 ||
          (a.componentType === 5120 && !packed) ||
          model.bufferViews[a.bufferView].byteStride !== (packed ? 4 : undefined) ||
          a.count * (packed ? 4 : size * width) !== model.bufferViews[a.bufferView].byteLength ||
          (elements += a.count * (packed ? 4 : size * width)) > HERO_BYTES) return null;
      if (a.componentType === 5126) {
        const buffer = model.bufferViews[a.bufferView], start = bin + buffer.byteOffset;
        for (let i = start; i < start + buffer.byteLength; i += 4) {
          if (!Number.isFinite(view.getFloat32(i, true))) return null;
        }
      }
    }
    let pixels = 0;
    for (const image of model.images) {
      const part = model.bufferViews[image.bufferView], pos = bin + part.byteOffset;
      if (image.mimeType !== "image/png" || part.byteLength < 33 || word(pos) !== 0x474e5089 ||
          word(pos + 4) !== 0x0a1a0a0d || word(pos + 12) !== 0x52444849) return null;
      const w = view.getUint32(pos + 16), h = view.getUint32(pos + 20);
      if (!w || !h || w > 2048 || h > 2048 || (pixels += w * h) > 8 * 1024 ** 2) return null;
    }
    const seen = new Set<number>(), usedMeshes = new Set<number>();
    const levels: HeroInfo["levels"] = [];
    const parents: Readonly<Record<string, string>> = spec.parents;
    const rest = new Map<string, string>();
    if (model.skins?.length !== 2) return null;
    const skinNames = archived && key === "rima" ? scarfJoints : spec.skin.joints;
    const animated = new Set<number>();
    for (const [level, scene] of model.scenes.entries()) {
      if (scene.nodes.length !== 2) return null;
      const pending = [{ index: scene.nodes[0], parent: null as string | null }];
      const joints = new Set<string>();
      const expressions = new Set<string>();
      const prefix = level === 0 ? "" : "far_";
      const skin = model.skins[level];
      const matrices = model.accessors[skin.inverseBindMatrices];
      if (skin.joints.length !== skinNames.length || skin.skeleton !== skin.joints[0] ||
          matrices.type !== "MAT4" || matrices.count !== skin.joints.length || matrices.componentType !== 5126 ||
          skin.joints.some((node, i) => model.nodes[node].name !== prefix + skinNames[i]) ||
          model.nodes[scene.nodes[1]].skin !== level) return null;
      pending.push({ index: scene.nodes[1], parent: spec.skin.pivot });
      let calls = 0, triangles = 0, vertices = 0;
      while (pending.length) {
        const { index, parent } = pending.pop()!;
        if (!integer(index, model.nodes.length) || seen.has(index)) return null;
        seen.add(index);
        const node = model.nodes[index];
        if (node.rotation || node.scale || node.matrix || !node.name.startsWith(prefix) ||
            (node.skin !== undefined && (index !== scene.nodes[1] || node.mesh === undefined))) return null;
        const name = node.name.slice(prefix.length);
        if (node.mesh !== undefined) {
          if (parent === null || name !== (parent || key) + "_surface" || node.translation || node.children ||
              !integer(node.mesh, model.meshes.length) || usedMeshes.has(node.mesh)) return null;
          usedMeshes.add(node.mesh);
          // GLTFLoader addresses each live blend by extras.targetNames, not
          // the numeric accessor. A renamed target would silently leave a
          // fixed stare or an open palm despite a valid animation payload.
          const mesh = model.meshes[node.mesh];
          const expression = key !== "rima" || level ? undefined : parent === "head" ? "Blink"
            : !archived && parent === "handL" ? "GripL" : !archived && parent === "handR" ? "GripR" : undefined;
          if (expression) {
            if (expressions.has(expression) || mesh.extras?.targetNames?.length !== 1 ||
                mesh.extras.targetNames[0] !== expression || mesh.weights?.length !== 1 || mesh.weights[0] !== 0) return null;
            expressions.add(expression);
          } else if (mesh.extras?.targetNames !== undefined || mesh.weights !== undefined) return null;
          if (!mesh.primitives.length) return null;
          for (const p of mesh.primitives) {
            const pos = model.accessors[p.attributes.POSITION], indices = model.accessors[p.indices];
            if (node.skin !== undefined) {
              const bones = model.accessors[p.attributes.JOINTS_0], weights = model.accessors[p.attributes.WEIGHTS_0];
              if (bones.type !== "VEC4" || weights.type !== "VEC4" || bones.componentType !== 5121 ||
                  weights.componentType !== 5121 || bones.normalized) return null;
              const first = bin + model.bufferViews[bones.bufferView].byteOffset;
              for (let i = first; i < first + 4 * bones.count; i++) if (bytes[i] >= skin.joints.length) return null;
              const start = bin + model.bufferViews[weights.bufferView].byteOffset;
              if (!weights.normalized) return null;
              for (let i = start; i < start + 4 * weights.count; i += 4) {
                if (bytes[i] + bytes[i + 1] + bytes[i + 2] + bytes[i + 3] !== 255) return null;
              }
            }
            if ((p.mode ?? 4) !== 4 || !integer(p.material, model.materials.length) ||
                pos.type !== "VEC3" || pos.componentType !== 5126 || indices.type !== "SCALAR" ||
                ![5123,5125].includes(indices.componentType) || indices.count % 3 ||
                Object.values(p.attributes).some(id => model.accessors[id].count !== pos.count)) return null;
            if (++calls > 256 || (triangles += indices.count / 3) > 500_000 || (vertices += pos.count) > 500_000) return null;
            if (Boolean(expression) !== (p.targets !== undefined)) return null;
            if (p.targets !== undefined) {
              if (p.targets.length !== 1 ||
                  Object.keys(p.targets[0]).some(attr => attr !== "POSITION" && (archived || attr !== "NORMAL"))) return null;
              const norm = p.targets[0].NORMAL;
              if (norm !== undefined) {
                if (!integer(norm, model.accessors.length)) return null;
                const deltaNormal = model.accessors[norm];
                if (deltaNormal.count !== pos.count || deltaNormal.type !== "VEC3" ||
                    deltaNormal.componentType !== 5120 || !deltaNormal.normalized) return null;
              }
              const delta = model.accessors[p.targets[0].POSITION];
              if (delta.type !== "VEC3" || delta.componentType !== 5126 || delta.count !== pos.count) return null;
            }
            const normal = model.accessors[p.attributes.NORMAL], color = model.accessors[p.attributes.COLOR_0];
            const tex = model.accessors[p.attributes.TEXCOORD_0];
            const packedNormal = !archived && normal.componentType === 5120 && normal.normalized;
            const packedUV = !archived && tex?.componentType === 5123 && tex.normalized;
            if (normal.type !== "VEC3" || (normal.componentType !== 5126 && !packedNormal) || color.type !== "VEC4" ||
                color.componentType !== 5121 || color.normalized !== true ||
                (tex ? tex.type !== "VEC2" || (tex.componentType !== 5126 && !packedUV) : level === 0)) return null;
            const offset = bin + model.bufferViews[indices.bufferView].byteOffset;
            for (let i = 0; i < indices.count; i++) {
              if ((indices.componentType === 5123 ? view.getUint16(offset + i * 2, true) :
                view.getUint32(offset + i * 4, true)) >= pos.count) return null;
            }
          }
        } else {
          if (joints.has(name) || (parent === null ? name !== key : !Object.hasOwn(parents, name) || parents[name] !== parent) ||
              node.translation?.length !== 3 || !node.translation.every(finite)) return null;
          joints.add(name);
          if (!level && name !== key) animated.add(index);
          const position = node.translation.join(",");
          if (level === 0) rest.set(name, position);
          else if (rest.get(name) !== position) return null;
          for (const child of node.children ?? []) pending.push({ index: child, parent: name === key ? "" : name });
        }
      }
      if (!level && key === "rima" && expressions.size !== (archived ? 1 : 3)) return null;
      if (!calls || Object.keys(parents).some(name =>
        !joints.has(name) && !(archived && key === "rescue" && Object.hasOwn(bladeSpindles, name)))) return null;
      levels.push({ triangles, vertices, calls });
    }
    if (seen.size !== model.nodes.length || usedMeshes.size !== model.meshes.length ||
        levels[1].triangles >= levels[0].triangles) return null;
    for (const clip of model.animations) {
      if (typeof clip.name !== "string" || !clip.name || !clip.channels.length || clip.channels.length > 256 ||
          clip.samplers.length !== clip.channels.length) return null;
      for (const { sampler, target } of clip.channels) {
        if (!integer(sampler, clip.samplers.length) || !animated.has(target.node) ||
            (target.path !== "translation" && target.path !== "rotation")) return null;
        const track = clip.samplers[sampler];
        const time = model.accessors[track.input], values = model.accessors[track.output];
        if (track.interpolation !== "LINEAR" || time.type !== "SCALAR" || time.componentType !== 5126 ||
            values.type !== (target.path === "rotation" ? "VEC4" : "VEC3") || values.componentType !== 5126 ||
            values.count !== time.count || time.count > 4096) return null;
      }
    }
    const { elementId, revision, sourceDigest, rights } = meta;
    return { key, elementId, revision, sourceDigest, rights, clips: model.animations.map(a => a.name), levels };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError) return null;
    throw error;
  }
}
