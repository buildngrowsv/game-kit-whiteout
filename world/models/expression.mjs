import { BufferGeometry, Float32BufferAttribute } from "three";

// Local displacements in metres. The free margin travels across the globe.
// Preserve the cross section of the lashes so they do not collapse onto a
// flat, bright line. Their tips roll below the lid as the closing edge turns.
export function closeEye(deltas, item, surface, p, v) {
  const u = Math.max(0, Math.min(1, (Math.abs(p.x) - .014) / .036));
  const mid = .098 + Math.sign(p.x) * .00027 + (u - .5) * .0026;
  const bow = Math.sin(u * Math.PI);
  const level = mid - .00183 * bow;
  const top = item.userData.upperLid ?? (p.y > mid);
  const aperture = top ? .00615 + .00021 * Math.sign(p.x) + .00079 * Math.sin(u * Math.PI * 2) : -.00462;
  const open = mid + bow ** .77 * aperture;
  let y = 0, z = 0;
  if (item.name === "Eyelid") {
    const crease = Math.max(0, 1 - v);
    const edge = (top ? -.00016 : .00012) * bow;
    y = (level + edge - open) * crease;
    const volume = (top ? .00185 : .00129)*crease;
    z = -bow * (volume + .00067 * Math.sin(Math.PI * crease));
  } else if (item.name === "Lash line") {
    const lash = item.userData.filament ? v : 0;
    y = level - open - (top ? .00013 : .00024) * bow - lash * (.0032 + .0014*u);
    z = -(top ? .00229 : .00078)*bow + lash*.00048;
  } else if (surface === "glass") {
    // The iris and catchlight lie beneath the closing lid.
    z = .003 * bow;
  }
  deltas.push(0, y, z);
}

// Area-weight each triangle twice. Subtract the open normals so the artist's
// smoothed cheek margin remains intact when the eyelid folds. Do the same
// for the leather knuckles as they roll inwards around the rope.
export function expressionNormals(batch) {
  function normals(positions) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setIndex(batch.faces);
    g.computeVertexNormals();
    return g.attributes.normal.array;
  }
  const rest = normals(batch.pos);
  const bent = normals(batch.pos.map((p,i) => p + batch.delta[i]));
  const packed = new Int8Array(rest.length/3*4);
  for (let i=0, j=0; i<rest.length; i+=3,j+=4) {
    // Retain the direction of extreme changes without exceeding SNORM8.
    const d = Math.max(1,Math.abs(bent[i]-rest[i]),Math.abs(bent[i+1]-rest[i+1]),Math.abs(bent[i+2]-rest[i+2]));
    for (let k=0; k<3; k++) packed[j+k] = Math.round((bent[i+k]-rest[i+k])*127/d);
  }
  return packed;
}
