import * as THREE from "three";
import { nearestRoad } from "../district";
import { hash, nearCut, rim, sampleGround, tailDistance } from "./relief";

type Tile = {
  x: number; z: number; size: number; cells: number[];
  start: number; count: number; low: number; high: number;
};
type Foot = { x: number; y: number; z: number };
type Choice = { foot: Foot; near: number; far: number };
type Range = { shape: THREE.BufferGeometry; tile: Tile; far: { start: number; count: number }; choices: Choice[] };

// Plant trunks and erratics on the actual triangles. Interpolating the
// analytical height on a steep ridge is visibly wrong at the far LOD.
function contactSurvey(feet: Foot[], positions: number[], faces: number[]) {
  const buckets = new Map<number,Foot[]>();
  for (const foot of feet) {
    const id = Math.floor(foot.x / 12) * 65536 + Math.floor(foot.z / 12);
    const cell = buckets.get(id);
    if (cell) cell.push(foot);
    else buckets.set(id,[foot]);
  }
  return (start: number, count: number, choices?: Choice[]) => {
    for (let i = start; i < start + count; i += 3) {
      const a = 3*faces[i], b = 3*faces[i+1], c = 3*faces[i+2];
      const ax = positions[a], az = positions[a+2], bx = positions[b], bz = positions[b+2], cx = positions[c], cz = positions[c+2];
      const xMax = Math.max(ax,bx,cx), xMin = Math.min(ax,bx,cx);
      const zMax = Math.max(az,bz,cz), zMin = Math.min(az,bz,cz);
      if (xMin > 690 || xMax < -780 || zMax < -1690 || zMin > 790) continue;
      for (let x = Math.floor(xMin/12); x <= Math.floor(xMax/12); x++) {
        for (let z = Math.floor(zMin/12); z <= Math.floor(zMax/12); z++) {
          const cell = buckets.get(x*65536+z);
          if (!cell) continue;
          for (const foot of cell) {
            if (foot.x < xMin || foot.x > xMax || foot.z < zMin || foot.z > zMax) continue;
            const det = (bz-cz)*(ax-cx) + (cx-bx)*(az-cz);
            const u = ((bz-cz)*(foot.x-cx) + (cx-bx)*(foot.z-cz))/det;
            const v = ((cz-az)*(foot.x-cx) + (ax-cx)*(foot.z-cz))/det;
            if (u < 0 || v < 0 || u+v > 1) continue;
            const height = positions[a+1]*u + positions[b+1]*v + positions[c+1]*(1-u-v);
            if (choices) choices.push({foot, near:foot.y, far:height});
            else foot.y = height;
          }
        }
      }
    }
  };
}

// Keep the per-frame closure independent of the temporary survey buffers.
function selectRange(ranges: Range[]) {
  return (x: number, z: number, detail: number) => {
    let moved = false;
    for (const { shape, tile, far, choices } of ranges) {
      const dx = Math.max(tile.x - x, x - tile.x - tile.size, 0);
      const dz = Math.max(tile.z - z, z - tile.z - tile.size, 0);
      const threshold = 179 * detail + (shape.drawRange.start === tile.start ? 22 : 0);
      const range = dx * dx + dz * dz > threshold ** 2 ? far : tile;
      if (shape.drawRange.start === range.start) continue;
      for (const choice of choices) choice.foot.y = range === far ? choice.far : choice.near;
      moved = true;
      shape.setDrawRange(range.start, range.count);
    }
    return moved;
  };
}

