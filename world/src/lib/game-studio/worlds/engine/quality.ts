"use client";

export type WorldQuality = "high" | "balanced" | "low";
const tiers: readonly WorldQuality[] = ["low", "balanced", "high"];
const renderBudget = {
  high: { pixels: 2560 * 1440, maxRatio: 2, scale: 1, shadow: 2048 },
  balanced: { pixels: 1600 * 900, maxRatio: 1.5, scale: 0.85, shadow: 1024 },
  low: { pixels: 1104 * 621, maxRatio: 1.25, scale: 0.66, shadow: 0 },
};

export function shadowSizeFor(tier: WorldQuality) {
  return renderBudget[tier].shadow;
}

function requested(value: string | undefined) {
  return tiers.find(tier => tier === value);
}

/** Evaluate display cadence over disjoint windows. A single shader compilation
 * hitch is a stall for telemetry, but is not enough to lower quality. */
export class FrameBudget {
  quality: WorldQuality;
  reason: string;
  private override?: WorldQuality;
  private initial: WorldQuality;
  private samples = 0;
  private late = 0;
  private costly = 0;
  private total = 0;
  private good = 0;
  private slow = 0;
  changes = 0;

  constructor(view: Window, preference?: string) {
    const hardware = view.navigator as Navigator & { deviceMemory?: number };
    const cores = hardware.hardwareConcurrency || 8;
    const memory = hardware.deviceMemory || 8;
    this.initial = cores <= 2 || memory <= 2 ? "low" :
      cores <= 4 || memory <= 4 || view.matchMedia("(pointer:coarse)").matches ? "balanced" : "high";
    this.override = requested(preference);
    this.quality = this.override ?? this.initial;
    this.reason = this.override ? "override" : "device";
  }

  ratio(width: number, height: number, dpr: number, maxEdge: number) {
    const { pixels, maxRatio, scale } = renderBudget[this.quality];
    return Math.min(Math.min(maxRatio, (dpr || 1) * scale), Math.sqrt(pixels / (width * height)),
      Math.min(maxEdge, 4096) / Math.max(width, height));
  }

  get shadowSize() {
    return shadowSizeFor(this.quality);
  }

  private change(quality: WorldQuality, reason: string) {
    this.reason = reason;
    this.reset();
    if (quality === this.quality) return false;
    this.quality = quality;
    this.changes++;
    return true;
  }

  reset() {
    this.samples = this.total = this.late = this.costly = this.good = this.slow = 0;
  }

  observe(interval: number, cpu: number, preference?: string) {
    const choice = requested(preference);
    if (choice !== this.override) {
      this.override = choice;
      return this.change(choice ?? this.initial, choice ? "override" : "device");
    }
    if (choice || interval <= 0) return false;
    this.samples++;
    this.total += interval;
    if (interval > 20) this.late++;
    if (cpu > 13) this.costly++;
    if (this.total < 1000 && this.samples < 120) return false;
    const late = this.late / this.samples, costly = this.costly / this.samples;
    this.good = late <= 0.035 && costly <= 0.05 ? this.good + 1 : 0;
    this.slow = late >= 0.14 || costly >= 0.4 ? this.slow + 1 : 0;
    const severe = (late > 0.65 || costly > 0.85) && this.samples >= 5;
    this.samples = this.total = this.late = this.costly = 0;
    const index = tiers.indexOf(this.quality);
    if (index > 0 && (this.slow >= 2 || severe)) {
      return this.change(tiers[index - 1], late >= 0.14 ? "frame-time" : "submit-time");
    }
    if (index < tiers.indexOf(this.initial) && this.good >= 10) {
      return this.change(tiers[index + 1], "recovered");
    }
    return false;
  }
}
