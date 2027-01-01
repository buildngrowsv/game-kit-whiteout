"use client";

import { bindPlayerFocus } from "../../../ui/player-surface";
import type { KitEvent } from "../../kits/contract";
import { runtimeCopy } from "../../kits/runtime-copy";
import type { createWorldAudio } from "../audio";
import type { WorldContext, WorldInstance, WorldPlayer, WorldState } from "../contract";
import { WorldClock } from "./clock";
import { CONTROL_RESET } from "./controls";
import type { FrameMetrics, PauseReason } from "./metrics";
import { releaseSceneGPU } from "./recovery";
import type { Presentation } from "./presentation";
import { sceneResources } from "./streaming/resources";
import type { createViewport } from "./viewport";

export function startSession(
  viewport: ReturnType<typeof createViewport>, ctx: WorldContext, metrics: FrameMetrics,
  presentation: Presentation, sound: ReturnType<typeof createWorldAudio>,
  emit: (event: KitEvent, detail?: WorldState) => void, dispose: WorldPlayer["dispose"],
) {
  const { view, stage, canvas, camera, renderer, budget } = viewport;
  const { signal, scene } = ctx;
  const clock = new WorldClock();
  const reasons = metrics.pausedBy;
  const document = canvas.ownerDocument;
  let request: number | null = null;
  let instance: WorldInstance | undefined;
  let started = false;
  let previousCost = 0;
  let preparing = true;

  function running() {
    return started && !signal.aborted && reasons.size === 0;
  }

  function schedule() {
    if (request === null && running()) request = view.requestAnimationFrame(frame);
  }

  function cancel() {
    if (request !== null) view.cancelAnimationFrame(request);
    request = null;
    clock.suspend();
    previousCost = 0;
    budget.reset();
  }

  function fault(error: unknown) {
    if (signal.aborted || reasons.has("error")) return;
    reasons.add("error");
    canvas.dataset.worldPaused = "true";
    cancel();
    globalThis.reportError?.(new Error("World frame failed", { cause: error }));
    const message = document.createElement("div");
    message.role = "alert";
    message.style.cssText = "position:absolute;inset:0;display:grid;place-items:center;padding:2rem;background:#101522ee;color:#fff;text-align:center";
    message.textContent = runtimeCopy(ctx.locale).stopped;
    stage.appendChild(message);
    emit("error", { code: "world_frame", tick: clock.tick });
    sound.pause(true);
  }

  function pause(reason: PauseReason, enabled: boolean) {
    if (signal.aborted || reasons.has(reason) === enabled) return;
    const before = reasons.size > 0;
    if (enabled) reasons.add(reason);
    else reasons.delete(reason);
    const paused = reasons.size > 0;
    if (before === paused) return;
    canvas.dataset.worldPaused = String(paused);
    if (paused) {
      cancel();
      canvas.dispatchEvent(new view.Event(CONTROL_RESET));
    }
    try {
      sound.pause(paused);
      if (started) {
        instance?.pause?.(paused);
        emit(paused ? "pause" : "resume", { reason, tick: clock.tick });
      }
      schedule();
    } catch (error) {
      fault(error);
    }
  }

  function resize(force = false, restoring = false) {
    if (signal.aborted || (reasons.has("context") && !restoring)) return;
    const size = viewport.resize(force);
    if (size) instance?.resize?.(size.width, size.height, size.ratio);
    pause("size", size === null);
    // A drawing-buffer resize clears the canvas. Preserve the last pose on a
    // manual pause without advancing the simulation or resuming title audio.
    if (size && metrics.frames && reasons.has("manual") && !reasons.has("hidden") && !reasons.has("error")) {
      renderer.info.reset();
      metrics.effects = presentation.render();
    }
  }

  function resized() {
    try { resize(); } catch (error) { fault(error); }
  }

  function step(seconds: number, tick: number) {
    instance!.step(seconds, tick);
  }

  function frame(now: number) {
    request = null;
    if (!running()) return;
    const start = view.performance.now();
    try {
      renderer.info.reset();
      const alpha = clock.advance(now, step);
      if (!running()) return;
      // Reallocate before drawing, never clear a freshly submitted frame.
      if (budget.observe(clock.intervalMs, previousCost, canvas.dataset.worldQuality)) {
        presentation.apply();
        resize();
        if (!running()) return;
      }
      instance!.frame(alpha);
      if (!running()) return;
      presentation.frame(clock.displaySeconds);
      sound.frame();
      metrics.effects = presentation.render();
      if (!running() || renderer.getContext().isContextLost()) return;
      const end = view.performance.now();
      previousCost = end - start;
      metrics.submit(end, clock.intervalMs, previousCost, renderer, alpha);
      if (preparing) {
        clock.beginPlay(end);
        preparing = false;
        previousCost = 0;
      }
      if (metrics.frames === 1) emit("ready", { tick: clock.tick });
      schedule();
    } catch (error) {
      fault(error);
    }
  }

  function attach(game: WorldInstance) {
    instance = game;
    presentation.ready();
    resize(true);
    started = true;
    if (reasons.size) {
      game.pause?.(true);
      emit("pause", { reason: [...reasons][0], tick: clock.tick });
    }
    schedule();
  }

  function observe() {
    const events = { signal };
    canvas.worldResources = () => sceneResources(scene, renderer);
    canvas.worldStats = () => metrics.inspect(canvas.dataset.world!, scene, camera, renderer, clock, budget, sound);
    // WebGLRenderer installs its restore listener first. Keep the same scene,
    // accepted inputs, tick and CPU resources while Three recreates its GL state.
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      metrics.contextLosses++;
      pause("context", true);
      preparing = true;
      presentation.releaseTargets();
      releaseSceneGPU(scene, renderer);
    }, events);
    canvas.addEventListener("webglcontextrestored", () => {
      if (!reasons.has("context")) return;
      metrics.contextRestores++;
      try {
        renderer.resetState();
        if (started) presentation.apply(false);
        resize(true, true);
        pause("context", false);
      } catch (error) {
        fault(error);
      }
    }, events);
    const visibility = () => pause("hidden", document.hidden);
    document.addEventListener("visibilitychange", visibility, events);
    view.addEventListener("pagehide", () => pause("page", true), events);
    view.addEventListener("pageshow", () => pause("page", false), events);
    view.addEventListener("resize", resized, events);
    const size = new view.ResizeObserver(resized);
    const visibilityObserver = new view.IntersectionObserver(entries => {
      if (entries.length) pause("offscreen", !entries[entries.length - 1].isIntersecting);
    });
    signal.addEventListener("abort", () => {
      cancel();
      instance = undefined;
      size.disconnect();
      visibilityObserver.disconnect();
    }, { once: true });
    const input = () => {
      metrics.inputs++;
      if (reasons.size) metrics.pausedInputs++;
    };
    bindPlayerFocus(canvas, signal, input);
    canvas.dataset.worldPaused = "false";
    size.observe(stage);
    visibilityObserver.observe(stage);
    visibility();
    resize();
  }

  const player: WorldPlayer = {
    pause(value) { pause("manual", value); },
    snapshot() {
      if (!instance || signal.aborted) throw new DOMException("No active world", "InvalidStateError");
      return structuredClone(instance.snapshot());
    },
    dispose,
  };
  return { observe, attach, player };
}
