"use client";

import { Box3, Frustum, Matrix4, type Camera, type Object3D, type Scene } from "three";
import type { WorldQuality } from "./quality";
import { inventory, ResidentBytes, type Inventory } from "./streaming/resources";
import { collisionQuery, targets, type Target } from "./streaming/spatial";

export type CellQuality = WorldQuality;
export type CellLOD = 0 | 1 | 2;
type XZ = { x: number; z: number };

/** Signed integer indices, minimum world corner and side length in metres. */
export type CellBounds = XZ & { ix: number; iz: number; size: number };
export type CellLoad = CellBounds & { lod: CellLOD; quality: CellQuality; signal: AbortSignal };
export type CellCollider = {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
};

export interface CellVisual {
  /** A detached, unique root in world coordinates. The stream controls visibility. */
  object: Object3D;
  /** Release resources owned by this result only, including on late cancellation. */
  dispose(): void;
  /** Optional world extent including any animation. Defaults to the static bounds. */
  bounds?: Box3;
  /** Override the geometry and material-map estimate with a per-cell charge. */
  bytes?: number;
}

export interface CellStreamOptions {
  scene: Scene;
  cellSize: number;
  /** Use signal for fetch/decode. A rejected load must release its own partial work. */
  load(cell: CellLoad): CellVisual | Promise<CellVisual>;
  signal?: AbortSignal;
  /** Static visual domain only. Keep collision and terrain available through pending loads. */
  include?(cell: CellBounds): boolean;
  height?(x: number, z: number): number;
  colliders?(cell: CellBounds): readonly CellCollider[];
  quality?: CellQuality;
  /** High-tier radii in metres. Defaults are 1, 2 and 3.5 cell widths. */
  near?: number;
  mid?: number;
  far?: number;
  /** Velocity prediction in seconds, bounded to four cell widths. */
  lookAhead?: number;
  maxCells?: number;
  maxBytes?: number;
  maxConcurrent?: number;
  onError?(error: unknown, cell: CellBounds): void;
}

export interface CellStats {
  quality: CellQuality;
  resident: number;
  visible: number;
  queued: number;
  loading: number;
  settling: number;
  blocked: number;
  exhausted: number;
  bytes: number;
  maxBytes: number;
  maxCells: number;
  lod0: number;
  lod1: number;
  lod2: number;
  cancelled: number;
  failures: number;
  evicted: number;
  replacements: number;
}

export interface CellStream {
  /** Call from frame after moving the camera. Metres and metres per second. */
  update(position: XZ, velocity: XZ, camera?: Camera): void;
  setQuality(quality: CellQuality): void;
  /** Synchronous world-space terrain independent of visual resolution. */
  heightAt(x: number, z: number): number;
  /** Local closed rectangle, up to 256 cells, unique contacts in stable ID order. */
  query(minX: number, minZ: number, maxX: number, maxZ: number): CellCollider[];
  stats(): CellStats;
  dispose(): void;
}

const scenes = new WeakMap<Scene, { quality?: CellQuality; streams: Set<CellStream> }>();

function register(scene: Scene) {
  const state = scenes.get(scene) ?? { quality: undefined, streams: new Set<CellStream>() };
  scenes.set(scene, state);
  return state;
}

export function setStreamQuality(scene: Scene, quality: CellQuality) {
  const state = register(scene);
  state.quality = quality;
  for (const stream of state.streams) stream.setQuality(quality);
}

export function streamStats(scene: Scene): CellStats[] {
  return Array.from(scenes.get(scene)?.streams ?? [], stream => stream.stats());
}

export function disposeStreams(scene: Scene) {
  const state = scenes.get(scene);
  scenes.delete(scene);
  state?.streams.forEach(stream => stream.dispose());
}

const tiers = {
  high:     { scale: 1,    cells: 96, mib: 96, concurrent: 4 },
  balanced: { scale: 0.78, cells: 56, mib: 48, concurrent: 3 },
  low:      { scale: 0.55, cells: 28, mib: 24, concurrent: 2 },
};

