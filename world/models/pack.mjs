// Deterministic glTF 2.0 writer for articulated and weighted rigs. The default scene contains
// only the close-up mesh. The second scene is the lightweight delivery level.
// Neither contains collision proxies, a staging camera, lights or a backdrop.
import { Euler, Matrix3, Matrix4, Quaternion, Vector3 } from "three";
import { rigs, rescuePose, rimaPose } from "../src/lib/game-studio/worlds/art/rig.ts";
import { paintShop } from "./surfaces.mjs";
import { bakeCreases } from "./occlusion.mjs";
import { skinWeights } from "./weights.mjs";
import { closeEye, expressionNormals } from "./expression.mjs";

const word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const pad = (bytes, fill = 0) => Buffer.concat([bytes, Buffer.alloc((-bytes.length) & 3, fill)]);
const byte = x => Math.max(0, Math.min(255, Math.round(255 * x)));

function writer(doc) {
  let offset = 0;
  const parts = [];
  function append(bytes, target) {
    const part = pad(bytes);
    const id = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target }) - 1;
    offset += part.length;
    parts.push(part);
    return id;
  }
  function accessor(items, width, target, settings) {
    const type = width === 16 ? "MAT4" : ["", "SCALAR", "VEC2", "VEC3", "VEC4"][width];
    const componentType = items instanceof Int8Array ? 5120 : items instanceof Float32Array ? 5126 : items instanceof Uint32Array ? 5125 :
      items instanceof Uint16Array ? 5123 : 5121;
    const bufferView = append(Buffer.from(items.buffer, items.byteOffset, items.byteLength), target);
    if (componentType === 5120) doc.bufferViews[bufferView].byteStride = 4;
    return doc.accessors.push({ bufferView, componentType, type, count: items.length / width, ...settings }) - 1;
  }
  function finish() {
    doc.buffers = [{ byteLength: offset }];
    const json = pad(Buffer.from(JSON.stringify(doc)), 32);
    return Buffer.concat([Buffer.from("glTF"), word(2), word(28 + json.length + offset),
      word(json.length), Buffer.from("JSON"), json, word(offset), word(0x004e4942), ...parts]);
  }
  return { append, accessor, finish };
}

// Retain UV cuts and split normals. Welding across either breaks seams and
// flattens hard edges. Transform each source once into the animated pivot.
function batch() {
  return { pos: [], normal: [], uv: [], colour: [], bones: [], weights: [], faces: [], min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity] };
}

function weaveScale(g, surface) {
  // Measure the warp and weft in metres. Long straps and narrow bindings
  // have very different aspect ratios even when both pattern UVs span 0..1.
  const { position: p, uv } = g.attributes, ids = g.index.array;
  const sums = [0, 0], lengths = [0, 0];
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i], b = ids[i % 3 === 2 ? i - 2 : i + 1];
    const u = Math.abs(uv.getX(a) - uv.getX(b)), v = Math.abs(uv.getY(a) - uv.getY(b));
    if ((u > 0) === (v > 0)) continue;
    const j = u > 0 ? 0 : 1;
    sums[j] += u + v;
    lengths[j] += Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b));
  }
  return lengths.map((d, i) => Math.max(.035, Math.min(7, d / (sums[i] || 1) / (surface === "cloth" ? .331 : .113))));
}

