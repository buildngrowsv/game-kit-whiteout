// @genflick-pure
"use client";

import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { KitConfig, KitCopy, KitEvent, KitLocale, KitSetting } from "../kits/contract";

/** A world.json file is data. Reading a project must never evaluate its entry point. */
export interface WorldManifest {
  id: string;
  version: string;
  title: KitCopy;
  settings: KitSetting[];
  assets: WorldAsset[];
}

/** Stable key across revisions. Path is package-relative, including assets/. */
export interface WorldAsset {
  key: string;
  path: string;
  kind: "model" | "texture" | "animation" | "audio" | "data" | "image" | "font";
  source: string;
  license: string;
  elementId?: string;
  revision?: number;
}

export type WorldState = Record<string, unknown>;
export type WorldCue = { intensity?: number; position?: readonly [number, number, number]; stop?: boolean };

/** One mount, one clock, one renderer. Title owns input, scene contents and HUD.
 * The host owns the canvas, final render, suspension, save transport and cleanup. */
export interface WorldContext {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly hud: HTMLElement;
  readonly locale: KitLocale;
  readonly config: Readonly<KitConfig>;
  readonly seed: number;
  readonly resume: WorldState | null;
  readonly signal: AbortSignal;
  /** Resolve a declared asset key to its package URL. */
  asset(key: string): string;
  cue(key: string, options?: WorldCue): void;
  emit(event: KitEvent, detail?: WorldState): void;
  checkpoint(state: WorldState): void;
}

export interface WorldInstance {
  /** Exactly 1/60 second per tick. Frame zero begins at the supplied state. */
  step(seconds: number, tick: number): void;
  /** Interpolate only. The host renders the scene after this callback. */
  frame(alpha: number): void;
  resize?(width: number, height: number, pixelRatio: number): void;
  pause?(paused: boolean): void;
  snapshot(): WorldState;
  dispose(): void;
}

/** The default export of game-worlds/<id>/index.ts. */
export type CreateWorld = (context: WorldContext) => WorldInstance | Promise<WorldInstance>;

export interface WorldLaunch {
  root: HTMLElement;
  manifest: WorldManifest;
  create: CreateWorld;
  locale: KitLocale;
  seed: number;
  config?: KitConfig;
  resume?: WorldState;
  onEvent?(event: KitEvent, detail?: WorldState): void;
  onCheckpoint?(state: WorldState): void;
  signal?: AbortSignal;
}

export interface WorldPlayer {
  pause(paused: boolean): void;
  snapshot(): WorldState;
  dispose(): void;
}
