// @genflick-pure
"use client";

import { Vector3, type Box3, type Mesh } from "three";
import type { MotionFrame } from "./frame";

export interface Ground {
  point: Vector3;
  /** Unit normal pointing up. */
  normal: Vector3;
  surface: string;
  frame?: MotionFrame;
}

/** Highest support no higher than ceiling. A hole or a bridge above the query returns null. */
export type GroundProbe = (x: number, z: number, ceiling?: number) => Ground | null;
type Height = (x: number, z: number) => number | null;
type Surface = string | ((x: number, z: number) => string);

export function heightField(height: Height, surface: Surface, sampleRadius = 0.05): GroundProbe {
  const d = Math.max(0.001, sampleRadius);
  function slope(minus: number | null, here: number, plus: number | null) {
    if (minus === null || !Number.isFinite(minus)) return plus !== null && Number.isFinite(plus) ? (plus - here) / d : 0;
    if (plus === null || !Number.isFinite(plus)) return (here - minus) / d;
    // Sampling across the riser of a stair must not tilt its flat tread.
    if (minus === here || plus === here) return 0;
    return (plus - minus) / (2 * d);
  }
  return (x, z, ceiling = Infinity) => {
    const y = height(x, z);
    if (y === null || !Number.isFinite(y) || y > ceiling) return null;
    const dx = slope(height(x - d, z), y, height(x + d, z));
    const dz = slope(height(x, z - d), y, height(x, z + d));
    return {
      point: new Vector3(x, y, z),
      normal: new Vector3(-dx, 1, -dz).normalize(),
      surface: typeof surface === "string" ? surface : surface(x, z),
    };
  };
}

/** Finite walkable top of a moving, possibly banked rectangle in frame space. */
export function deck(frame: MotionFrame, bounds: Box3, surface: string): GroundProbe {
  const local = new Vector3();
  return (x, z, ceiling = Infinity) => {
    const normal = new Vector3(0, 1, 0).applyQuaternion(frame.rotation);
    if (normal.y < 1e-5) return null;
    const p = frame.position;
    const y = p.y + (bounds.max.y - normal.x * (x - p.x) - normal.z * (z - p.z)) / normal.y;
    if (y > ceiling) return null;
    const point = new Vector3(x, y, z);
    frame.toLocal(point, local);
    if (local.x < bounds.min.x || local.x > bounds.max.x || local.z < bounds.min.z || local.z > bounds.max.z) return null;
    return { point, normal, surface, frame };
  };
}

/** Ties favour the first probe, so a flush lift can take priority over the floor. */
export function highestGround(...layers: readonly GroundProbe[]): GroundProbe {
  return (x, z, ceiling = Infinity) => {
    let best: Ground | null = null;
    for (const probe of layers) {
      const next = probe(x, z, ceiling);
      if (next && next.point.y <= ceiling && (!best || next.point.y > best.point.y)) best = next;
    }
    return best;
  };
}

interface Facet {
  a: Vector3;
  b: Vector3;
  c: Vector3;
  normal: Vector3;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface Branch {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  start: number;
  end: number;
  children?: [Branch, Branch];
}

/**
 * Index the projected triangles of a static collision mesh once, after world
 * placement. Query exact face planes with either winding. This supports
 * overhangs, gaps and stairs in indexed or non-indexed Three/glTF geometry.
 * Keep a cell's probe alive even if its visible LOD is swapped or evicted.
 */
export function meshGround(mesh: Mesh, surface: string): GroundProbe {
  mesh.updateWorldMatrix(true, false);
  const { index, attributes, drawRange } = mesh.geometry;
  const positions = attributes.position;
  if (!positions) return () => null;
  const faces: Facet[] = [];
  const vertex = (i: number) =>
    new Vector3().fromBufferAttribute(positions, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  const end = Math.min(drawRange.start + drawRange.count, index?.count ?? positions.count);
  const v = new Vector3();
  for (let i = drawRange.start; i + 2 < end; i += 3) {
    const a = vertex(i);
    const b = vertex(i + 1);
    const c = vertex(i + 2);
    const normal = new Vector3().subVectors(b, a).cross(v.subVectors(c, a)).normalize();
    if (Math.abs(normal.y) < 1e-6) continue;
    if (normal.y < 0) normal.negate();
    faces.push({
      a, b, c, normal,
      minX: Math.min(a.x, b.x, c.x), maxX: Math.max(a.x, b.x, c.x),
      minZ: Math.min(a.z, b.z, c.z), maxZ: Math.max(a.z, b.z, c.z),
    });
  }
  function partition(start: number, end: number): Branch {
    const node: Branch = { start, end, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (let i = start; i < end; i++) {
      const face = faces[i];
      node.minX = Math.min(node.minX, face.minX);
      node.maxX = Math.max(node.maxX, face.maxX);
      node.minZ = Math.min(node.minZ, face.minZ);
      node.maxZ = Math.max(node.maxZ, face.maxZ);
    }
    if (end - start > 12) {
      const alongX = node.maxX - node.minX > node.maxZ - node.minZ;
      const sorted = faces.slice(start, end).sort((a, b) => alongX
        ? a.minX + a.maxX - b.minX - b.maxX
        : a.minZ + a.maxZ - b.minZ - b.maxZ);
      for (let i = 0; i < sorted.length; i++) faces[start + i] = sorted[i];
      const mid = Math.floor((start + end) / 2);
      node.children = [partition(start, mid), partition(mid, end)];
    }
    return node;
  }
  const tree = partition(0, faces.length);
  const edge = (a: Vector3, b: Vector3, x: number, z: number) => (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
  const pending: Branch[] = [];
  return (x, z, ceiling = Infinity) => {
    let best = -Infinity;
    let hit: Facet | undefined;
    pending.push(tree);
    while (pending.length > 0) {
      const node = pending.pop()!;
      if (x < node.minX || x > node.maxX || z < node.minZ || z > node.maxZ) continue;
      if (node.children) {
        pending.push(node.children[0], node.children[1]);
        continue;
      }
      for (let i = node.start; i < node.end; i++) {
        const face = faces[i];
        const { a, b, c, normal } = face;
        const ab = edge(a, b, x, z);
        const bc = edge(b, c, x, z);
        const ca = edge(c, a, x, z);
        if (Math.min(ab, bc, ca) < -1e-9 && Math.max(ab, bc, ca) > 1e-9) continue;
        const y = a.y - (normal.x * (x - a.x) + normal.z * (z - a.z)) / normal.y;
        if (y <= ceiling && y > best) {
          best = y;
          hit = face;
        }
      }
    }
    return hit ? { point: new Vector3(x, best, z), normal: hit.normal.clone(), surface } : null;
  };
}
