"use client";

import { isKitLocale } from "../../kits/contract.ts";
import { runtimeCopy } from "../../kits/runtime-copy.ts";
import type { WorldLaunch, WorldPlayer } from "../contract.ts";
import { mountWorld } from "../engine/index.ts";
import { parseWorldConfig, parseWorldManifest } from "../manifest.ts";

/** The caller supplies the one title it has chosen to run. Neither importing
 * this module nor reading a manifest loads a game or starts a player. */
export type WorldPreviewLaunch = Omit<WorldLaunch, "manifest" | "config"> & {
  manifest: unknown;
  config?: unknown;
};

export function isWorldSeed(seed: unknown): seed is number {
  return typeof seed === "number" && Number.isInteger(seed) && seed >= 0 && seed <= 0xffff_ffff;
}

/** Resolve defaults before associating a standalone checkpoint with an edition. */
export function prepareWorldLaunch(options: WorldPreviewLaunch): WorldLaunch {
  options.signal?.throwIfAborted();
  const manifest = parseWorldManifest(options.manifest);
  const config = manifest && parseWorldConfig(manifest, options.config);
  if (!manifest || !config || !isKitLocale(options.locale) || !isWorldSeed(options.seed) ||
      typeof options.create !== "function" || !options.root) {
    throw new TypeError(runtimeCopy(isKitLocale(options.locale) ? options.locale : "en").invalid);
  }
  return { ...options, manifest, config };
}

/** Embedded previews keep their caller's save transport, locale, cancellation
 * and lifecycle. Only the standalone entry reads a URL or navigation state. */
export async function mountWorldPreview(options: WorldPreviewLaunch): Promise<WorldPlayer> {
  return mountWorld(prepareWorldLaunch(options));
}
