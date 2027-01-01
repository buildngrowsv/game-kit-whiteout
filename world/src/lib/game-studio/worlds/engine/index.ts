"use client";

import { Scene } from "three";
import { isKitLocale, type KitEvent } from "../../kits/contract";
import { createWorldAudio } from "../audio";
import type { WorldContext, WorldInstance, WorldLaunch, WorldPlayer, WorldState } from "../contract";
import { parseWorldConfig, parseWorldManifest } from "../manifest";
import { FrameMetrics } from "./metrics";
import { Presentation } from "./presentation";
import { startSession } from "./session";
import { disposeStreams } from "./streaming";
import { createViewport } from "./viewport";

export { createCameraRig, type CameraTuning } from "./camera";
export { createWorldControls, type ControlOptions } from "./controls";
export { installAtmosphere, watchWorldQuality } from "./presentation";
export { atmospherePresets, type Atmosphere, type AtmosphereOptions } from "./atmosphere";
export { inspectWorld, type WorldStats, type WorldCanvas } from "./metrics";
export { createCellStream, type CellStreamOptions, type CellBounds, type CellVisual, type CellLoad,
  type CellStats, type CellQuality, type CellStream, type CellCollider, type CellLOD } from "./streaming";
export type { WorldQuality } from "./quality";

const mounts = new WeakMap<HTMLElement, () => void>();

function release(cleanup: () => void) {
  try { cleanup(); } catch (error) { globalThis.reportError?.(new Error("World cleanup failed", { cause: error })); }
}

/** Abort the pending mount immediately even when a title is still decoding.
 * A result that arrives after replacement never takes ownership of the screen. */
function instantiate(create: WorldLaunch["create"], ctx: WorldContext) {
  const { signal } = ctx;
  return new Promise<WorldInstance>((resolve, reject) => {
    signal.throwIfAborted();
    const interrupted = () => reject(signal.reason);
    signal.addEventListener("abort", interrupted, { once: true });
    Promise.resolve(create(ctx)).then(game => {
      signal.removeEventListener("abort", interrupted);
      if (signal.aborted) release(() => game.dispose());
      else resolve(game);
    }, reject);
  });
}

/** Browser-only, one live mount per embedding element. The embedding player
 * owns persistence and edition identity. A checkpoint is a detached value. */
export async function mountWorld(options: WorldLaunch): Promise<WorldPlayer> {
  const { root, locale, seed } = options;
  options.signal?.throwIfAborted();
  const metrics = new FrameMetrics(root.ownerDocument.defaultView?.performance.now() ?? performance.now());
  const manifest = parseWorldManifest(options.manifest);
  const config = manifest && parseWorldConfig(manifest, options.config);
  if (!manifest || !config || !isKitLocale(locale) || !Number.isFinite(seed)) {
    throw new TypeError("Invalid world launch");
  }
  const resume = options.resume == null ? null : structuredClone(options.resume);
  const assets = new Map(manifest.assets.map(asset => [asset.key, asset.path]));
  const base = root.ownerDocument.baseURI;
  function asset(key: string) {
    const path = assets.get(key);
    if (!path) throw new RangeError("Undeclared world asset");
    return new URL(path, base).href;
  }

  mounts.get(root)?.();
  const controller = new AbortController();
  const { signal } = controller;
  const scene = new Scene();
  let viewport: ReturnType<typeof createViewport> | undefined;
  let sound: ReturnType<typeof createWorldAudio> | undefined;
  let presentation: Presentation | undefined;
  let instance: WorldInstance | undefined;
  function dispose() {
    if (signal.aborted) return;
    if (mounts.get(root) === dispose) mounts.delete(root);
    options.signal?.removeEventListener("abort", dispose);
    controller.abort();
    release(() => instance?.dispose());
    release(() => disposeStreams(scene));
    release(() => presentation?.dispose());
    release(() => sound?.dispose());
    release(() => viewport?.dispose());
    scene.clear();
    instance = presentation = sound = viewport = undefined;
  }

  function emit(event: KitEvent, detail?: WorldState) {
    if (signal.aborted) return;
    try { options.onEvent?.(event, detail && structuredClone(detail)); }
    catch (error) { globalThis.reportError?.(new Error("World event transport failed", { cause: error })); }
  }

  function checkpoint(state: WorldState) {
    if (signal.aborted) return;
    try {
      options.onCheckpoint?.(structuredClone(state));
      metrics.checkpoints++;
      emit("checkpoint");
    } catch (error) {
      globalThis.reportError?.(new Error("World checkpoint transport failed", { cause: error }));
      emit("error", { code: "world_checkpoint" });
    }
  }

  mounts.set(root, dispose);
  options.signal?.addEventListener("abort", dispose, { once: true });
  try {
    viewport = createViewport(root, manifest, locale);
    const { camera, renderer, canvas, hud } = viewport;
    sound = createWorldAudio({ root: viewport.stage, manifest, config, camera, asset, locale, signal });
    const ctx: WorldContext = {
      scene, camera, renderer, canvas, hud, locale, config: Object.freeze(config), seed, resume,
      signal, asset, cue: sound.cue, checkpoint,
      emit(event, detail) {
        // Only the host can attest to a submitted first frame.
        if (event !== "ready") emit(event, detail);
      },
    };
    presentation = new Presentation(ctx, viewport.budget);
    const session = startSession(viewport, ctx, metrics, presentation, sound, emit, dispose);
    session.observe();
    presentation.prepare();
    instance = await instantiate(options.create, ctx);
    if (signal.aborted) {
      release(() => instance?.dispose());
      signal.throwIfAborted();
    }
    session.attach(instance);
    signal.throwIfAborted();
    return session.player;
  } catch (error) {
    emit("error", { code: "world_launch" });
    dispose();
    throw error;
  }
}
