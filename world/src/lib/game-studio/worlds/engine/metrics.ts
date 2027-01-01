"use client";

import { Vector3 } from "three";
import type { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { createWorldAudio } from "../audio";
import type { WorldClock } from "./clock";
import type { FrameBudget } from "./quality";
import { streamStats } from "./streaming";
import type { sceneResources } from "./streaming/resources";

class SampleWindow {
  private readonly data = new Float64Array(1800);
  private count = 0;

  append(value: number) {
    this.data[this.count++ % this.data.length] = value;
  }

  read() {
    const samples = Math.min(this.count, this.data.length);
    const sorted = this.data.slice(0, samples).sort();
    const at = (p: number) => samples ? sorted[Math.ceil(samples * p) - 1] : null;
    return { samples, p50: at(0.50), p95: at(0.95), p99: at(0.99), max: at(1) };
  }
}

export type PauseReason = "page" | "hidden" | "offscreen" | "size" | "manual" | "context" | "error";
export class FrameMetrics {
  readonly pausedBy = new Set<PauseReason>();
  private readonly framesMs = new SampleWindow();
  private readonly cpuMs = new SampleWindow();
  private readonly calls = new SampleWindow();
  private readonly started: number;
  private firstFrame: number | null = null;
  private firstSubmit: number | null = null;
  private submittedAtMs: number | null = null;
  private alpha: number | null = null;
  frames = 0;
  stalls = 0;
  contextLosses = 0;
  contextRestores = 0;
  inputs = 0;
  pausedInputs = 0;
  checkpoints = 0;
  maxTextures = 0;
  maxGeometries = 0;
  effects = { hdr: false, ambientOcclusion: false, contact: false, bloom: false, reflectionSteps: 0, wetSurfaces: 0, bytes: 0 };

  constructor(started: number) {
    this.started = started;
  }

  submit(now: number, interval: number, cpu: number, renderer: WebGLRenderer, alpha: number) {
    this.submittedAtMs = now;
    this.alpha = alpha;
    if (this.firstFrame === null) {
      this.firstFrame = now - this.started;
      this.firstSubmit = cpu;
    }
    this.frames++;
    if (interval > 0) this.framesMs.append(interval);
    if (interval > 100) this.stalls++;
    this.cpuMs.append(cpu);
    const { render, memory } = renderer.info;
    this.calls.append(render.calls);
    this.maxTextures = Math.max(this.maxTextures, memory.textures);
    this.maxGeometries = Math.max(this.maxGeometries, memory.geometries);
  }

  inspect(id: string, scene: Scene, camera: PerspectiveCamera, renderer: WebGLRenderer, clock: WorldClock,
    budget: FrameBudget, audio: ReturnType<typeof createWorldAudio>) {
    const { memory, render, programs } = renderer.info;
    return {
      id, tick: clock.tick, frames: this.frames, active: this.frames > 0 && !this.pausedBy.size,
      paused: this.pausedBy.size > 0, pauseReasons: [...this.pausedBy],
      // Timestamp and fractional tick belong to the same completed submission.
      submittedAtMs: this.submittedAtMs, alpha: this.alpha,
      firstFrameMs: this.firstFrame, firstSubmitMs: this.firstSubmit,
      camera: {
        position: camera.getWorldPosition(new Vector3()).toArray(),
        direction: camera.getWorldDirection(new Vector3()).toArray(), fov: camera.fov,
      },
      width: renderer.domElement.width, height: renderer.domElement.height,
      pixelRatio: renderer.getPixelRatio(), quality: budget.quality, qualityReason: budget.reason,
      qualityChanges: budget.changes, shadows: renderer.shadowMap.enabled,
      effects: { ...this.effects },
      drawCalls: render.calls, drawCallsWindow: this.calls.read(),
      triangles: render.triangles, points: render.points, lines: render.lines,
      geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? null,
      peakGeometries: this.maxGeometries, peakTextures: this.maxTextures, streams: streamStats(scene),
      frameMs: this.framesMs.read(), cpuMs: this.cpuMs.read(), stalls: this.stalls,
      droppedTicks: clock.droppedTicks, contextLosses: this.contextLosses, contextRestores: this.contextRestores,
      // Count discrete canvas inputs. Only the title knows whether a gameplay action succeeded.
      inputs: this.inputs, pausedInputs: this.pausedInputs, checkpoints: this.checkpoints,
      audio: structuredClone(audio.status()),
    };
  }
}

export type WorldStats = ReturnType<FrameMetrics["inspect"]>;
export type WorldCanvas = HTMLCanvasElement & {
  worldStats?: () => WorldStats;
  worldResources?: () => ReturnType<typeof sceneResources>;
};
export function inspectWorld(canvas: HTMLCanvasElement) {
  return (canvas as WorldCanvas).worldStats?.() ?? null;
}
