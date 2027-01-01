"use client";

import {
  Group, LoadingManager, Mesh, MeshStandardMaterial, SkinnedMesh, Texture, Vector2,
  type AnimationClip, type Bone, type BufferGeometry, type Material, type Object3D, type Skeleton, type Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { WorldContext } from "../contract";
import { HERO_BYTES, inspectHero, type HeroInfo } from "./inspect";
import { installOptics, isLamp } from "./lamps";
import { layeredFinish, loadedRubber, rimFinish } from "./finishes";
import { bladeSpindles, bladeStroke, rigs, type HeroKey, type JointWriter } from "./rig";

type Context = Pick<WorldContext, "asset" | "signal">;
type Surface = { holder: Object3D; pivot: string; level: number };
type Take = {
  info: HeroInfo;
  root: Group;
  clips: AnimationClip[];
  nodes: Map<string, Object3D>;
  surfaces: Surface[];
  lamps: Map<string, MeshStandardMaterial>;
  skins: Set<Skeleton>;
  eyelids: number[][];
  grips: [number[][], number[][]];
  loads: { value: number }[];
  sweeps: Vector2;
  rotor: {value:number};
  release(): void;
};

export interface ArtHero<Key extends HeroKey, Pose> {
  readonly root: Group;
  readonly revision: number;
  readonly level: 0 | 1;
  readonly info: HeroInfo;
  readonly clips: readonly AnimationClip[];
  readonly collision: (typeof rigs)[Key]["collision"];
  pose(pose: Pose): void;
  lod(distanceMetres: number): void;
  socket(name: keyof (typeof rigs)[Key]["parents"] & string, target: Vector3): Vector3;
  /** Caller owns its blob URL. A stale or failed swap leaves the current take in place. */
  replace(url: string, expectedRevision: number): Promise<boolean>;
  dispose(): void;
}

const invalid = (why: string) => new DOMException(why, "DataError");

async function readModel(source: string, signal: AbortSignal) {
  const url = new URL(source, document.baseURI);
  const base = new URL(document.baseURI);
  if (!(url.protocol === "blob:" || (url.origin === base.origin && (url.protocol === "https:" || url.protocol === "http:")))) {
    throw invalid("Expected a packaged or local model");
  }
  const response = await fetch(url, { signal, redirect: "manual", credentials: "omit" });
  const advertised = Number(response.headers.get("content-length"));
  if (!response.ok || !response.body || advertised > HERO_BYTES) {
    await response.body?.cancel();
    throw invalid("Hero model is unavailable or too large");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > HERO_BYTES || chunks.length >= 8192) {
      await reader.cancel();
      throw invalid("Hero model exceeded its transfer limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

/** Parse only embedded resources. Parsing both levels off-scene is deliberate:
 * crossing a detail threshold never waits for a fetch or rebuilds the armature. */
async function decode(url: string, key: HeroKey, signal: AbortSignal): Promise<Take> {
  const bytes = await readModel(url, signal);
  const info = inspectHero(bytes, key);
  if (!info) throw invalid("Incompatible hero rig");
  signal.throwIfAborted();
  const manager = new LoadingManager();
  let missing = false;
  manager.onError = () => { missing = true; };
  manager.setURLModifier(path => {
    if (!path.startsWith("blob:")) throw invalid("A hero surface must be embedded");
    return path;
  });
  const model = await new GLTFLoader(manager).parseAsync(bytes.buffer, "");
  const root = model.scene, nodes = new Map<string, Object3D>();
  const materials = new Set<Material>(), geometry = new Set<BufferGeometry>();
  const maps = new Set<Texture>(), lamps = new Map<string, MeshStandardMaterial>();
  const surfaces: Surface[] = [];
  const skins = new Set<Skeleton>();
  const eyelids: number[][] = [];
  const grips: Take["grips"] = [[], []];
  const loads = Array.from({length: 4}, () => ({value: 1}));
  const sweeps = new Vector2();
  const rotor = { value: 0 };
  const axle = new Map<Object3D, number>();
  if (key === "rescue") {
    for (const [i, joint] of ["wheelFL", "wheelFR", "wheelRL", "wheelRR"].entries()) {
      for (const [j, scene] of model.scenes.entries()) {
        scene.getObjectByName((j ? "far_" : "") + joint)?.traverse(mesh => axle.set(mesh, i));
      }
    }
  }
  const finishes = new Map<Material, Material>();
  const rims = new Map<Material, Material>();
  const tyres = loads.map(() => new Map<Material, Material>());
  function finish(source: Material, wheel?: number) {
    if (wheel !== undefined && source instanceof MeshStandardMaterial && source.userData.surface === "metal") {
      const cached = rims.get(source);
      if (cached) return cached;
      const rim = rimFinish(source);
      rims.set(source, rim);
      materials.add(source);
      return rim;
    }
    if (wheel !== undefined && source instanceof MeshStandardMaterial &&
        (source.userData.surface === "rubber" || source.userData.surface === "snow" ||
          source.name === "far-matte")) {
      const cached = tyres[wheel].get(source);
      if (cached) return cached;
      const tyre = source.clone();
      loadedRubber(tyre,loads[wheel]);
      tyres[wheel].set(source,tyre);
      materials.add(source);
      return tyre;
    }
    const cached = finishes.get(source);
    if (cached) return cached;
    const mat = source instanceof MeshStandardMaterial ? layeredFinish(source, sweeps) : source;
    if (source !== mat) source.dispose();
    finishes.set(source, mat);
    return mat;
  }
  for (const scene of model.scenes) scene.traverse(node => {
    if (!(node instanceof Mesh)) return;
    geometry.add(node.geometry);
    if (node.morphTargetDictionary?.Blink === 0 && node.morphTargetInfluences) {
      eyelids.push(node.morphTargetInfluences);
    }
    if (node.morphTargetDictionary?.GripL === 0 && node.morphTargetInfluences) grips[0].push(node.morphTargetInfluences);
    if (node.morphTargetDictionary?.GripR === 0 && node.morphTargetInfluences) grips[1].push(node.morphTargetInfluences);
    if (node instanceof SkinnedMesh) {
      skins.add(node.skeleton);
      node.frustumCulled = false;
    }
    node.receiveShadow = true;
    node.castShadow = scene === root;
    const wheel = axle.get(node);
    node.material = Array.isArray(node.material) ? node.material.map(m => finish(m,wheel)) : finish(node.material,wheel);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (mat.transparent) node.castShadow = false;
      if (materials.has(mat)) continue;
      materials.add(mat);
      if (mat instanceof MeshStandardMaterial) {
        if (mat.transparent) mat.depthWrite = false;
        if (key === "rescue" && isLamp(mat.name)) {
          lamps.set(mat.name, mat);
          installOptics(mat, rotor);
        }
        if (!mat.name.startsWith("far-") && mat.userData.surface !== "glass" &&
          (!mat.normalMap || !mat.roughnessMap || !mat.map)) missing = true;
      }
      for (const v of Object.values(mat)) if (v instanceof Texture) maps.add(v);
    }
  });
  function release() {
    for (const { holder } of surfaces) holder.removeFromParent();
    for (const mesh of geometry) mesh.dispose();
    for (const skeleton of skins) skeleton.dispose();
    for (const mat of materials) mat.dispose();
    const bitmaps = new Set<ImageBitmap>();
    for (const texture of maps) {
      if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) bitmaps.add(texture.image);
      texture.dispose();
    }
    for (const bitmap of bitmaps) bitmap.close();
  }
  try {
    signal.throwIfAborted();
    if (missing) throw invalid("A hero surface failed to load");
    if (key === "rescue") {
      const body = root.getObjectByName("body")!;
      for (const [name, xyz] of Object.entries(bladeSpindles)) {
        if (root.getObjectByName(name)) continue;
        const spindle = new Group();
        spindle.name = name;
        spindle.position.fromArray(xyz);
        body.add(spindle);
      }
    }
    for (const pivot of [key, ...Object.keys(rigs[key].parents)]) {
      const live = root.getObjectByName(pivot);
      if (!live) throw invalid("A hero pivot is missing");
      nodes.set(pivot, live);
      for (const [level, scene] of model.scenes.entries()) {
        const holder = scene.getObjectByName((level ? "far_" : "") + pivot + "_surface");
        if (holder) surfaces.push({ holder, pivot, level });
      }
    }
    return { info, clips: model.animations, root, nodes, surfaces, lamps, skins, eyelids, grips, loads, sweeps, rotor, release };
  } catch (error) {
    release();
    throw error;
  }
}

type Driver<Pose> = (pose: Pose, write: JointWriter, lamps: Map<string, MeshStandardMaterial>) => void;

type Deformation = { time?: number; wheelLoad?: readonly number[]; wipers?: number; grip?: readonly number[]; tension?: number; action?: string };
export async function loadHero<K extends HeroKey, P extends Deformation>(ctx: Context, key: K, drive: Driver<P>): Promise<ArtHero<K, P>> {
  const life = new AbortController();
  const signal = AbortSignal.any([life.signal, ctx.signal]);
  let current = await decode(ctx.asset(key), key, AbortSignal.any([signal, AbortSignal.timeout(45_000)]));
  const { root, nodes } = current;
  const rest = new Map<string, Vector3>();
  for (const [name, node] of nodes) rest.set(name, node.position.clone());
  root.name = rigs[key].elementId;
  let level: 0 | 1 = 0;
  let pending: AbortController | undefined;
  let disposed = false;
  let blink = 0;
  const curl = [0,0];
  const load = [1,1,1,1];
  function mount(take: Take) {
    // The two rest poses are identical. Both sets of inverse bind matrices
    // can use the live bones, including after a replacement mid-swing.
    for (const skeleton of take.skins) {
      skeleton.bones = skeleton.bones.map(bone => nodes.get(bone.name.replace(/^far_/, "")) as Bone);
    }
    for (const weights of take.eyelids) weights[0] = blink;
    for (let i=0; i<2; i++) for (const weights of take.grips[i]) weights[0] = curl[i];
    for (let i=0; i<4; i++) take.loads[i].value = load[i];
    take.sweeps.copy(current.sweeps);
    take.rotor.value = current.rotor.value;
    for (const { holder, pivot, level: tier } of take.surfaces) {
      holder.visible = tier === level;
      const dest = pivot === rigs[key].skin.pivot ? root : nodes.get(pivot)!;
      if (holder.parent !== dest) dest.add(holder);
    }
  }
  mount(current);
  const write: JointWriter = (name, x, y, z, dx = 0, dy = 0, dz = 0) => {
    const node = nodes.get(name)!, at = rest.get(name)!;
    node.position.set(at.x + dx, at.y + dy, at.z + dz);
    node.rotation.set(x, y, z);
  };
  function dispose() {
    if (disposed) return;
    disposed = true;
    ctx.signal.removeEventListener("abort", dispose);
    life.abort();
    root.removeFromParent();
    current.release();
  }
  ctx.signal.addEventListener("abort", dispose, { once: true });
  if (ctx.signal.aborted) {
    dispose();
    ctx.signal.throwIfAborted();
  }
  return {
    root,
    get revision() { return current.info.revision; },
    get level() { return level; },
    get info() { return current.info; },
    get clips() { return current.clips; },
    collision: rigs[key].collision,
    socket(name, target) { return nodes.get(name)!.getWorldPosition(target); },
    pose(pose) {
      if (disposed) return;
      drive(pose, write, current.lamps);
      if (key === "rescue") {
        const time = pose.time ?? 0;
        current.rotor.value = (8*time) % (2*Math.PI);
        current.sweeps.set(bladeStroke(time, false, pose.wipers), bladeStroke(time, true, pose.wipers));
        for (let i=0; i<4; i++) {
          load[i] = Math.max(0,Math.min(2.4,pose.wheelLoad?.[i] ?? 1));
          current.loads[i].value = load[i];
        }
      } else {
        const held = pose.action === "swing" || pose.action === "lever" ? 1 : (pose.tension ?? 0);
        for (let i=0; i<2; i++) {
          curl[i] = Math.max(0,Math.min(1,pose.grip?.[i] ?? held));
          for (const weights of current.grips[i]) weights[0] = curl[i];
        }
      }
      if (current.eyelids.length) {
        // Fast closure, then a short hold before a slower return.
        const clock = (pose.time ?? 0) % 9.8;
        const t = clock - (clock < 3 ? 1.52 : clock < 7 ? 5.6 : 8.35);
        const closed = Math.min(1, Math.max(0, Math.min(t / .068, (.2 - t) / .105)));
        blink = closed * closed * (3 - 2 * closed);
        for (const weights of current.eyelids) weights[0] = blink;
      }
    },
    lod(distance) {
      const threshold = rigs[key].distance;
      const next = level === 0 ? Number(distance > threshold + 1) : Number(distance >= threshold - 1);
      if (next === level) return;
      level = next ? 1 : 0;
      for (const part of current.surfaces) part.holder.visible = part.level === level;
    },
    async replace(url, expectedRevision) {
      if (disposed || current.info.revision !== expectedRevision) return false;
      pending?.abort();
      const request = pending = new AbortController();
      const attempt = AbortSignal.any([request.signal, signal, AbortSignal.timeout(45_000)]);
      let next: Take;
      try { next = await decode(url, key, attempt); }
      catch (error) {
        // A declined replacement is recoverable. Leave the live model in place.
        if (!attempt.aborted) globalThis.dispatchEvent(new CustomEvent("world:replacement-declined", { detail: { key, error } }));
        return false;
      } finally {
        if (pending === request) pending = undefined;
      }
      if (attempt.aborted || current.info.revision !== expectedRevision ||
          [...rest].some(([name, point]) => !point.equals(next.nodes.get(name)!.position))) {
        next.release();
        return false;
      }
      // All joints, including those held by a foot solver or a rope constraint,
      // retain object identity and their exact live transforms.
      for (const [name, from] of current.lamps) {
        const to = next.lamps.get(name);
        if (to) to.emissiveIntensity = from.emissiveIntensity;
      }
      mount(next);
      const previous = current;
      current = next;
      previous.release();
      return true;
    },
    dispose,
  };
}
