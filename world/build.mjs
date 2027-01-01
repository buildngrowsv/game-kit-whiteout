// Run on Node 24. Compile one local module and create the art from code.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { texture } from "./materials/index.mjs";
import { model } from "./models/index.mjs";
import { isKitLocale } from "./src/lib/game-studio/kits/contract.ts";
import { parseWorldConfig, parseWorldManifest } from "./src/lib/game-studio/worlds/manifest.ts";
import { webPage } from "./page.mjs";

const home = import.meta.dirname;
const id = "whiteout";
const title = "game-worlds/" + id;
const read = path => readFile(join(home, path));
const data = async path => JSON.parse(await read(path));
const sha = value => createHash("sha256").update(value).digest("hex");

export async function compile() {
  const manifest = parseWorldManifest(await data(title + "/world.json"));
  const settings = await data("settings.json");
  if (manifest?.id !== id || !isKitLocale(settings.locale) || !Number.isInteger(settings.seed) ||
    settings.seed < 0 || settings.seed > 0xffffffff || !parseWorldConfig(manifest, settings.config)) {
    throw new Error("Check world.json and settings.json");
  }
  const result = await build({
    absWorkingDir: home, entryPoints: ["player.mjs"], bundle: true, write: false,
    target: "es2022", platform: "browser", format: "esm", charset: "utf8",
    logLevel: "silent", legalComments: "inline", metafile: true, tsconfigRaw: {},
  });
  if (result.outputFiles.length !== 1 || Object.values(result.metafile.outputs).some(item => item.imports.length)) {
    throw new Error("Expected one self-contained browser module");
  }
  const files = new Map();
  files.set("world.js", Buffer.from(result.outputFiles[0].contents));
  files.set("index.html", Buffer.from(webPage(manifest.title[settings.locale], settings.locale, sha(files.get("world.js")))));
  files.set("LICENSE", await read("../LICENSE"));
  files.set("THIRD_PARTY_NOTICES.txt", await read("THIRD_PARTY_NOTICES.txt"));
  for (const asset of manifest.assets) {
    let bytes;
    switch (asset.kind) {
      case "texture":
        bytes = await texture({ id, asset });
        if (Buffer.from(bytes).subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
          throw new Error("Expected a PNG for " + asset.key);
        }
        break;
      case "model": {
        if (!model) throw new Error("No model recipe for this edition");
        bytes = await model({ id, asset });
        if (Buffer.from(bytes).toString("ascii", 0, 4) !== "glTF") throw new Error("Expected a GLB for " + asset.key);
        break;
      }
      case "data":
        bytes = await read(title + "/" + asset.path);
        JSON.parse(bytes);
        break;
      default: throw new Error("Unknown asset recipe for " + asset.key);
    }
    if (!bytes.length || bytes.length > 8 * 1024 ** 2 || !/^assets\/[\w-]+\.(png|glb|json)$/.test(asset.path)) {
      throw new Error("Check output size or name for " + asset.key);
    }
    files.set(asset.path, Buffer.from(bytes));
  }
  const hashes = [...files].map(([path, bytes]) => [path, sha(bytes)]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return { files, receipt: { id, sha256: sha(JSON.stringify(hashes)), hashes } };
}

async function save({ files, receipt }) {
  const folder = join(home, "out", receipt.sha256);
  // Previous builds and edited output are never overwritten.
  for (const dir of [join(home, "out"), folder, join(folder, "assets")]) {
    await mkdir(dir).catch(error => { if (error.code !== "EEXIST") throw error; });
    if (await realpath(dir) !== dir) throw new Error("Unexpected link in output");
  }
  for (const [path, bytes] of files) {
    const target = join(folder, path);
    try { await writeFile(target, bytes, { flag: "wx" }); }
    catch (error) {
      if (error.code !== "EEXIST" || await realpath(target) !== target || !(await readFile(target)).equals(bytes)) {
        throw new Error("Conflicting output at " + target, { cause: error });
      }
    }
  }
  for (const file of await readdir(folder, { recursive: true })) {
    if (file !== "assets" && !files.has(file.replaceAll("\\", "/"))) throw new Error("Unexpected output " + file);
  }
  console.log(JSON.stringify({ ...receipt, folder: "out/" + receipt.sha256 }));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await save(await compile());
