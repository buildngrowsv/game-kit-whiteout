// @genflick-pure
import { z } from "zod";
import { KIT_LIMITS, type KitConfig } from "../kits/contract.ts";
import { copy, key, pathName, setting, text, unique, version } from "../kits/setting-schema.ts";
import { parseKitConfig } from "../kits/settings.ts";
import { GAME_INDEX_BYTES, WEB_GAME_FILES } from "../web-package-layout.ts";
import type { WorldManifest } from "./contract.ts";

// Metadata is portable. Access to the referenced element and the bytes themselves
// is verified separately by the project owner and the package builder.
const asset = z.object({
  key,
  path: pathName.refine(path => path.startsWith("assets/"), "Expected a file below assets/"),
  kind: z.enum(["model", "texture", "animation", "audio", "data", "image", "font"]),
  source: text(1024),
  license: text(2048),
  elementId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/).optional(),
  revision: z.number().int().min(1).max(2_147_483_647).optional(),
}).strict().refine(item => (item.elementId === undefined) === (item.revision === undefined), {
  message: "Pin both elementId and revision, or omit both for a local asset",
});

/** Same keys, locale completeness, numeric grids and overrides in an exported
 * folder, the browser and an agent. No registry, title or scene is imported. */
export const worldManifestSchema = z.object({
  id: z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).and(pathName),
  version,
  title: copy(256),
  settings: z.array(setting).min(1).max(KIT_LIMITS.settings),
  assets: z.array(asset).max(WEB_GAME_FILES - 1),
}).strict().superRefine((manifest, ctx) => {
  unique(manifest.settings.map(item => item.key), ctx, "settings");
  unique(manifest.assets.map(item => item.key), ctx, "assets");
  const paths = manifest.assets.map(item => item.path.toLowerCase());
  unique(paths, ctx, "assets");
  const files = new Set(paths);
  for (const [i, path] of paths.entries()) {
    for (let slash = path.indexOf("/"); slash !== -1; slash = path.indexOf("/", slash + 1)) {
      if (files.has(path.slice(0, slash))) {
        ctx.addIssue({ code: "custom", path: ["assets", i, "path"], message: "A file cannot also be a directory" });
        break;
      }
    }
  }
  if (new TextEncoder().encode(JSON.stringify(manifest)).length > GAME_INDEX_BYTES) {
    ctx.addIssue({ code: "custom", message: "World metadata exceeds the package index budget" });
  }
}) satisfies z.ZodType<WorldManifest>;

/** Check the decoded data before the schema touches it. Descriptors let a local
 * editing agent inspect a proposed object without invoking a property getter.
 * Enforce a lower bound on its encoded size before allocating a parsed copy. */
function plainData(input: unknown): boolean {
  let remaining = GAME_INDEX_BYTES;
  function visit(value: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 8) return false;
    if (typeof value === "string") return (remaining -= value.length) >= 0;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value === "boolean" || value === null) return true;
    if (typeof value !== "object") return false;
    const prototype = Object.getPrototypeOf(value);
    const array = Array.isArray(value);
    if (array ? prototype !== Array.prototype || value.length > WEB_GAME_FILES : prototype !== Object.prototype && prototype !== null) {
      return false;
    }
    const keys = Reflect.ownKeys(value);
    if (array && keys.length !== value.length + 1) return false;
    for (const key of keys) {
      if (array && key === "length") continue;
      if (typeof key !== "string" || key === "__proto__") return false;
      if (array) {
        if (!/^(?:0|[1-9]\d*)$/.test(key) || Number(key) >= value.length) return false;
      } else if ((remaining -= key.length) < 0) return false;
      const field = Object.getOwnPropertyDescriptor(value, key);
      if (!field?.enumerable || !("value" in field) || !visit(field.value, depth + 1)) return false;
    }
    return true;
  }
  return visit(input, 0);
}

export function parseWorldManifest(raw: unknown): WorldManifest | null {
  if (!plainData(raw)) return null;
  const result = worldManifestSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseWorldConfig(manifest: WorldManifest, raw?: unknown): KitConfig | null {
  return parseKitConfig(manifest, raw);
}
