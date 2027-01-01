"use client";

import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, SRGBColorSpace, WebGLRenderer } from "three";
import type { WorldLaunch, WorldManifest } from "../contract";
import type { WorldCanvas } from "./metrics";
import { FrameBudget } from "./quality";

/** Retain sibling controls and the embedding element's styles on mount and teardown. */
export function createViewport(root: HTMLElement, manifest: WorldManifest, locale: WorldLaunch["locale"]) {
  const document = root.ownerDocument, view = document.defaultView;
  if (!view) throw new DOMException("World needs a window", "InvalidStateError");
  const budget = new FrameBudget(view, root.dataset.worldQuality);
  const stage = document.createElement("div");
  stage.dataset.worldStage = manifest.id;
  stage.lang = locale;
  stage.dir = locale === "ar" ? "rtl" : "ltr";
  stage.style.cssText = "position:relative;isolation:isolate;overflow:hidden;width:100%;height:100%;";
  const canvas: WorldCanvas = document.createElement("canvas");
  canvas.dataset.world = manifest.id;
  canvas.dataset.worldQuality = root.dataset.worldQuality ?? "auto";
  canvas.setAttribute("aria-label", manifest.title[locale]);
  canvas.tabIndex = 0;
  canvas.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;user-select:none;outline-offset:-3px;";
  const hud = document.createElement("div");
  hud.dataset.worldHud = manifest.id;
  hud.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  stage.appendChild(canvas);
  stage.appendChild(hud);

  // Coverage is resolved from the HDR target. Multisampling the final
  // full-screen triangle costs memory without improving geometry edges.
  const context = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: true,
    stencil: false, preserveDrawingBuffer: false, powerPreference: "default",
  });
  if (!context) throw new DOMException("WebGL2 unavailable", "NotSupportedError");
  const renderer = new WebGLRenderer({ canvas, context, alpha: false });
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error("World shader failed", {
      cause: {
        program: gl.getProgramInfoLog(program),
        vertex: gl.getShaderInfoLog(vertex),
        fragment: gl.getShaderInfoLog(fragment),
      },
    });
  };
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Include shadow and reflection passes in the same per-display-frame counters.
  renderer.info.autoReset = false;
  const camera = new PerspectiveCamera(55, 1, 0.08, 2000);
  const maxEdge = Math.min(renderer.capabilities.maxTextureSize,
    context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number);
  root.appendChild(stage);
  let width = 0, height = 0, ratio = 0;

  function resize(force = false) {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w < 2 || h < 2) return null;
    const scale = budget.ratio(w, h, view!.devicePixelRatio, maxEdge);
    if (!force && w === width && h === height && scale === ratio) return false;
    width = w;
    height = h;
    ratio = scale;
    renderer.setDrawingBufferSize(width, height, ratio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    return { width, height, ratio };
  }

  function dispose() {
    delete canvas.worldStats;
    delete canvas.worldResources;
    stage.remove();
    renderer.dispose();
    if (!context!.isContextLost()) renderer.forceContextLoss();
  }
  return { view, stage, canvas, hud, renderer, camera, budget, resize, dispose };
}
