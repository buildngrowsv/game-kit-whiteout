import type { WorldCue, WorldLaunch } from "../contract";

// Silent by design. Keep the game events at their original call sites so a
// developer can compare a cue with the pose visible on the next frame.
export function createWorldAudio(_options: Pick<WorldLaunch, "manifest" | "root" | "locale" | "config"> &
  { camera: unknown; asset: unknown; signal: AbortSignal }) {
  type Event = { key: string; timeMs: number; intensity?: number; stop?: boolean };
  const recent: Event[] = [];
  let paused = false, count = 0;
  return {
    cue(key: string, options: WorldCue = {}) {
      if (paused) return;
      count++;
      if (recent.length === 32) recent.shift();
      recent.push({ key, timeMs: performance.now(), intensity: options.intensity, stop: options.stop });
    },
    frame() {},
    pause(value: boolean) { paused = value; },
    dispose() { recent.length = 0; },
    status() { return { silent: true, count, recent }; },
  };
}
