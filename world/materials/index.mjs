import { png } from "./raster.mjs";

// A distribution needs only its own recipe book and the drawing helpers it imports.
export async function texture({ id, asset }) {
  if (asset?.kind !== "texture" || typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id)) {
    throw new TypeError("Expected a world ID and a texture manifest entry");
  }
  const { materials } = await import(`./${id}.mjs`);
  if (!materials || !Object.hasOwn(materials, asset.key)) {
    throw new Error(`Missing texture recipe for ${id}/${asset.key}`);
  }
  return png(materials[asset.key]());
}