function addMesh(target, item, matrix, { density, colouredMap, tintScale }, low, weight, expression) {
  const g = item.geometry;
  if (!g.attributes.normal) g.computeVertexNormals();
  const { position, normal, uv, color } = g.attributes;
  const delta = new Vector3(), basis = new Matrix3().setFromMatrix4(matrix);
  const nMat = new Matrix3().getNormalMatrix(matrix);
  const p = new Vector3(), n = new Vector3();
  const indices = new Uint32Array(position.count);
  const road = item.userData.roadSpray && !low;
  const base = colouredMap ? { r: 1, g: 1, b: 1 } : item.material.color;
  const surface = item.material.userData.surface;
  const [su, sv] = road ? [1,1] : !low && uv && g.index && color && (surface === "leather" || surface === "cloth")
    ? weaveScale(g, surface) : [density,density];
  const weld = g.index ? null : new Map();
  for (let i = 0; i < position.count; ++i) {
    p.fromBufferAttribute(position, i).applyMatrix4(matrix);
    n.fromBufferAttribute(normal, i).applyNormalMatrix(nMat);
    if (n.lengthSq() < 1e-8) n.set(0, 1, 0);
    const pores = expression === "Blink" && surface === "skin";
    const u = pores ? (p.x + .34 * p.z) / .068 : uv ? uv.getX(i) * su : p.x;
    const v = pores ? (.14 - p.y) / .068 : uv ? (1 - uv.getY(i)) * sv : p.y;
    if (!Number.isFinite(p.x + p.y + p.z + n.x + n.y + n.z + u + v) || p.lengthSq() > 64) {
      throw new Error("Invalid coordinates at " + item.name);
    }
    // RoundedBoxGeometry expands all triangle corners. Weld its identical
    // corners before batching without changing authored indexed topology.
    if (weld) {
      const key = [p.x,p.y,p.z,n.x,n.y,n.z,u,v,color?.getX(i),color?.getY(i),color?.getZ(i)].join(",");
      const found = weld.get(key);
      if (found !== undefined) { indices[i] = found; continue; }
      weld.set(key, target.pos.length / 3);
    }
    indices[i] = target.pos.length / 3;
    if (item.name === "Eyelid" || g.attributes.grip) target.bendNormals = true;
    if (expression === "Blink") closeEye(target.delta ??= [], item, surface, p, uv?.getY(i) ?? 0);
    if (expression === "GripL" || expression === "GripR") {
      if (g.attributes.grip) delta.fromBufferAttribute(g.attributes.grip, i).applyMatrix3(basis);
      else delta.set(0,0,0);
      (target.delta ??= []).push(delta.x, delta.y, delta.z);
    }
    if (weight === "column") {
      // The hands grip the rotating rim. Only the sleeves have a transition
      // from a fixed shoulder to the steering column below the elbow.
      const u = item.userData.sleeve ? Math.max(0, Math.min(1, (.025 - p.z) / .24)) : 1;
      const grip = byte(u * u * (3 - 2 * u));
      target.bones.push(0, 1, 0, 0);
      target.weights.push(255 - grip, grip, 0, 0);
    } else if (weight) {
      weight(target,p,g.attributes.bend?.getX(i) ?? 0);
    }
    target.pos.push(p.x, p.y, p.z);
    target.normal.push(n.x, n.y, n.z);
    if (!low || item.material.transparent) target.uv.push(u, v);
    const shade = (.93 + .07 * n.y) * tintScale;
    target.colour.push(byte(base.r * (color?.getX(i) ?? 1) * shade),
      byte(base.g * (color?.getY(i) ?? 1) * shade), byte(base.b * (color?.getZ(i) ?? 1) * shade), 255);
    for (let j = 0; j < 3; j++) {
      target.min[j] = Math.min(target.min[j], Math.fround(p.getComponent(j)));
      target.max[j] = Math.max(target.max[j], Math.fround(p.getComponent(j)));
    }
  }
  const index = g.index?.array, count = index?.length ?? indices.length;
  if (count % 3 || matrix.determinant() <= 0) throw new Error("Unexpected triangle winding or count");
  for (let i = 0; i < count; i += 3) {
    const a = indices[index?.[i] ?? i], b = indices[index?.[i + 1] ?? i + 1], c = indices[index?.[i + 2] ?? i + 2];
    if (a === b || b === c || a === c) continue;
    const pos = target.pos, j = a * 3, k = b * 3, l = c * 3;
    const x = pos[j]-pos[k], y = pos[j+1]-pos[k+1], z = pos[j+2]-pos[k+2];
    const X = pos[l]-pos[k], Y = pos[l+1]-pos[k+1], Z = pos[l+2]-pos[k+2];
    if ((y*Z-z*Y)**2 + (z*X-x*Z)**2 + (x*Y-y*X)**2 > 1e-24) target.faces.push(a, b, c);
  }
}

