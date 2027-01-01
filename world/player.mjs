import create from "./game-worlds/whiteout/index.ts";
import manifest from "./game-worlds/whiteout/world.json";
import settings from "./settings.json";
import { isKitLocale } from "./src/lib/game-studio/kits/contract.ts";
import { runtimeCopy } from "./src/lib/game-studio/kits/runtime-copy.ts";
import { isWorldSeed, prepareWorldLaunch } from "./src/lib/game-studio/worlds/build/index.ts";
import { attachCheckpoint } from "./src/lib/game-studio/worlds/build/checkpoint.ts";
import { inspectWorld, mountWorld } from "./src/lib/game-studio/worlds/engine/index.ts";

const root = document.getElementById("world");
const query = new URLSearchParams(location.search);
const language = query.get("locale") || settings.locale;
const locale = isKitLocale(language) ? language : "en";
const seedText = query.get("seed");
const seed = seedText !== null && /^\d{1,10}$/.test(seedText) && isWorldSeed(Number(seedText))
  ? Number(seedText) : settings.seed;
const tier = query.get("quality");
if (["low", "balanced", "high"].includes(tier)) root.dataset.worldQuality = tier;
document.documentElement.lang = locale;
document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
document.title = manifest.title[locale];
root.dataset.worldLocale = locale;
root.dataset.worldSeed = String(seed);
const progress = root.querySelector("progress");
progress.setAttribute("aria-label", document.title);

const session = new AbortController();
const events = [];
const signal = session.signal;
window.addEventListener("pagehide", event => {
  if (!event.persisted) session.abort();
}, { signal });

try {
  const launch = prepareWorldLaunch({ root, create, manifest, seed, locale, config: settings.config, signal,
    onEvent(event, detail) {
      if (event === "ready") progress.remove();
      if (event === "error") console.error("Game event", detail?.code);
      if (events.length === 32) events.shift();
      events.push({ event, timeMs: performance.now(), tick: detail?.tick, code: detail?.code });
    },
  });
  // Fresh comparisons skip both reading and writing this history entry.
  if (query.get("fresh") !== "1") await attachCheckpoint(launch);
  const player = await mountWorld(launch);
  const canvas = root.querySelector("canvas[data-world]");
  canvas.focus({ preventScroll: true });

  const metrics = () => inspectWorld(canvas);
  const snapshot = () => player.snapshot();
  function sample() {
    return {
      id: manifest.id, seed, locale, config: { ...launch.config },
      timeMs: performance.now(), stats: metrics(), state: snapshot(), events: structuredClone(events),
    };
  }

  // Opt-in probes sample completed frames without simulating intermediate steps.
  async function record(seconds = 5, hz = 10) {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 30 || !Number.isInteger(hz) || hz < 1 || hz > 30) {
      throw new RangeError("Use up to 30 seconds and 1 to 30 samples per second");
    }
    const rows = [], start = performance.now();
    let last = -1;
    while (!signal.aborted && rows.length < 300 && performance.now() - start < seconds * 1000) {
      const s = metrics();
      if (s?.active && s.frames !== last) {
        last = s.frames;
        rows.push({
          ms: performance.now() - start, submittedAtMs: s.submittedAtMs, tick: s.tick,
          frame: s.frames, inputs: s.inputs, droppedTicks: s.droppedTicks, calls: s.drawCalls,
          quality: s.quality, camera: s.camera, cueCount: s.audio.count,
        });
      }
      await new Promise(resolve => setTimeout(resolve, 1000 / hz));
    }
    return rows;
  }
  window.study = Object.freeze({ sample, record, stats: metrics, snapshot, pause: value => player.pause(Boolean(value)) });
  signal.addEventListener("abort", () => { delete window.study; }, { once: true });
} catch (error) {
  if (!signal.aborted) {
    session.abort();
    const notice = document.createElement("p");
    notice.setAttribute("role", "alert");
    notice.textContent = runtimeCopy(locale).stopped;
    root.replaceChildren(notice);
    console.error(error);
  }
}
