"use client";

import type { CellBounds, CellCollider, CellLOD, CellStreamOptions } from "../streaming";

export function bounds(ix: number, iz: number, size: number): CellBounds {
  return { ix, iz, x: ix * size, z: iz * size, size };
}

/** The source owns the collision world. It can include moving objects and must
 * return each box in every cell it intersects, with the same ID across cells. */
export function collisionQuery(size: number, read: CellStreamOptions["colliders"]) {
  return (minX: number, minZ: number, maxX: number, maxZ: number): CellCollider[] => {
    if (!read) return [];
    const x0 = Math.min(minX, maxX), x1 = Math.max(minX, maxX);
    const z0 = Math.min(minZ, maxZ), z1 = Math.max(minZ, maxZ);
    const left = Math.floor(x0 / size), right = Math.floor(x1 / size);
    const back = Math.floor(z0 / size), front = Math.floor(z1 / size);
    if (![left, right, back, front].every(Number.isSafeInteger) || (right - left + 1) * (front - back + 1) > 256) {
      throw new RangeError("Cell collision queries must be finite local sweeps of at most 256 cells");
    }
    const hits = new Map<string, CellCollider>();
    for (let iz = back; iz <= front; iz++) {
      for (let ix = left; ix <= right; ix++) {
        for (const box of read(bounds(ix, iz, size))) {
          if (box.maxX >= x0 && box.minX <= x1 && box.maxZ >= z0 && box.minZ <= z1) {
            hits.set(box.id, box);
          }
        }
      }
    }
    // Keep equal-time contacts deterministic as the query crosses an edge.
    return [...hits.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  };
}

export type Target = {
  key: string;
  cell: CellBounds;
  lod: CellLOD;
  priority: number;
  near: boolean;
};

type Range = { near: number; mid: number; far: number; cells: number };

export function targets(
  options: CellStreamOptions, range: Range, previous: ReadonlyMap<string, Target>,
  x: number, z: number, dx: number, dz: number,
): Target[] {
  const size = options.cellSize;
  const ix = Math.floor(x / size);
  const iz = Math.floor(z / size);
  const travel2 = dx * dx + dz * dz;
  const margin = size * 0.2;
  const ahead = travel2 > 0 ? Math.min(1.25 * size, range.far) : 0;
  const reach = Math.min(11, Math.ceil(Math.max(range.far + margin, Math.sqrt(travel2) + ahead) / size));
  const list: Target[] = [];
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const cell = bounds(ix + i, iz + j, size);
      const key = cell.ix + ":" + cell.iz;
      const old = previous.get(key);
      const sx = cell.x + size * 0.5 - x;
      const sz = cell.z + size * 0.5 - z;
      // Exact distance to the near edge. For prefetch, measure from the
      // nearest point of the projected drive, including the path to a bend.
      const distance = Math.hypot(Math.max(0, Math.abs(sx) - size * 0.5), Math.max(0, Math.abs(sz) - size * 0.5));
      const along = travel2 > 0 ? Math.max(0, Math.min(1, (sx * dx + sz * dz) / travel2)) : 0;
      const path = Math.hypot(sx - dx * along, sz - dz * along);
      const inRoute = along > 0 && path <= ahead + (old ? margin : 0);
      if (distance > range.far + (old ? margin : 0) && !inRoute) continue;
      if (options.include && !options.include(cell)) continue;
      // Enter at the configured radius and leave further out. Independently
      // retain the previous LOD at both boundaries while the camera jitters.
      const near = distance <= range.near + (old?.lod === 0 ? margin : 0);
      const mid = distance <= range.mid + (old && old.lod < 2 ? margin : 0);
      const lod = near ? 0 : mid || (inRoute && distance <= range.mid + size) ? 1 : 2;
      // Always admit the player's own cell first, including at a grid vertex.
      const score = distance * 0.55 + Math.min(path, distance) * 0.45 + Math.hypot(sx, sz) * 0.04;
      // Slight retention bias at the capacity cutoff avoids edge churn.
      const priority = i === 0 && j === 0 ? -1 : old ? score * 0.95 : score;
      list.push({ key, cell, priority, lod, near });
    }
  }
  list.sort((a, b) => a.priority - b.priority);
  return list.slice(0, range.cells);
}
