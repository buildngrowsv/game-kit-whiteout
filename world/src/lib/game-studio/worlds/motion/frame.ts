// @genflick-pure
"use client";

import { Quaternion, Vector3, type Object3D } from "three";

/**
 * A rigid, metre-scale attachment shared by riders, ropes and planted soles.
 * Advance exactly once, before stepping any riders. Use reset on load/teleport.
 * Point velocities are finite differences of the same local point over the
 * simulation tick. This includes rotation without angular wrap or Euler rates.
 */
export class MotionFrame {
  readonly position = new Vector3();
  readonly rotation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly previousPosition = new Vector3();
  private readonly previousRotation = new Quaternion();
  private readonly previousInverse = new Quaternion();
  private readonly scratch = new Vector3();
  private readonly sampledPosition = new Vector3();
  private readonly sampledRotation = new Quaternion();
  private seconds = 0;

  private remember() {
    this.previousPosition.copy(this.position);
    this.previousRotation.copy(this.rotation);
    this.previousInverse.copy(this.inverse);
  }

  reset(position: Vector3, rotation: Quaternion): this {
    this.position.copy(position);
    this.rotation.copy(rotation).normalize();
    this.inverse.copy(this.rotation).conjugate();
    this.remember();
    this.seconds = 0;
    return this;
  }

  advance(position: Vector3, rotation: Quaternion, seconds: number): this {
    if (!(seconds > 0 && Number.isFinite(seconds))) return this.reset(position, rotation);
    this.remember();
    this.position.copy(position);
    this.rotation.copy(rotation).normalize();
    this.inverse.copy(this.rotation).conjugate();
    this.seconds = seconds;
    return this;
  }

  private sample(node: Object3D) {
    node.updateWorldMatrix(true, false);
    node.matrixWorld.decompose(this.sampledPosition, this.sampledRotation, this.scratch);
  }

  resetFrom(node: Object3D): this {
    this.sample(node);
    return this.reset(this.sampledPosition, this.sampledRotation);
  }

  advanceFrom(node: Object3D, seconds: number): this {
    this.sample(node);
    return this.advance(this.sampledPosition, this.sampledRotation, seconds);
  }

  toWorld(local: Vector3, out = new Vector3()): Vector3 {
    return out.copy(local).applyQuaternion(this.rotation).add(this.position);
  }

  toLocal(world: Vector3, out = new Vector3()): Vector3 {
    return out.copy(world).sub(this.position).applyQuaternion(this.inverse);
  }

  previousWorld(local: Vector3, out = new Vector3()): Vector3 {
    return out.copy(local).applyQuaternion(this.previousRotation).add(this.previousPosition);
  }

  /** Carry last tick's world coordinates to this tick, without accumulating motion twice. */
  carry(previousWorld: Vector3, out = new Vector3()): Vector3 {
    out.copy(previousWorld).sub(this.previousPosition).applyQuaternion(this.previousInverse);
    return this.toWorld(out, out);
  }

  /** Rotate a world direction the same way as a point carried between ticks. */
  carryDirection(direction: Vector3, out = new Vector3()): Vector3 {
    return out.copy(direction).applyQuaternion(this.previousInverse).applyQuaternion(this.rotation);
  }

  velocityAt(world: Vector3, out = new Vector3()): Vector3 {
    if (!this.seconds) return out.set(0, 0, 0);
    const before = this.previousWorld(this.toLocal(world, this.scratch), this.scratch);
    return out.subVectors(world, before).multiplyScalar(1 / this.seconds);
  }

  /** For visual attachments only. Same local point, interpolated rigid transformation. */
  interpolate(local: Vector3, alpha: number, out = new Vector3()): Vector3 {
    const t = Math.min(1, Math.max(0, alpha));
    this.sampledRotation.slerpQuaternions(this.previousRotation, this.rotation, t);
    this.scratch.lerpVectors(this.previousPosition, this.position, t);
    return out.copy(local).applyQuaternion(this.sampledRotation).add(this.scratch);
  }
}

export interface MotionAnchor {
  /** Coordinates relative to the frame, or world coordinates for a static anchor. */
  local: Vector3;
  frame?: MotionFrame;
}

export function anchorPoint(anchor: MotionAnchor, out = new Vector3()): Vector3 {
  return anchor.frame ? anchor.frame.toWorld(anchor.local, out) : out.copy(anchor.local);
}
