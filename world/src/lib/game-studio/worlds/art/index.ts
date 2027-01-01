"use client";

import type { WorldContext } from "../contract";
import { powerOptics } from "./lamps";
import { loadHero, type ArtHero } from "./loader";
import { rimaPose, rescuePose, type RimaPose, type RescuePose } from "./rig";

export { inspectHero, HERO_BYTES, type HeroInfo } from "./inspect";
export { rigs, type HeroKey, type RimaPose, type RescuePose } from "./rig";

export type RimaHero = ArtHero<"rima", RimaPose>;
export type RescueHero = ArtHero<"rescue", RescuePose>;

type Context = Pick<WorldContext, "signal" | "asset">;
export function loadRima(context: Context): Promise<RimaHero> {
  return loadHero<"rima", RimaPose>(context, "rima", rimaPose);
}

const unit = (value: number) => Math.max(0, Math.min(1, value));

export function loadRescue(context: Context): Promise<RescueHero> {
  return loadHero<"rescue", RescuePose>(context, "rescue", (pose, write, lamps) => {
    rescuePose(pose, write);
    powerOptics(lamps,unit(pose.lights ?? 1),unit(pose.brake ?? 0),pose.time ?? 0);
  });
}

export { outfitRima } from "./outfit";