function limits(options: CellStreamOptions, quality: CellQuality) {
  const { scale, cells, mib, concurrent } = tiers[quality];
  const size = options.cellSize;
  const far = Math.min(options.far ?? 3.5 * size, 10 * size) * scale;
  const mid = Math.min((options.mid ?? 2 * size) * scale, far);
  const near = Math.min((options.near ?? size) * scale, mid);
  const cap = (limit: number, requested = limit) => {
    if (!Number.isSafeInteger(requested) || requested < 1) throw new RangeError("Invalid cell resource limit");
    return Math.min(limit, requested);
  };
  return {
    near, mid, far, cells: cap(cells, options.maxCells), bytes: cap(mib * 1024 ** 2, options.maxBytes),
    concurrent: cap(concurrent, options.maxConcurrent),
  };
}

type Demand = Target & {
  rank: number;
  failures: number;
  retryAt: number;
  blocked?: { rank: number; bytes: number };
};
type Job = { target: Demand; controller: AbortController; started: number };
type Resident = {
  key: string;
  cell: CellBounds;
  lod: CellLOD;
  quality: CellQuality;
  visual: CellVisual;
  items: Inventory;
  bounds: Box3;
  shadow: boolean;
};

export function createCellStream(options: CellStreamOptions): CellStream {
  const { scene, signal, cellSize: size } = options;
  if (!Number.isFinite(size * 12) || size <= 0) throw new RangeError("Cell size must be positive and finite");
  for (const radius of [options.near, options.mid, options.far, options.lookAhead]) {
    if (radius !== undefined && (!Number.isFinite(radius) || radius < 0)) throw new RangeError("Invalid cell range");
  }
  const state = register(scene);
  let quality = state.quality ?? options.quality ?? "high";
  let budget = limits(options, quality);
  const resources = new ResidentBytes();
  const residents = new Map<string, Resident>();
  const jobs = new Map<string, Job>();
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const totals = { failures: 0, cancelled: 0, evicted: 0, replacements: 0 };
  let wanted = new Map<string, Demand>();
  let active = true, culling = false;
  let outstanding = 0;
  let lastX = Infinity, lastZ = Infinity, lastDX = 0, lastDZ = 0;

  function release(visual: CellVisual, cell: CellBounds) {
    visual.object.removeFromParent();
    try {
      visual.dispose();
    } catch (error) {
      totals.failures++;
      options.onError?.(error, cell);
    }
  }

  function detach(tile: Resident, replaced = false) {
    residents.delete(tile.key);
    if (replaced) totals.replacements++;
    else totals.evicted++;
    release(tile.visual, tile.cell);
  }

  function remove(tile: Resident) {
    resources.remove(tile.items);
    detach(tile);
  }

  function cancel(job: Job) {
    jobs.delete(job.target.key);
    totals.cancelled++;
    job.controller.abort();
  }

  function refresh(x: number, z: number, dx: number, dz: number) {
    const next = new Map<string, Demand>();
    for (const target of targets(options, budget, wanted, x, z, dx, dz)) {
      const old = wanted.get(target.key);
      const demand = old?.lod === target.lod ? old : { failures: 0, retryAt: 0 };
      next.set(target.key, Object.assign(demand, target, { rank: next.size }));
    }
    wanted = next;
    for (const job of jobs.values()) {
      if (next.get(job.target.key) !== job.target) cancel(job);
    }
    // A rapid turn can put the driver into a new cell while all slots are
    // still busy with valid prefetches. Yield one slot to missing ground.
    const first = next.values().next().value;
    if (first?.priority === -1 && jobs.size >= budget.concurrent &&
        !residents.has(first.key) && needsLoad(first) && !first.blocked && first.retryAt <= performance.now()) {
      const last = [...jobs.values()].sort((a, b) => b.target.rank - a.target.rank)[0];
      cancel(last);
    }
    lastX = x;
    lastZ = z;
    lastDX = dx;
    lastDZ = dz;
  }

  function visibility(tile: Resident) {
    const target = wanted.get(tile.key);
    // A near, off-camera tree can still shadow the road.
    tile.visual.object.visible = !!target && (!culling || (tile.shadow && target.near) ||
      tile.bounds.isEmpty() || frustum.intersectsBox(tile.bounds));
  }

  function rank(tile: Resident) {
    return wanted.get(tile.key)?.rank ?? Infinity;
  }

  function block(target: Demand) {
    target.blocked = { rank: target.rank, bytes: resources.bytes };
  }

  // Price the swap with shared assets still referenced. Evict only less
  // important cells and only if the new result can actually fit.
  function admit(target: Demand, tile: Resident) {
    const old = residents.get(tile.key);
    const victims: Resident[] = [];
    resources.add(tile.items);
    if (old) resources.remove(old.items);
    let count = residents.size + (old ? 0 : 1);
    if (resources.bytes > budget.bytes || count > budget.cells) {
      const candidates = [...residents.values()].filter(other => rank(other) > target.rank);
      candidates.sort((a, b) => rank(b) - rank(a));
      for (const other of candidates) {
        if (resources.bytes <= budget.bytes && count <= budget.cells) break;
        resources.remove(other.items);
        victims.push(other);
        count--;
      }
    }
    if (resources.bytes > budget.bytes || count > budget.cells) {
      for (const other of victims) resources.add(other.items);
      if (old) resources.add(old.items);
      resources.remove(tile.items);
      block(target);
      release(tile.visual, target.cell);
      return;
    }
    for (const other of victims) detach(other);
    if (old) detach(old, true);
    if (!active || wanted.get(target.key) !== target) {
      resources.remove(tile.items);
      release(tile.visual, target.cell);
      return;
    }
    residents.set(tile.key, tile);
    for (const other of victims) {
      const demand = wanted.get(other.key);
      if (demand) block(demand);
    }
    visibility(tile);
    scene.add(tile.visual.object);
  }

  function fail(job: Job, error: unknown) {
    const { target } = job;
    if (jobs.get(target.key) !== job) return;
    jobs.delete(target.key);
    totals.failures++;
    target.failures++;
    target.retryAt = performance.now() + 350 * 4 ** (target.failures - 1);
    options.onError?.(error, target.cell);
  }

  function finish(job: Job, visual: CellVisual) {
    const { target } = job;
    const { cell, key, lod } = target;
    if (jobs.get(key) !== job) {
      release(visual, cell);
      return;
    }
    let tile: Resident;
    try {
      const items = inventory(visual);
      const bounds = visual.bounds ?? new Box3().setFromObject(visual.object);
      let shadow = false;
      visual.object.traverse(node => { if (node.castShadow) shadow = true; });
      tile = { key, cell, lod, quality, visual, items, bounds, shadow };
    } catch (error) {
      release(visual, cell);
      fail(job, error);
      return;
    }
    jobs.delete(key);
    admit(target, tile);
  }

  function start(target: Demand) {
    const controller = new AbortController();
    const job = { target, controller, started: performance.now() };
    jobs.set(target.key, job);
    try {
      const result = options.load({ ...target.cell, lod: target.lod, quality, signal: controller.signal });
      if ("then" in result) {
        outstanding++;
        void result.then(
          visual => { outstanding--; finish(job, visual); },
          error => { outstanding--; fail(job, error); },
        );
      } else finish(job, result);
    } catch (error) {
      fail(job, error);
    }
  }

  function needsLoad(target: Demand) {
    const tile = residents.get(target.key);
    return !jobs.has(target.key) && target.failures < 3 &&
      (!tile || tile.lod !== target.lod || tile.quality !== quality);
  }

  function update(position: XZ, velocity: XZ, camera?: Camera) {
    const { x, z } = position;
    if (!active || !Number.isSafeInteger(Math.floor(x / size)) || !Number.isSafeInteger(Math.floor(z / size))) return;
    const now = performance.now();
    const speed = Math.hypot(velocity.x, velocity.z);
    const seconds = Math.min(Math.max(0, options.lookAhead ?? 1.8), 4 * size / speed);
    const dx = Number.isFinite(speed) ? velocity.x * seconds : 0;
    const dz = Number.isFinite(speed) ? velocity.z * seconds : 0;
    // Reprioritise immediately on a crossing or turn, without rebuilding and
    // sorting the neighbourhood for every tiny sub-frame movement.
    if (Math.floor(x / size) !== Math.floor(lastX / size) || Math.floor(z / size) !== Math.floor(lastZ / size) ||
        Math.hypot(x - lastX, z - lastZ) >= size / 20 || Math.hypot(dx - lastDX, dz - lastDZ) >= size / 8) {
      refresh(x, z, dx, dz);
    }
    culling = !!camera;
    if (camera) {
      camera.updateWorldMatrix(true, false);
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
    }
    let retire = 2 * budget.concurrent;
    for (const tile of residents.values()) {
      if (!wanted.has(tile.key) && retire > 0) {
        remove(tile);
        retire--;
      } else visibility(tile);
    }
    for (const job of jobs.values()) {
      if (now - job.started >= 15_000) {
        fail(job, new DOMException("Cell load timed out", "TimeoutError"));
        job.controller.abort();
      }
    }
    let starts = 0;
    for (const target of wanted.values()) {
      // Bound synchronous construction per frame, and cap unresolved jobs
      // even if a decoder ignores cancellation and returns a stale result.
      if (!active || jobs.size >= budget.concurrent || outstanding >= 2 * budget.concurrent ||
          starts >= budget.concurrent || (starts && performance.now() - now >= 2)) break;
      if (!needsLoad(target) || target.retryAt > now) continue;
      if (target.blocked && target.rank >= target.blocked.rank && resources.bytes >= target.blocked.bytes) continue;
      target.blocked = undefined;
      start(target);
      starts++;
    }
  }

  function setQuality(tier: CellQuality) {
    if (!active || quality === tier) return;
    quality = tier;
    budget = limits(options, tier);
    for (const job of jobs.values()) cancel(job);
    for (const tile of [...residents.values()].sort((a, b) => rank(b) - rank(a))) {
      if (residents.size <= budget.cells && resources.bytes <= budget.bytes) break;
      remove(tile);
    }
    wanted.clear();
    lastX = Infinity;
  }

  function stats(): CellStats {
    const levels = [0, 0, 0];
    let visible = 0, queued = 0, blocked = 0, exhausted = 0;
    for (const tile of residents.values()) {
      levels[tile.lod]++;
      if (tile.visual.object.visible) visible++;
    }
    for (const target of wanted.values()) {
      if (target.failures >= 3) exhausted++;
      if (!needsLoad(target)) continue;
      if (target.blocked) blocked++;
      else queued++;
    }
    return {
      ...totals, quality, resident: residents.size, visible, queued, loading: jobs.size,
      settling: Math.max(0, outstanding - jobs.size), blocked, exhausted,
      lod0: levels[0], lod1: levels[1], lod2: levels[2],
      bytes: resources.bytes, maxBytes: budget.bytes, maxCells: budget.cells,
    };
  }

  function dispose() {
    if (!active) return;
    active = false;
    state.streams.delete(stream);
    signal?.removeEventListener("abort", dispose);
    for (const job of jobs.values()) cancel(job);
    for (const tile of residents.values()) remove(tile);
    wanted.clear();
  }

  const stream: CellStream = {
    update, setQuality, stats, dispose,
    heightAt: (x, z) => options.height?.(x, z) ?? 0,
    query: collisionQuery(size, options.colliders),
  };
  state.streams.add(stream);
  if (signal?.aborted) dispose();
  else signal?.addEventListener("abort", dispose, { once: true });
  return stream;
}