function geometry(b, material, accessor) {
  // KHR_mesh_quantization requires VEC3 byte normals to be four-byte aligned.
  // Positions and morph displacements retain full authoring precision.
  const packed = new Int8Array(b.normal.length / 3 * 4);
  for (let i = 0, j = 0; i < b.normal.length; i+=3, j+=4) {
    for (let k = 0; k < 3; k++) packed[j+k] = Math.round(127*b.normal[i+k]);
  }
  const attributes = {
    POSITION: accessor(new Float32Array(b.pos), 3, 34962, { min: b.min, max: b.max }),
    NORMAL: accessor(packed, 3, 34962, { count: b.normal.length/3, normalized: true }),
    COLOR_0: accessor(new Uint8Array(b.colour), 4, 34962, { normalized: true }),
  };
  if (b.uv.length) attributes.TEXCOORD_0 = b.uv.every(t => t>=0 && t<=1)
    ? accessor(Uint16Array.from(b.uv, t => Math.round(65535*t)), 2, 34962, { normalized: true })
    : accessor(new Float32Array(b.uv), 2, 34962);
  if (b.bones.length) {
    attributes.JOINTS_0 = accessor(new Uint8Array(b.bones), 4, 34962);
    attributes.WEIGHTS_0 = accessor(new Uint8Array(b.weights), 4, 34962, { normalized: true });
  }
  const indices = b.pos.length / 3 >= 65535 ? new Uint32Array(b.faces) : new Uint16Array(b.faces);
  const primitive = { attributes, indices: accessor(indices, 1, 34963), material };
  if (b.delta) {
    const delta = new Float32Array(b.delta), min = [0,0,0], max = [0,0,0];
    for (let i = 0; i < delta.length; i++) {
      min[i%3] = Math.min(min[i%3], delta[i]);
      max[i%3] = Math.max(max[i%3], delta[i]);
    }
    const morph = { POSITION: accessor(delta, 3, 34962, { min, max }) };
    if (b.bendNormals) morph.NORMAL = accessor(expressionNormals(b),3,34962,{count:b.normal.length/3, normalized:true});
    primitive.targets = [morph];
  }
  return primitive;
}

function level(doc, model, key, low, paint, accessor) {
  const prefix = low ? "far_" : "";
  const bind = new Map();
  const parents = rigs[key].parents;
  let triangles = 0, vertices = 0, calls = 0;
  model.updateMatrixWorld(true);
  const skin = rigs[key].skin;
  const weights = key === "rima" ? skinWeights(model) : {};
  const weighted = new Map();
  function emit(parts, name, expression) {
    if (!parts.size) return;
    bakeCreases([...parts].filter(([material, part]) => part.faces.length &&
      doc.materials[material].extras.surface !== "glass").map(([, part]) => part), low);
    const primitives = [];
    for (const [material, b] of parts) {
      if (!b.faces.length) continue;
      triangles += b.faces.length / 3;
      vertices += b.pos.length / 3;
      calls++;
      primitives.push(geometry(b, material, accessor));
    }
    if (!primitives.length) return;
    const morph = expression ? { weights: [0], extras: { targetNames: [expression] } } : {};
    const mesh = doc.meshes.push({ name, primitives, ...morph }) - 1;
    return doc.nodes.push({ name, mesh }) - 1;
  }
  function addNode(group, joint) {
    if (bind.has(joint)) throw new Error("Duplicate pivot " + joint);
    if (group.quaternion.angleTo(new Quaternion()) > 1e-5 || !group.scale.equals(new Vector3(1,1,1))) {
      throw new Error("Expected a neutral pivot for " + joint);
    }
    const node = { name: prefix + (joint || key), translation: group.position.toArray(), children: [] };
    const id = doc.nodes.push(node) - 1;
    bind.set(joint, id);
    // Linear blend skinning operates in the common bind frame. The rigid
    // submeshes stay local to their joint for zero-cost articulation.
    const expression = !low && (joint === "head" ? "Blink" : joint === "handL" ? "GripL" : joint === "handR" ? "GripR" : null);
    const inverse = group.matrixWorld.clone().invert(), matrix = new Matrix4();
    const parts = new Map();
    function draw(item) {
      if (!item.visible) return;
      if (item.isGroup && Object.hasOwn(parents, item.name)) {
        if (parents[item.name] !== joint || item.parent !== group) throw new Error("Reparented " + item.name);
        node.children.push(addNode(item, item.name));
        return;
      }
      if (item.isMesh) {
        const mat = paint(item.material, low, item.userData.roadSpray);
        const deform = joint === skin.pivot || item.userData.flex === true;
        const weight = !deform ? null : joint === "column" ? "column" : weights[joint];
        if (deform && !weight) throw new Error("Missing skin envelope for " + joint);
        const target = weight ? weighted : parts;
        if (!target.has(mat.id)) target.set(mat.id, batch());
        addMesh(target.get(mat.id), item, weight ? item.matrixWorld : matrix.multiplyMatrices(inverse, item.matrixWorld),
          mat, low, weight, expression);
      }
      for (const child of item.children) draw(child);
    }
    for (const child of group.children) draw(child);
    const surface = emit(parts, node.name + "_surface", expression);
    if (surface !== undefined) node.children.push(surface);
    if (!node.children.length) delete node.children;
    return id;
  }
  const index = addNode(model, "");
  for (const name of Object.keys(parents)) if (!bind.has(name)) throw new Error("Missing pivot " + name);
  const nodes = [index];
  const skinned = emit(weighted, prefix + skin.pivot + "_surface");
  if (skinned !== undefined) {
    const names = skin.joints;
    const joints = names.map(name => bind.get(name));
    const matrices = names.flatMap(name => model.getObjectByName(name).matrixWorld.clone().invert().toArray());
    const inverseBindMatrices = accessor(new Float32Array(matrices), 16);
    doc.skins ??= [];
    doc.nodes[skinned].skin = doc.skins.push({ joints, skeleton: joints[0], inverseBindMatrices }) - 1;
    nodes.push(skinned);
  }
  doc.scenes.push({ name: low ? "Distance" : "Portrait", nodes });
  return { bind, stats: { triangles, vertices, calls } };
}

