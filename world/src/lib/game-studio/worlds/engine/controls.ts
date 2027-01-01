"use client";

import { bindPlayerDrag } from "../../../ui/player-surface";
import type { WorldContext } from "../contract";

export const CONTROL_RESET = "worldcontrolreset";

export interface ControlOptions {
  /** Only these KeyboardEvent.code values are owned by the canvas. */
  keys: readonly string[];
  /** Optional normalised gamepad input. Index must have been chosen by the player. */
  gamepad?: number;
  deadZone?: number;
}

/** A title can use this adapter or attach its own listeners to the same canvas.
 * No window-wide key capture, pointer lock or interception of HUD buttons. */
export function createWorldControls(ctx: WorldContext, options: ControlOptions) {
  const { canvas, signal } = ctx;
  const view = canvas.ownerDocument.defaultView;
  const keys = new Set(options.keys), held = new Set<string>(), edges = new Set<string>();
  const listeners = new AbortController();
  const events = { signal: listeners.signal };
  const zone = Math.max(0, Math.min(0.95, options.deadZone ?? 0.16));
  let dx = 0, dy = 0;
  const release = bindPlayerDrag(canvas, listeners.signal,
    () => canvas.dataset.worldPaused !== "true",
    (x, y) => { dx += x; dy += y; },
  );
  function reset() {
    held.clear();
    edges.clear();
    release();
    dx = dy = 0;
  }
  function dispose() {
    listeners.abort();
    signal.removeEventListener("abort", dispose);
    reset();
  }
  canvas.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        !keys.has(event.code) || canvas.dataset.worldPaused === "true") return;
    event.preventDefault();
    if (!held.has(event.code) && !event.repeat) edges.add(event.code);
    if (!event.repeat) held.add(event.code);
  }, events);
  canvas.addEventListener("keyup", event => held.delete(event.code), events);
  canvas.addEventListener("blur", reset, events);
  canvas.addEventListener(CONTROL_RESET, reset, events);
  view?.addEventListener("blur", reset, events);
  if (signal.aborted) dispose();
  else signal.addEventListener("abort", dispose, { once: true });

  function pad() {
    if (options.gamepad === undefined || listeners.signal.aborted || canvas.dataset.worldPaused === "true" ||
        canvas.ownerDocument.activeElement !== canvas) return;
    // Sandboxed embeds may disable gamepad access by permissions policy.
    try {
      return view?.navigator.getGamepads?.()[options.gamepad] ?? undefined;
    } catch {
      return undefined;
    }
  }

  return {
    down: (code: string) => held.has(code),
    pressed: (code: string) => edges.delete(code),
    drag() {
      const delta = { x: dx, y: dy };
      dx = dy = 0;
      return delta;
    },
    stick(which: "left" | "right" = "left") {
      const axes = pad()?.axes, index = which === "left" ? 0 : 2;
      const horizontal = axes?.[index] ?? 0, vertical = axes?.[index + 1] ?? 0;
      const length = Math.hypot(horizontal, vertical);
      const factor = length <= zone ? 0 : (Math.min(1, length) - zone) / (length * (1 - zone));
      return { x: horizontal * factor, y: vertical * factor };
    },
    button: (index: number) => pad()?.buttons[index]?.pressed ?? false,
    reset, dispose,
  };
}
