"use client";

import {
  DepthTexture, DoubleSide, MathUtils, MeshDepthMaterial,
  OrthographicCamera, RedFormat, Scene, UnsignedShortType, Vector3, WebGLRenderTarget,
  type DirectionalLight, type Mesh, type Object3D, type PerspectiveCamera, type WebGLRenderer,
} from "three";
import { rigs } from "../../art/rig";

// Measure the first blocker above a receiver. Keep depth in vertical metres
// even when the projection is sheared to trace a ray towards the sun.
const DEPTH = 5.6, BELOW = 2.4, LAYER = 31;

// A separately loaded rig can share Three's object protocol without sharing
// its constructor with the host.
function drawable(node: Object3D): node is Mesh {
  return "isMesh" in node && node.isMesh === true;
}

function isKey(node: Object3D): node is DirectionalLight {
  return "isDirectionalLight" in node && node.isDirectionalLight === true &&
    (node.name === "World sun" || node.castShadow);
}

// The support point of a rigid mesh along world -Y. GLB geometry usually
// includes bounds. Deformed, instanced or unbounded meshes stay eligible.
function lowestPoint(node: Mesh) {
  const box = node.geometry.boundingBox;
  if (!box || node.morphTargetInfluences || "isSkinnedMesh" in node ||
      "isInstancedMesh" in node || "isBatchedMesh" in node) return -Infinity;
  const { min, max } = box;
  const e = node.matrixWorld.elements;
  return e[13] + Math.min(e[1] * min.x, e[1] * max.x)
    + Math.min(e[5] * min.y, e[5] * max.y)
    + Math.min(e[9] * min.z, e[9] * max.z);
}

export function findCasters(scene: Scene) {
  const casters: Object3D[] = [];
  scene.traverse(node => {
    if (node.userData.worldContact === false) return;
    if (node.userData.worldContact === true || node.name === rigs.rima.elementId ||
        node.name === rigs.rescue.elementId) casters.push(node);
  });
  return casters;
}

