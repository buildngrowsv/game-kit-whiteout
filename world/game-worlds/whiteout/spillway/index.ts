import type { Scene, Texture, Object3D } from "three";
import { type Circle, finishes } from "./foundry";
import { hydro } from "./hydro";
import { motorPool } from "./traffic";
import { cableway } from "./cableway";
import { settlements } from "./town";

export { ploughPose, trafficAt } from "./traffic";

export type SpillwayFrame = {
  x: number; z: number; time: number; tramTime: number; plough: number;
  crew: boolean; delivered: boolean; slide: boolean;
  passBy?: string; relay?: boolean; returned?: boolean; patrol?: number;
};

export function createSpillway(scene: Scene, sluice?: Texture,snowLine=12,cargo?:Object3D) {
  const materials = finishes(sluice);
  const colliders: Circle[] = [];
  const tunnel = hydro(scene, materials, colliders);
  const traffic = motorPool(scene, materials,snowLine);
  const tram = cableway(scene, materials, colliders);
  const village = settlements(scene, materials, colliders, cargo);
  return {
    colliders,
    update(frame: SpillwayFrame) {
      const { x,z,time,slide,plough,tramTime }=frame;
      tunnel(x,z,time);
      traffic(x,z,time,slide,plough,frame.passBy==="legacy");
      tram(tramTime,time,x,z);
      village(frame);
    },
  };
}
