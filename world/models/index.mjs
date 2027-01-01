// Offline compiler. The game loads the resulting self-contained GLBs.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { inspectHero } from "../src/lib/game-studio/worlds/art/inspect.ts";
import { accessory, build, hero, sources, world } from "./edition.mjs";
import { pack } from "./pack.mjs";

export async function model({ id, asset }) {
  if (id !== world || asset.kind !== "model") throw new Error("Wrong model edition");
  const { key, revision = 1 } = asset;
  if (key !== hero) {
    if (accessory) return accessory(key);
    throw new Error("Unknown model " + key);
  }
  // Include each authored joint, surface and animation input in the receipt.
  const digest = createHash("sha256");
  for (const path of sources) {
    digest.update(path + "\0").update(await readFile(new URL("../" + path, import.meta.url)));
  }
  // Keep the newest physical pattern (winch or roof case) independent of
  // the revision number assigned to this local export.
  const { bytes, extras } = pack(key, ({ detail }) => build({ detail }), revision, digest.digest("hex"));
  const info = inspectHero(bytes, key);
  if (!info || info.revision !== revision || info.sourceDigest !== extras.sourceDigest ||
      JSON.stringify(info.levels) !== JSON.stringify(extras.levels)) {
    throw new Error("Generated model failed its runtime rig contract for " + key);
  }
  return bytes;
}