export function createContact(multiple: boolean) {
  const span = multiple ? 16 : 6.4, size = multiple ? 512 : 384;
  const snap = span / size;
  const height = new DepthTexture(size, size, UnsignedShortType);
  const target = new WebGLRenderTarget(size, size, { depthTexture: height, format: RedFormat });
  const material = new MeshDepthMaterial({ side: DoubleSide, colorWrite: false });
  // Borrow only the mounted rig subtrees for the duration of this draw. Their
  // real parents, skinning and world matrices belong to the main scene.
  const capture = new Scene();
  capture.matrixWorldAutoUpdate = false;
  capture.overrideMaterial = material;
  const camera = new OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0, DEPTH);
  camera.layers.set(LAYER);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 1, 0);
  const anchor = new Vector3(), position = new Vector3(), eye = new Vector3();
  const lo = new Vector3(), hi = new Vector3();
  const sun = new Vector3(), direction = new Vector3();
  let key: DirectionalLight | undefined, focus: Object3D | undefined;
  let searched: Scene | undefined;
  const masks = new Map<Mesh, number>();
  const active: Object3D[] = [];
  let bytes = 0;

  function project(scene: Scene) {
    // The world rig puts the key directly on the scene. Ignore reflected
    // fill and local lamps. Follow day/night and tunnel fades at runtime.
    if (searched !== scene || (key && key.parent !== scene)) {
      key = scene.children.find(isKey);
      searched = scene;
    }
    sun.set(0, 0, 0);
    if (key?.visible && key.intensity > 0) {
      direction.setFromMatrixPosition(key.matrixWorld);
      position.setFromMatrixPosition(key.target.matrixWorld);
      direction.sub(position).normalize();
      // Very low, diffuse keys have no useful silhouette within this
      // footprint. Use the same capture for near-vertical pressure instead.
      const strength = MathUtils.smoothstep(direction.y * key.intensity, .58, 2.7)
        * MathUtils.smoothstep(direction.y, .29, .56);
      if (strength > 0) {
        const shear = MathUtils.smoothstep(strength, 0, .1) / direction.y;
        sun.set(direction.x * shear, direction.z * shear, .78 * strength);
      }
    }
    // Rasterise (x,z) - y * slope. Snap that light-space grid, so moving
    // across a step does not translate the shadow by a fractional texel.
    const x = anchor.y * sun.x, z = anchor.y * sun.y;
    anchor.x = Math.round((anchor.x - x) / snap) * snap + x;
    anchor.z = Math.round((anchor.z - z) / snap) * snap + z;
    camera.position.copy(anchor);
    camera.position.y -= BELOW;
    const p = camera.projectionMatrix.elements;
    p[8] = sun.x * p[0];
    p[9] = sun.y * p[5];
    p[12] = BELOW * p[8];
    p[13] = BELOW * p[9];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function add(node: Object3D) {
    if (!drawable(node) || masks.has(node) || node.userData.worldContact === false) return;
    // A diffuse-only receiver has no long silhouette. Skip the rack,
    // glazing and roof fittings above the pressure range, allowing a
    // decimetre for relief. A group can straddle two different levels.
    if (!multiple && sun.z === 0 && lowestPoint(node) > anchor.y + 1.05) return;
    const surface = node.material;
    if (Array.isArray(surface) ? surface.every(m => !m.depthWrite || !m.visible) :
      !surface.depthWrite || !surface.visible) return;
    masks.set(node, node.layers.mask);
    node.layers.enable(LAYER);
  }
  function render(renderer: WebGLRenderer, scene: Scene, lens: PerspectiveCamera, roots: Object3D[]) {
    if (!roots.length) return false;
    eye.setFromMatrixPosition(lens.matrixWorld);
    let nearest = 26, retained = Infinity;
    let closest: Object3D | undefined;
    active.length = 0;
    for (const root of roots) {
      let ancestor: Object3D | null = root;
      while (ancestor && ancestor !== scene && ancestor.visible) ancestor = ancestor.parent;
      if (ancestor !== scene || root.userData.worldContact === false) continue;
      position.setFromMatrixPosition(root.matrixWorld);
      const d = position.distanceTo(eye);
      if (d > 26 + span) continue;
      active.push(root);
      if (root === focus) retained = d;
      if (d < nearest) {
        nearest = d;
        closest = root;
      }
    }
    // Share one stable centre when the camera crosses between opponents.
    // A distant pair too spread out to share it switches with hysteresis.
    if (retained > nearest + 1.25) focus = closest;
    if (!focus) return false;
    anchor.setFromMatrixPosition(focus.matrixWorld);
    if (multiple) {
      lo.copy(anchor);
      hi.copy(anchor);
      for (const root of active) {
        position.setFromMatrixPosition(root.matrixWorld);
        if (Math.abs(position.y - anchor.y) > 1.8 ||
            position.distanceToSquared(anchor) > (span - 3) ** 2) continue;
        lo.min(position);
        hi.max(position);
      }
      anchor.lerpVectors(lo, hi, .5);
    }
    project(scene);
    const shadows = renderer.shadowMap.enabled, previous = renderer.getRenderTarget();
    try {
      for (const root of active) {
        position.setFromMatrixPosition(root.matrixWorld);
        if (Math.abs(position.x - anchor.x) < span && Math.abs(position.z - anchor.z) < span) {
          capture.children.push(root);
          root.traverseVisible(add);
        }
      }
      if (!masks.size) return false;
      renderer.setRenderTarget(target);
      bytes = size * size * 3;
      renderer.shadowMap.enabled = false;
      renderer.clearDepth();
      renderer.render(capture, camera);
      return true;
    } finally {
      for (const [node, mask] of masks) node.layers.mask = mask;
      masks.clear();
      capture.children.length = 0;
      renderer.shadowMap.enabled = shadows;
      renderer.setRenderTarget(previous);
    }
  }
  return { render, anchor, height, span, multiple, sun, get bytes() { return bytes; },
    dispose() {
      active.length = 0;
      focus = key = undefined;
      searched = undefined;
      bytes = 0;
      target.dispose();
      material.dispose();
    } };
}

