import type { Scene, Texture } from "three";
import { naturalFeatures, plantHighcountry } from "./forest";
import { makeGeology } from "./geology";
import { surveyMountains } from "./survey";
import { addTailrace } from "./tailrace";

export { isFrozenLake, sampleGround } from "./relief";
export { naturalColliders } from "./forest";
export { loadHighcountryCell } from "./understory";

export function createHighcountry(scene: Scene, snowLine: number, cirque: Texture) {
  const feet = naturalFeatures().map(entry => ({...entry}));
  const { material, stone, clock } = makeGeology(snowLine, feet, cirque);
  const mountains = surveyMountains(scene, material, feet);
  addTailrace(scene, clock, material.mineralMap);
  const forest = plantHighcountry(scene, snowLine, clock, stone, feet, cirque, material.mineralMap);
  let detail = 1;
  return {
    setQuality(tier: "high" | "balanced" | "low") {
      detail = tier === "high" ? 1 : tier === "balanced" ? .78 : .57;
    },
    update(x: number, z: number, time: number) {
      clock.value = time;
      const moved = mountains(x, z, detail);
      forest(x, z, detail, moved);
    },
  };
}
