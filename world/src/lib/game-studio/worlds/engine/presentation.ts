"use client";

import { DirectionalLight, Light, PointLight, SpotLight } from "three";
import type { LightShadow, Scene, WebGLRenderer } from "three";
import type { WorldContext } from "../contract";
import { createAtmosphere, hasAtmosphere, type Atmosphere, type AtmosphereOptions } from "./atmosphere";
import { setStreamQuality } from "./streaming";
import type { FrameBudget, WorldQuality } from "./quality";
import { findCasters } from "./optics/contact";
import { installWetSurfaces } from "./optics/reflection";
import { createOptics } from "./optics/resolve";

type Observer = (quality: WorldQuality) => void;
const mounted = new WeakMap<WorldContext, Presentation>();

/** A title may provide all of its own lighting or opt into a single atmosphere.
 * The host applies the same quality to shadows, streamed detail and title effects. */
export function installAtmosphere(ctx: WorldContext, options?: AtmosphereOptions) {
  const presentation = mounted.get(ctx);
  if (!presentation) throw new DOMException("World is not mounted", "InvalidStateError");
  return presentation.light(options);
}

export function watchWorldQuality(ctx: WorldContext, observer: Observer) {
  const presentation = mounted.get(ctx);
  if (!presentation) throw new DOMException("World is not mounted", "InvalidStateError");
  return presentation.watch(observer);
}

function canReflect(renderer: WebGLRenderer) {
  return renderer.extensions.has("EXT_color_buffer_float") ||
    renderer.extensions.has("EXT_color_buffer_half_float");
}

/** Respect small authored maps. A tier switch must also release any texture
 * allocated at the old resolution, since resizing mapSize alone won't do it. */
function limitShadows(scene: Scene, budget: FrameBudget, sizes: WeakMap<LightShadow, [number, number]>,
  atmosphere?: Atmosphere) {
  scene.traverse(light => {
    if (light === atmosphere?.sun || !(light instanceof DirectionalLight ||
        light instanceof SpotLight || light instanceof PointLight)) return;
    const shadow = light.shadow;
    let saved = sizes.get(shadow);
    if (!saved) {
      saved = [shadow.mapSize.width, shadow.mapSize.height];
      sizes.set(shadow, saved);
    }
    // A point light allocates six faces.
    const limit = light instanceof PointLight ? budget.shadowSize / 2 : budget.shadowSize;
    const x = Math.min(saved[0], limit), y = Math.min(saved[1], limit);
    if (x === shadow.mapSize.width && y === shadow.mapSize.height) return;
    shadow.dispose();
    shadow.map = shadow.mapPass = null;
    if (limit > 0) shadow.mapSize.set(x, y);
    shadow.needsUpdate = true;
  });
}

export class Presentation {
  private readonly observers = new Set<Observer>();
  private readonly sizes = new WeakMap<LightShadow, [number, number]>();
  private air?: Atmosphere;
  private authoredShadows = true;
  private casters: ReturnType<typeof findCasters> = [];
  private wet?: ReturnType<typeof installWetSurfaces>;
  private optics?: ReturnType<typeof createOptics>;

  constructor(private ctx: WorldContext, private budget: FrameBudget) {
    mounted.set(ctx, this);
    setStreamQuality(ctx.scene, budget.quality);
  }

  prepare() {
    const { renderer } = this.ctx;
    if (this.optics || renderer.getContext().isContextLost() || !canReflect(renderer)) return;
    if (this.budget.quality === "low" && !this.casters.length) return;
    this.optics = createOptics();
    this.optics.compile(renderer, this.budget.quality);
  }

  light(options?: AtmosphereOptions) {
    if (this.air) return this.air;
    const { scene, renderer } = this.ctx;
    this.air = createAtmosphere(scene, {
      ...options, environment: options?.environment !== false && canReflect(renderer),
    });
    this.air.setQuality(this.budget.quality);
    return this.air;
  }

  watch(observer: Observer) {
    observer(this.budget.quality);
    this.observers.add(observer);
    return () => this.observers.delete(observer);
  }

  ready() {
    const { scene, renderer } = this.ctx;
    this.authoredShadows = renderer.shadowMap.enabled;
    this.casters = findCasters(scene);
    if (canReflect(renderer)) this.wet = installWetSurfaces(scene);
    if (!scene.background && !scene.environment && !hasAtmosphere(scene)) {
      let lit = false;
      scene.traverse(node => { if (node instanceof Light) lit = true; });
      if (!lit) this.light();
    }
    this.apply(false);
  }

  apply(notify = true) {
    const { renderer, scene } = this.ctx, { quality } = this.budget;
    if (quality === "low") this.releaseTargets();
    this.prepare();
    renderer.shadowMap.enabled = this.authoredShadows && this.budget.shadowSize > 0;
    renderer.shadowMap.needsUpdate = true;
    this.air?.setQuality(quality);
    setStreamQuality(scene, quality);
    if (notify) for (const observer of this.observers) observer(quality);
    limitShadows(scene, this.budget, this.sizes, this.air);
  }

  frame(seconds: number) {
    this.air?.update(this.ctx.camera, seconds);
  }

  render() {
    const { renderer, scene, camera } = this.ctx;
    if (this.optics) return this.optics.render(renderer, scene, camera, this.budget.quality, this.casters, this.wet?.count ?? 0);
    renderer.render(scene, camera);
    return { hdr: false, ambientOcclusion: false, contact: false, bloom: false, reflectionSteps: 0, wetSurfaces: 0, bytes: 0 };
  }

  releaseTargets() {
    this.optics?.dispose();
    this.optics = undefined;
  }

  dispose() {
    mounted.delete(this.ctx);
    this.releaseTargets();
    this.wet?.dispose();
    this.casters.length = 0;
    this.observers.clear();
    this.air?.dispose();
  }
}
