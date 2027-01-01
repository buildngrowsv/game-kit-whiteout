"use client";

import { Matrix4, Quaternion, Vector3 } from "three";
import type { PerspectiveCamera } from "three";

type Point = Pick<Vector3, "x" | "y" | "z">;
export type CameraTuning = {
  /** Half lives in seconds. Zero follows the title's pose exactly. */
  follow?: number;
  turn?: number;
  /** Optionally shorten the camera arm against the title's collision world.
   * Called after interpolation so the displayed frame also clears a corner. */
  constrain?: (eye: Vector3, subject: Readonly<Vector3>) => void;
};

function weight(seconds: number, halfLife = 0) {
  return halfLife > 0 ? 1 - Math.pow(0.5, Math.max(0, seconds) / halfLife) : 1;
}

/** Use step at the simulation rate and frame at the display rate. No sampling
 * from the camera's previous display pose, even on high-refresh panels. */
export function createCameraRig(camera: PerspectiveCamera, tuning: CameraTuning = {}) {
  const previous = new Vector3(), eye = new Vector3(), desired = new Vector3();
  const previousTarget = new Vector3(), target = new Vector3(), subject = new Vector3();
  const from = new Quaternion(), to = new Quaternion(), rotation = new Matrix4();
  const aim = new Quaternion();
  let initialized = false;

  function snap(position: Point, lookTarget: Point) {
    previous.copy(eye.copy(position));
    previousTarget.copy(target.copy(lookTarget));
    from.copy(to.setFromRotationMatrix(rotation.lookAt(eye, target, camera.up)));
    initialized = true;
    frame(1);
  }

  function step(position: Point, lookTarget: Point, seconds: number) {
    if (!initialized) return snap(position, lookTarget);
    previous.copy(eye);
    previousTarget.copy(target);
    from.copy(to);
    desired.copy(position);
    eye.lerp(desired, weight(seconds, tuning.follow));
    target.copy(lookTarget);
    aim.setFromRotationMatrix(rotation.lookAt(eye, target, camera.up));
    to.slerp(aim, weight(seconds, tuning.turn));
  }

  function frame(alpha: number) {
    if (!initialized) return;
    const t = Math.min(1, Math.max(0, alpha));
    camera.position.lerpVectors(previous, eye, t);
    camera.quaternion.slerpQuaternions(from, to, t);
    if (tuning.constrain) {
      subject.lerpVectors(previousTarget, target, t);
      tuning.constrain(camera.position, subject);
    }
  }
  return { snap, step, frame };
}