// Fixed, view-independent survey. Sampling gets denser near traffic, from
// 48 m beyond the far cirque to .75 m at the fir shelf. No recentering or
// displacement in a vertex shader, so the collision surface stays in place.
export function surveyMountains(scene: THREE.Scene, material: THREE.Material, feet: Foot[]) {
  const positions: number[] = [], faces: number[] = [];
  const lookup = new Map<number, number>();
  const key = (x: number, z: number) => (x * 4 + 12000) * 32768 + z * 4;
  function vertex(x: number, z: number) {
    const address = key(x, z);
    const found = lookup.get(address);
    if (found !== undefined) return found;
    const id = positions.length / 3;
    lookup.set(address, id);
    // Break up long, straight grid lines along exposed arêtes. Small offsets
    // relative to the minimum local edge length keep triangles well formed.
    const edge = rim(x, z);
    const onShelf = x > 12 && x < 28 && z > -31 && z < -11;
    const spread = edge > 890 ? 8 : edge > 145 ? 4 : edge > 95 ? 1.8 : onShelf ? .155 : .44;
    const u = x + (hash(x * 4, z * 4, 52) - .5) * spread;
    const v = z + (hash(x * 4, z * 4, 19) - .5) * spread;
    positions.push(u, sampleGround(u, v), v);
    return id;
  }

  const tiles: Tile[] = [];
  function measure(x: number, z: number, size: number, cells: number[]) {
    const half = size / 2;
    const u = x + half, v = z + half;
    const edge = rim(u, v);
    const divide = size === 48 ? edge < 1460 : size === 24 ? edge < 806 : size === 12 ? edge < 115 :
      size === 1.5 ? u > 14 && u < 25 && v > -28 && v < -15 :
      size > 1.5 && edge < 80 && (Math.abs(tailDistance(u,v)) < (size === 6 ? 14 : 5)
        || u > 10 && u < 39 && v > -64 && v < -11
        || nearCut(u,v) && nearestRoad(u, v).distance < (size === 6 ? 42 : 12.5));
    if (divide) {
      measure(x, z, half, cells);
      measure(u, z, half, cells);
      measure(x, v, half, cells);
      measure(u, v, half, cells);
    } else {
      cells.push(x, z, size, vertex(x, z), vertex(x, z + size), vertex(x + size, z + size), vertex(x + size, z));
    }
  }

  for (let z0 = -3456; z0 < 2688; z0 += 768) {
    for (let x0 = -3072; x0 < 3072; x0 += 768) {
      const size = x0 >= -768 && x0 < 768 && z0 >= -1920 && z0 < 384 ? 384 : 768;
      for (let x = x0; x < x0 + 768; x += size) {
        for (let z = z0; z < z0 + 768; z += size) {
          const cells: number[] = [];
          for (let a = 0; a < size; a += 48) {
            for (let b = 0; b < size; b += 48) measure(x + a, z + b, 48, cells);
          }
          tiles.push({ x, z, size, cells, start: 0, count: 0, low: Infinity, high: -Infinity });
        }
      }
    }
  }

  // Join the fine edge to the coarse polygon before normal reconstruction.
  // One index per survey point also welds normals across culling boundaries.
  for (const tile of tiles) {
    tile.start = faces.length;
    const row = tile.cells;
    for (let i = 0; i < row.length; i += 7) {
      const x = row[i], z = row[i + 1], s = row[i + 2], h = s / 2;
      const a = row[i + 3], b = row[i + 4], c = row[i + 5], d = row[i + 6];
      const ab = lookup.get(key(x, z + h)), bc = lookup.get(key(x + h, z + s));
      const cd = lookup.get(key(x + s, z + h)), da = lookup.get(key(x + h, z));
      if (ab === undefined && bc === undefined && cd === undefined && da === undefined) {
        const ac = Math.abs(positions[3 * a + 1] - positions[3 * c + 1]);
        const bd = Math.abs(positions[3 * b + 1] - positions[3 * d + 1]);
        if (bd < ac) faces.push(a, b, d, b, c, d);
        else faces.push(a, b, c, a, c, d);
      } else {
        const center = vertex(x + h, z + h);
        function side(from: number, to: number, mid?: number) {
          if (mid === undefined) faces.push(from, to, center);
          else faces.push(from, mid, center, mid, to, center);
        }
        side(a, b, ab); side(b, c, bc); side(c, d, cd); side(d, a, da);
      }
    }
    tile.cells.length = 0;
    tile.count = faces.length - tile.start;
    for (let i = tile.start; i < faces.length; ++i) {
      const y = positions[faces[i] * 3 + 1];
      tile.low = Math.min(tile.low, y);
      tile.high = Math.max(tile.high, y);
    }
  }
  const survey = new THREE.BufferGeometry();
  survey.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  survey.setIndex(faces);
  survey.computeVertexNormals();
  const seat = contactSurvey(feet, positions, faces);
  seat(0, faces.length);
  // Distant road tiles reuse the same survey points and normal field. Keep
  // every border vertex, including intermediate points on the fine side, so
  // selecting one tile never opens a seam in a neighbouring tile.
  function distant(tile: Tile) {
    const start = faces.length;
    const used = new Set<number>();
    const cells: number[] = [];
    const endX = tile.x + tile.size, endZ = tile.z + tile.size;
    for (let u = tile.x; u < endX; u += 12) {
      for (let v = tile.z; v < endZ; v += 12) {
        const s = lookup.has(key(u + 3, v + 3)) ? 6 : 12;
        for (let x = u; x < u + 12; x += s) {
          for (let z = v; z < v + 12; z += s) {
            cells.push(x, z, s);
            used.add(key(x, z)); used.add(key(x, z + s));
            used.add(key(x + s, z)); used.add(key(x + s, z + s));
          }
        }
      }
    }
    const polygon: number[] = [];
    function side(x: number, z: number, dx: number, dz: number, border: boolean, s: number) {
      for (let t = 0; t < s; t += border ? 1.5 : s / 2) {
        const address = key(x + t * dx, z + t * dz);
        if (!border && !used.has(address)) continue;
        const id = lookup.get(address);
        if (id !== undefined) polygon.push(id);
      }
    }
    for (let i = 0; i < cells.length; i += 3) {
      const x = cells[i], z = cells[i + 1], s = cells[i + 2];
      polygon.length = 0;
      side(x, z, 0, 1, x === tile.x, s);
      side(x, z + s, 1, 0, z + s === endZ, s);
      side(x + s, z + s, 0, -1, x + s === endX, s);
      side(x + s, z, -1, 0, z === tile.z, s);
      const center = lookup.get(key(x + s / 2, z + s / 2));
      if (polygon.length > 4 && center !== undefined) {
        for (let j = 0; j < polygon.length; j++) faces.push(polygon[j], polygon[(j + 1) % polygon.length], center);
      } else {
        faces.push(polygon[0], polygon[1], polygon[2], polygon[2], polygon[3], polygon[0]);
      }
    }
    return { start, count: faces.length - start };
  }
  const ranges: Range[] = [];
  const group = new THREE.Group();
  group.name = "Val Serein · cirques and lateral moraines";
  for (const tile of tiles) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", survey.getAttribute("position"));
    shape.setAttribute("normal", survey.getAttribute("normal"));
    if (tile.size === 384) {
      const far = distant(tile), choices: Choice[] = [];
      seat(far.start, far.count, choices);
      ranges.push({ shape, tile, far, choices });
    }
    shape.setDrawRange(tile.start, tile.count);
    shape.boundingBox = new THREE.Box3(
      new THREE.Vector3(tile.x - 5, tile.low, tile.z - 5),
      new THREE.Vector3(tile.x + tile.size + 5, tile.high, tile.z + tile.size + 5),
    );
    shape.boundingSphere = shape.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(shape, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const indices = new THREE.Uint32BufferAttribute(faces, 1);
  for (const mesh of group.children) (mesh as THREE.Mesh).geometry.setIndex(indices);
  scene.add(group);
  return selectRange(ranges);
}
