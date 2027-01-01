"use client";

import {
  DirectionalLight, InstancedMesh, PointLight, SkinnedMesh, SpotLight, Texture,
  type Material, type Mesh, type Scene, type WebGLRenderer,
} from "three";
import { visitMaterialMaps } from "./streaming/resources";

/** Three creates new GL managers on restoration. Detach the old managers
 * from still-live resources while the old context is lost. Otherwise later
 * streaming eviction can try to delete old handles on the restored context.
 * Keep CPU buffers, bone/morph weights, video callbacks and title references. */
export function releaseSceneGPU(scene: Scene, renderer: WebGLRenderer) {
  const resources = new Set<{ dispose(): void }>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  function texture(value: unknown) {
    if (!(value instanceof Texture)) return;
    if (value.renderTarget) resources.add(value.renderTarget);
    else textures.add(value);
  }
  texture(scene.environment);
  texture(scene.background);
  if (scene.overrideMaterial) materials.add(scene.overrideMaterial);
  scene.traverse(node => {
    const mesh = node as Mesh;
    if (mesh.geometry) resources.add(mesh.geometry);
    if (Array.isArray(mesh.material)) mesh.material.forEach(item => materials.add(item));
    else if (mesh.material) materials.add(mesh.material);
    if (node.customDepthMaterial) materials.add(node.customDepthMaterial);
    if (node.customDistanceMaterial) materials.add(node.customDistanceMaterial);
    if (node instanceof InstancedMesh) {
      texture(node.morphTexture);
      node.dispatchEvent({ type: "dispose" });
    }
    if (node instanceof SkinnedMesh) texture(node.skeleton?.boneTexture);
    if (node instanceof DirectionalLight || node instanceof PointLight || node instanceof SpotLight) {
      const shadow = node.shadow;
      if (shadow.map) resources.add(shadow.map);
      if (shadow.mapPass) resources.add(shadow.mapPass);
      shadow.map = shadow.mapPass = null;
      shadow.needsUpdate = true;
    }
  });
  for (const material of materials) {
    visitMaterialMaps(material, texture, renderer);
    material.dispose();
  }
  for (const map of textures) map.dispatchEvent({ type: "dispose" });
  for (const item of resources) item.dispose();
}
