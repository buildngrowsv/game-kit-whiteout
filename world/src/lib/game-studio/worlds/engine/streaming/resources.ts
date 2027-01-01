"use client";

import {
  ShaderMaterial, TextureUtils, type InstancedMesh, type Material, type Object3D,
  type Scene, type Texture, type WebGLRenderer,
} from "three";
import type { CellVisual } from "../streaming";

export type Inventory = Map<object, number>;

function isTexture(value: unknown): value is Texture {
  return typeof value === "object" && value !== null && "isTexture" in value && value.isTexture === true;
}

function textureSize(texture: Texture) {
  const images: unknown[] = Array.isArray(texture.image) ? texture.image : [texture.image];
  let total = 0;
  for (const image of images) {
    if (typeof image !== "object" || !image || !("width" in image && "height" in image)) continue;
    const width = Number(image.width), height = Number(image.height);
    const depth = "depth" in image ? Number(image.depth) : 1;
    if (!Number.isFinite(width * height * depth) || width <= 0 || height <= 0 || depth <= 0) continue;
    try {
      total += TextureUtils.getByteLength(width, height, texture.format, texture.type) * depth;
    } catch {
      // A custom format may be unknown to Three's estimator.
      total += width * height * depth * 4;
    }
  }
  return Math.ceil(total * (texture.generateMipmaps || texture.mipmaps?.length ? 4 / 3 : 1));
}

/** Estimated resident buffer and material-map bytes, not driver memory. For
 * custom shaders, render targets or external caches supply a per-tile charge. */
export function inventory(visual: CellVisual): Inventory {
  const items: Inventory = new Map();
  if (visual.bytes !== undefined) {
    if (!Number.isFinite(visual.bytes) || visual.bytes < 0) throw new RangeError("Invalid cell byte charge");
    items.set(visual, Math.ceil(visual.bytes));
    return items;
  }
  return collect(visual.object, items);
}

/** Include uniforms injected by onBeforeCompile, such as terrain textures.
 * Looking only at enumerable material fields misses these linked maps. */
export function visitMaterialMaps(material: Material, account: (field: unknown) => void, renderer?: WebGLRenderer) {
  for (const field of Object.values(material)) account(field);
  const linked = renderer?.properties.get(material) as { uniforms?: Record<string, { value: unknown }> } | undefined;
  const uniforms = material instanceof ShaderMaterial ? material.uniforms : linked?.uniforms;
  if (!uniforms) return;
  for (const { value } of Object.values(uniforms)) {
    if (Array.isArray(value)) value.forEach(account);
    else account(value);
  }
}

function collect(root: Object3D, items: Inventory, renderer?: WebGLRenderer) {
  const materials = new Set<Material>();
  const buffer = (array?: ArrayBufferView) => {
    if (array) items.set(array, array.byteLength);
  };
  root.traverse(node => {
    const mesh = node as InstancedMesh;
    const geometry = mesh.geometry;
    if (geometry) {
      buffer(geometry.index?.array);
      for (const attribute of Object.values(geometry.attributes)) buffer(attribute.array);
      for (const morph of Object.values(geometry.morphAttributes)) {
        for (const attribute of morph ?? []) buffer(attribute.array);
      }
      buffer(mesh.instanceMatrix?.array);
      buffer(mesh.instanceColor?.array);
    }
    if (Array.isArray(mesh.material)) mesh.material.forEach(material => materials.add(material));
    else if (mesh.material) materials.add(mesh.material);
  });
  function account(field: unknown) {
    if (isTexture(field) && !field.renderTarget && !items.has(field)) items.set(field, textureSize(field));
  }
  for (const material of materials) visitMaterialMaps(material, account, renderer);
  return items;
}

/** Explicit inspection only. Includes hidden geometry and shared maps once,
 * excludes the framebuffer, driver allocation, shader programs and PMREM. */
export function sceneResources(scene: Scene, renderer?: WebGLRenderer) {
  const items = collect(scene, new Map(), renderer);
  for (const texture of [scene.environment, scene.background]) {
    if (isTexture(texture) && !items.has(texture)) items.set(texture, textureSize(texture));
  }
  let bufferBytes = 0, textureBytes = 0, buffers = 0, maps = 0;
  for (const [resource, size] of items) {
    if (isTexture(resource)) { textureBytes += size; maps++; }
    else { bufferBytes += size; buffers++; }
  }
  return { buffers, maps, bufferBytes, textureBytes, estimatedBytes: bufferBytes + textureBytes };
}

/** A forest may reference a single atlas and trunk mesh hundreds of times.
 * Charge each once and keep it charged until the last reference leaves. */
export class ResidentBytes {
  private readonly references = new Map<object, { count: number; bytes: number }>();
  bytes = 0;

  add(items: Inventory) {
    for (const [key, size] of items) {
      const entry = this.references.get(key);
      if (entry) entry.count++;
      else {
        this.bytes += size;
        this.references.set(key, { count: 1, bytes: size });
      }
    }
  }

  remove(items: Inventory) {
    for (const key of items.keys()) {
      const entry = this.references.get(key);
      if (entry && --entry.count === 0) {
        this.bytes -= entry.bytes;
        this.references.delete(key);
      }
    }
  }
}