function animate(doc, key, bind, accessor) {
  const rima = key === "rima";
  const fractions = [0,.07,.19,.32,.44,.5,.57,.69,.82,.94,1];
  function clip(name, period, sample) {
    const samplers = [], channels = [];
    const input = accessor(Float32Array.from(fractions, t => t * period), 1, undefined,
      { min: [0], max: [Math.fround(period)] });
    const tracks = new Map();
    for (const fraction of fractions) {
      const write = (joint, x, y, z, dx = 0, dy = 0, dz = 0) => {
        const node = bind.get(joint);
        const rest = doc.nodes[node].translation;
        if (!tracks.has(node)) tracks.set(node, { rotation: [], translation: [] });
        const take = tracks.get(node);
        take.rotation.push(...new Quaternion().setFromEuler(new Euler(x, y, z)).toArray());
        take.translation.push(rest[0]+dx, rest[1]+dy, rest[2]+dz);
      };
      sample(fraction, write);
    }
    for (const [node, tracksForJoint] of tracks) {
      for (const [path, values] of Object.entries(tracksForJoint)) {
        const width = path === "rotation" ? 4 : 3;
        if (path === "translation" && values.every((v, i) => v === doc.nodes[node].translation[i % 3])) continue;
        const output = accessor(new Float32Array(values), width);
        const sampler = samplers.push({ input, output, interpolation: "LINEAR" }) - 1;
        channels.push({ sampler, target: { node, path } });
      }
    }
    doc.animations.push({ name, samplers, channels });
  }
  const tau = Math.PI * 2;
  if (rima) {
    clip("Stride", .62, (f, write) => rimaPose({ action: "run", gait: f*tau, speed: 4.5,
      time: f === 1 ? 0 : f*.62, wind: .38 }, write));
    clip("Catch", 1.24, (f, write) => rimaPose({ action: "swing", time: f*1.24,
      tension: Math.sin(f*Math.PI), cable: .55*f, wind: -.4 }, write));
  } else {
    clip("Switchback", 1.2, (f, write) => {
      const bend = Math.sin(tau*f), drift = Math.sin(tau*f-.4);
      rescuePose({ wipers: .5 - .5 * Math.cos(tau*f), steer: .36*bend, spin: -tau*f*2, cargo: -.085*drift, roll: .051*drift,
        pitch: .026*bend, suspension: [-.03*bend,.026*bend,-.018*drift,.021*drift] }, write);
    });
  }
}

export function pack(key, build, revision, sourceDigest) {
  const extras = {
    format: "genflick-hero-2", elementId: rigs[key].elementId, revision, sourceDigest,
    creator: "Genflick Game Studio", rights: "MIT", surfaces: "Procedural materials in models/surfaces.mjs",
    source: "models/" + key + "/index.mjs", metres: 1, forward: "-Z", up: "Y",
    collision: rigs[key].collision, distance: rigs[key].distance, levels: [],
  };
  const doc = { asset: { version: "2.0", generator: "Genflick Game Studio", extras }, scene: 0,
    extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"],
    scenes: [], nodes: [], meshes: [], materials: [], textures: [], images: [], animations: [],
    accessors: [], bufferViews: [] };
  const { append, accessor, finish } = writer(doc);
  const paint = paintShop(doc, append, key);
  for (const detail of [0, 1]) {
    const { bind, stats } = level(doc, build({ revision, detail }), key, detail, paint, accessor);
    extras.levels.push(stats);
    if (!detail) animate(doc, key, bind, accessor);
  }
  return { bytes: finish(), extras };
}