export const contactGLSL = /* glsl */ `
  uniform highp sampler2D contactMap;
  uniform vec3 contactOrigin, contactSun;
  uniform float contactSpan;
  uniform bool contactEnabled;
  // Never interpolate depths across a silhouette. Compare first, then
  // interpolate coverage in the receiver's footprint.
  vec2 contactBlocker(float depth, float floorY) {
    float gap = depth * ${DEPTH} - floorY;
    float hit = (1. - step(.9999, depth)) * smoothstep(-.075, -.008, gap);
    // With no hard key the upward rays see the whole underside. A broad
    // chassis still excludes much of the sky a few decimetres above snow.
    float decay = mix(1.72, 6.4, smoothstep(.02, .64, contactSun.z));
    float pressure = exp2(-decay * max(0., gap)) * (1. - smoothstep(.4, .95, gap));
    return hit * vec2(pressure, 1. - smoothstep(2., 3.45, gap));
  }
  float groundVisibility(vec3 world, vec3 lit) {
    vec3 local = world - contactOrigin;
    vec2 uv = (local.xz - local.y * contactSun.xy) / contactSpan + .5;
    float edge = max(abs(uv.x - .5), abs(uv.y - .5));
    float y = local.y + ${BELOW};
    if (edge >= .495 || y <= 0. || local.y > 1.25) return 1.;
    vec2 at = uv * vec2(textureSize(contactMap, 0)) - .5;
    ivec2 tex = ivec2(floor(at));
    vec2 f = fract(at);
    vec2 core = mix(
      mix(contactBlocker(texelFetch(contactMap, tex, 0).r, y),
          contactBlocker(texelFetch(contactMap, tex + ivec2(1,0), 0).r, y), f.x),
      mix(contactBlocker(texelFetch(contactMap, tex + ivec2(0,1), 0).r, y),
          contactBlocker(texelFetch(contactMap, tex + ivec2(1,1), 0).r, y), f.x), f.y);
    // Tight directional edge with a soft skirt at the first few centimetres
    // above the sole. Offset the pressure kernel back toward the caster.
    float hard = smoothstep(.02, .64, contactSun.z);
    vec2 p = vec2(.92388, .38268) / contactSpan;
    float tight = mix(.062, .018, hard);
    float wide = mix(.24, .102, hard);
    vec2 shift = contactSun.xy / contactSpan;
    vec2 occluded = core * vec2(.22, .54);
    for (int i = 0; i < 6; ++i) {
      vec2 nearHit = contactBlocker(texture2D(contactMap, uv + p * tight).r, y);
      float skirt = contactBlocker(texture2D(contactMap, uv + p * wide - shift * .06).r, y).x;
      occluded += (nearHit * vec2(.4, .46) + vec2(.38 * skirt, 0.)) / 6.;
      p = mat2(.5, .8660254, -.8660254, .5) * p;
    }
    // A canopy may already have taken most of the direct light. Keep
    // the pressure patch there but let the long shadow lose contrast.
    float luma = dot(lit, vec3(.2126, .7152, .0722));
    float direct = contactSun.z * occluded.y * mix(.66, 1., smoothstep(.065, .26, luma));
    float obscured = direct + (1. - direct) * mix(.91, .74, hard) * occluded.x;
    float fade = (1. - smoothstep(.41, .495, edge)) * smoothstep(.0, .72, y)
               * (1. - smoothstep(.52, 1.25, local.y));
    // Leave room for sky bounce on dark materials and already shaded ice.
    return 1. - obscured * fade * mix(.18, 1., smoothstep(.015, .175, luma));
  }`;
