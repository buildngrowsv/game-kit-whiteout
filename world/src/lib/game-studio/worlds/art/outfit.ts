"use client";

import {
  BufferGeometry, Group, Skeleton, SkinnedMesh,
  type Bone, type Material, type Object3D,
} from "three";
import { scarfJoints } from "./rig";

/** A market actor shares Rima's distant cloth buffers. The caller provides
 * its own hierarchy, wardrobe colours and motion. Filter the scarf by joint
 * influence so even takes that batch a sleeve and a scarf into the same
 * draw still permit a different actor to wear an apron or head covering. */
export function outfitRima(source: Group, parts: ReadonlyMap<string, Object3D>, dye: (m: Material) => Material) {
  const outfit = new Group();
  outfit.name = "Work clothes";
  const bind = new Map<Skeleton, Skeleton>();
  const scarf = new Set<string>(scarfJoints);
  const skin = source.getObjectByName("far_scarf0_surface");
  skin?.traverse(node => {
    if (!(node instanceof SkinnedMesh)) return;
    const mesh = node.geometry, index = mesh.getIndex();
    if (!index) return;
    const joints = node.skeleton.bones.map(b => b.name.replace(/^far_/, ""));
    const cloth = joints.map(name => !scarf.has(name));
    if (!cloth.includes(true)) return;
    const influence = mesh.getAttribute("skinIndex");
    const retained: number[] = [];
    for (let i=0; i<index.count; i+=3) {
      const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
      if (cloth[influence.getX(a)] && cloth[influence.getX(b)] && cloth[influence.getX(c)]) retained.push(a,b,c);
    }
    if (!retained.length) return;
    let skeleton = bind.get(node.skeleton);
    if (!skeleton) {
      const bones = joints.map(name => parts.get(name));
      if (bones.some(b => !b)) return;
      // Only matrixWorld is read by the Three skinning palette. These same
      // transforms also drive the actor's rigid attachments and expression.
      skeleton = new Skeleton(bones as Bone[], node.skeleton.boneInverses);
      bind.set(node.skeleton, skeleton);
    }
    const geometry = new BufferGeometry();
    for (const name of Object.keys(mesh.attributes)) geometry.setAttribute(name, mesh.getAttribute(name));
    geometry.setIndex(retained.length === index.count ? index : retained);
    const material = Array.isArray(node.material) ? node.material.map(dye) : dye(node.material);
    const garment = new SkinnedMesh(geometry,material);
    garment.bind(skeleton,node.bindMatrix);
    garment.frustumCulled = false;
    garment.castShadow = garment.receiveShadow = true;
    outfit.add(garment);
  });
  return outfit;
}
