// @genflick-pure
"use client";

import { Euler, Vector3 } from "three";
import type { GroundProbe } from "./terrain";
import { TreadMarks } from "./vehicle-tracks";
import { CarWheel, type TyreSurface } from "./vehicle-wheel";
export { CarWheel, type TyreSurface } from "./vehicle-wheel";
export type { TyreTrack } from "./vehicle-tracks";

/** Signed throttle and steer in [-1,1]. Positive steer turns right. Brake is [0,1]. */
export type CarInput = { throttle?: number; steer?: number; brake?: number; handbrake?: boolean };
export type CarOptions = {
  tyres?: "winter" | "studs";
  surfaces?: Readonly<Record<string, TyreSurface>>;
  mass?: number;
  /** Height of the loaded centre of mass above the road in metres. */
  centreHeight?: number;
  /** Body-local struts use travel. A yaw-only root with a separate sprung
   * body uses vertical knuckles and hubOffset, including the road grade. */
  suspensionAxis?: "body" | "vertical";
  wheelbase?: number;
  frontZ?: number;
  track?: number;
  radius?: number;
  acceleration?: number;
  maxSpeed?: number;
  /** Recent precise marks, saved with the car. Defaults to 48 for a portable slot. */
  trackLimit?: number;
};

const gravity = 9.81;
const vertical = new Vector3(0, 1, 0);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const bounded = (n: number | undefined, fallback: number, lo: number, hi: number) =>
  n !== undefined && Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
const finite = (x: unknown, max: number): x is number => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= max;
const triple = (p: unknown, max: number): p is [number, number, number] =>
  Array.isArray(p) && p.length === 3 && finite(p[0], max) && finite(p[1], max) && finite(p[2], max);
function wheelValues(p: unknown, min: number, max: number): p is number[] {
  if (!Array.isArray(p) || p.length !== 4) return false;
  for (const v of p) if (!finite(v, max) || v < min) return false;
  return true;
}

/**
 * Ground-origin body, Y up and -Z forward. Integrate once per host step.
 * Presentation reads pitch/yaw/roll in YXZ order and each wheel's suspension.
 * A title can resolve chassis obstacles in the projection phase of step().
 */
export class FourWheelCar {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly wheels: readonly CarWheel[];
  yaw = 0;
  pitch = 0;
  roll = 0;
  yawRate = 0;
  steer = 0;
  distance = 0;
  private pitchRate = 0;
  private rollRate = 0;
  private readonly marks: TreadMarks;
  private readonly wheelbase: number;
  private readonly track: number;
  private readonly radius: number;
  private readonly centreZ: number;
  private readonly centreHeight: number;
  private readonly cornerMass: number;
  private readonly acceleration: number;
  private readonly maxSpeed: number;
  private readonly rotation = new Euler(0, 0, 0, "YXZ");
  private readonly up = new Vector3();
  private readonly side = new Vector3();
  private readonly aft = new Vector3();
  private readonly velocityAtPatch = new Vector3();
  private readonly roadRate = [0, 0, 0, 0];
  private readonly force = new Vector3();
  private readonly previous = new Vector3();

  constructor(private readonly ground: GroundProbe, private readonly options: CarOptions = {}) {
    this.wheelbase = bounded(options.wheelbase, 2.4, 1, 8);
    this.track = bounded(options.track, 1.44, 0.8, 4);
    this.centreHeight = bounded(options.centreHeight, 0.58, 0.16, 0.58 * this.track);
    this.radius = bounded(options.radius, 0.32, 0.12, 1.4);
    this.cornerMass = bounded(options.mass, 1120, 200, 24000) / 4;
    this.acceleration = bounded(options.acceleration, 6.5, 0, 30);
    this.maxSpeed = bounded(options.maxSpeed, 39, 2, 80);
    const front = bounded(options.frontZ, -this.wheelbase / 2, -this.wheelbase, 0);
    this.centreZ = front + this.wheelbase / 2;
    this.wheels = [0, 1, 2, 3].map(i =>
      new CarWheel(i, (i % 2 ? 0.5 : -0.5) * this.track, i < 2 ? front : front + this.wheelbase));
    this.marks = new TreadMarks(ground, Math.floor(bounded(options.trackLimit, 48, 0, 2048)));
  }

  get speed() { return -Math.sin(this.yaw) * this.velocity.x - Math.cos(this.yaw) * this.velocity.z; }
  get grounded() { return this.wheels.some(w => w.contact); }
  get grip() {
    let sum = 0, count = 0;
    for (const w of this.wheels) if (w.contact) { sum += w.grip; count++; }
    return count ? sum / count : 0;
  }
  get tracks() { return this.marks.tracks; }
  get stamps() { return this.marks.stamps; }

  /** Recovery keeps the old tyre marks, but never draws a stripe from the wreck. */
  reset(position: Vector3, yaw = 0, speed = 0) {
    this.position.copy(position);
    this.yaw = yaw;
    this.pitchRate = this.rollRate = this.yawRate = this.steer = this.distance = 0;
    const n = this.ground(position.x, position.z, position.y + 0.5)?.normal;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    this.pitch = n ? clamp(Math.atan2(s * n.x + c * n.z, n.y), -0.7, 0.7) : 0;
    this.roll = n ? -Math.asin(clamp(c * n.x - s * n.z, -0.6, 0.6)) : 0;
    this.velocity.set(-s * speed, speed * Math.tan(this.pitch), -c * speed);
    this.marks.breakTrail();
    this.roadRate.fill(0);
    for (const w of this.wheels) {
      w.omega = -speed / this.radius;
      w.spin = w.slip = w.steer = w.film = 0;
    }
    this.sample(true);
    this.previous.copy(this.position);
  }

  private sample(mark: boolean, dt = 0) {
    this.probeWheels(mark, dt);
    for (const w of this.wheels) {
      if (mark || !w.load || w.movingFloor) {
        this.marks.touch(w.index, w.point, w.contact && w.load > 0 && !w.movingFloor ? w.surface : null, w.slip, w.displacement);
      }
    }
    if (mark) this.marks.present(this.wheels);
  }

  private probeWheels(resolveLanding: boolean, dt = 0) {
    this.rotation.set(this.pitch, this.yaw, this.roll);
    this.up.set(0, 1, 0).applyEuler(this.rotation);
    const upright = this.options.suspensionAxis === "vertical";
    const axis = upright ? vertical : this.up;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const turn = Math.tan(this.steer);
    const drop = Math.max(0.55, -this.velocity.y / 60 + 0.2);
    let lift = 0, minVelocity = 0;
    for (const w of this.wheels) {
      // Ackermann front steering keeps the inside wheel on a tighter radius.
      w.steer = w.index < 2 ? Math.atan2(this.wheelbase * turn, this.wheelbase + w.x * turn) : 0;
      const p = w.point.set(w.x, 0, w.z).applyEuler(this.rotation).add(this.position);
      if (upright) {
        // The body pivots around the sprung centre but a vertical knuckle
        // stays on its yaw-only axle. This also keeps its wake under the hub.
        p.x = this.position.x + cos * w.x + sin * w.z;
        p.z = this.position.z + cos * w.z - sin * w.x;
        p.y += this.centreHeight * (1 - this.up.y);
      }
      const road = this.ground(p.x, p.z, p.y + drop);
      w.floorVelocity.set(0, 0, 0);
      w.movingFloor = !!road?.frame;
      const n = w.normal.set(0, 1, 0);
      if (road) n.copy(road.normal).normalize();
      const alignment = Math.max(0.42, n.dot(axis));
      // Intersect the suspension axis with the road tangent plane, leaving one
      // tyre radius of clearance along the normal, even on a banked road.
      const travel = road ? ((road.point.y - p.y) * n.y + this.radius * (1 - alignment)) / alignment : -1;
      const oldTravel = w.travel;
      const planted = w.contact;
      // Stop at the knuckle's physical upper travel before the body takes
      // the rest of a landing. Beyond this the rendered tyre would sink.
      w.travel = clamp(travel, -0.115, 0.13);
      p.addScaledVector(axis, this.radius + Math.max(-0.115, travel)).addScaledVector(n, -this.radius);
      w.hubOffset = p.y - this.position.y + this.radius * (n.y - 1);
      w.contact = !!road && n.y > 0.45 && travel >= -0.115;
      if (road && w.contact) {
        road.frame?.velocityAt(p, w.floorVelocity);
        w.surface = road.surface;
        const v = this.relativeVelocity(w);
        w.traction(v, this.yaw, this.options.tyres === "studs", this.options.surfaces?.[w.surface]);
        const rate = -v.dot(n) / alignment + this.pitchRate * w.z - this.rollRate * w.x;
        // Coarse road normals omit the small ruts in the height sample. Retain
        // just that difference, separate from body pitch, roll and deck speed.
        if (dt > 0 && !planted) this.roadRate[w.index] = 0;
        else if (dt > 0) {
          const ripple = clamp((w.travel - oldTravel) / dt - rate, -1.6, 1.6);
          this.roadRate[w.index] += (ripple - this.roadRate[w.index]) * (1 - Math.exp(-dt * 42));
        }
        w.strokeSpeed = rate + this.roadRate[w.index];
        const bottom = (travel - w.travel) * alignment / n.y;
        if (bottom > lift) {
          lift = bottom;
          minVelocity = this.velocity.y - v.dot(n) / n.y;
        }
        // Soft initial movement, a progressive bump stop and a digressive
        // damper. Rebound closes more slowly than a sharp compression.
        const stroke = w.strokeSpeed;
        const damping = stroke * (3.5 + (stroke < 0 ? 11.2 : 7.6) / (1 + 2.3 * Math.abs(stroke)));
        const bump = Math.max(0, travel - 0.088);
        const support = gravity * n.y + travel * 74 + damping + bump * bump * 2900;
        w.load = this.cornerMass * support;
      } else {
        w.surface = "";
        w.load = w.grip = w.rolling = w.strokeSpeed = this.roadRate[w.index] = 0;
      }
    }
    // Once travel is exhausted the chassis must take the impact. Resolve only
    // the deepest strut, then refresh all four patches at the corrected pose.
    if (resolveLanding && lift > 1e-6) {
      this.position.y += lift;
      this.velocity.y = Math.max(this.velocity.y, minVelocity);
      this.roadRate.fill(0);
      this.probeWheels(false);
      return;
    }
    // One torsion bar per axle. Apply equal and opposite loads, with no
    // coupling through a wheel that has lost its support.
    for (let i = 0; i < 4; i += 2) {
      const left = this.wheels[i], right = this.wheels[i + 1];
      const transfer = left.contact && right.contact
        ? (left.travel - right.travel) * (i ? 4 : 8) * this.cornerMass : 0;
      left.load = clamp(left.load + transfer, 0, this.cornerMass * 6 * gravity);
      right.load = clamp(right.load - transfer, 0, this.cornerMass * 6 * gravity);
      left.finish(this.radius, this.cornerMass, dt);
      right.finish(this.radius, this.cornerMass, dt);
    }
  }

  private relativeVelocity(w: CarWheel) {
    const v = this.velocityAtPatch.copy(this.velocity).sub(w.floorVelocity);
    v.x += this.yawRate * (w.point.z - this.position.z);
    v.z -= this.yawRate * (w.point.x - this.position.x);
    return v;
  }

  /** Project the integrated chassis against title geometry before committing
   * tyre contacts, tread marks and distance. Resolve position and velocity
   * in place. Use reset() outside this callback for a discontinuous move. */
  step(input: CarInput, seconds = 1 / 60, project?: () => void) {
    this.stamps.length = 0;
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const dt = Math.min(seconds, 1 / 60);
    const speed = this.speed;
    const brake = bounded(input.brake, 0, 0, 1);
    const throttle = bounded(input.throttle, 0, -1, 1) * (1 - brake);
    const limit = throttle < 0 ? Math.min(11, this.maxSpeed) : this.maxSpeed;
    const drive = throttle * this.acceleration * clamp((1 - speed * Math.sign(throttle) / limit) * 2.2, 0, 1);
    const steer = -bounded(input.steer, 0, -1, 1) * (0.04 + 0.52 / (1 + speed * speed / 60));
    this.steer += (steer - this.steer) * (1 - Math.exp(-dt * 10));
    if (this.previous.distanceToSquared(this.position) > 0.25) this.marks.breakTrail();
    this.previous.copy(this.position);
    this.sample(false);
    this.side.set(1, 0, 0).applyEuler(this.rotation);
    this.aft.crossVectors(this.side, this.up);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const drag = 0.00052 * Math.hypot(this.velocity.x, this.velocity.z);
    let ax = -drag * this.velocity.x, ay = -gravity, az = -drag * this.velocity.z;
    let turn = 0, pitch = 0, roll = 0;
    for (const w of this.wheels) {
      const a = w.force(this.force, this.radius, drive, brake, !!input.handbrake, dt).multiplyScalar(0.25);
      ax += a.x;
      ay += a.y;
      az += a.z;
      const right = a.x * c - a.z * s, back = a.x * s + a.z * c;
      const z = w.z - this.centreZ;
      turn += z * right - w.x * back;
      // Torque about the sprung centre uses local force components. A tall
      // load leans out of a turn and also loads the downhill wheels on a bank.
      const support = a.dot(this.up);
      pitch -= z * support + this.centreHeight * a.dot(this.aft);
      roll += w.x * support + this.centreHeight * a.dot(this.side);
    }
    const base2 = this.wheelbase * this.wheelbase, track2 = this.track * this.track;
    this.yawRate = clamp(this.yawRate + turn * dt / (0.19 * base2 + 0.1 * track2), -3.5, 3.5);
    this.pitchRate = clamp(this.pitchRate + (pitch / (0.24 * base2) - this.pitchRate) * dt, -3, 3);
    // Include the vertical spread of sprung mass about the road axis. The
    // body keeps rolling for a beat after the front wheels unwind.
    const rollInertia = 0.25 * track2 + 0.65 * this.centreHeight ** 2;
    this.rollRate = clamp(this.rollRate + (roll / rollInertia - this.rollRate) * dt, -3, 3);
    this.yaw += this.yawRate * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.75, 0.75);
    this.roll = clamp(this.roll + this.rollRate * dt, -0.65, 0.65);
    this.velocity.x += ax * dt;
    this.velocity.y += ay * dt;
    this.velocity.z += az * dt;
    this.position.addScaledVector(this.velocity, dt);
    project?.();
    this.sample(true, dt);
    this.distance += this.previous.distanceTo(this.position);
    this.previous.copy(this.position);
  }

  snapshot() {
    return {
      version: 1,
      position: this.position.toArray(), velocity: this.velocity.toArray(), previous: this.previous.toArray(),
      angles: [this.pitch, this.yaw, this.roll], rates: [this.pitchRate, this.yawRate, this.rollRate],
      distance: this.distance, steer: this.steer, roadRate: this.roadRate.slice(), film: this.wheels.map(w => w.film),
      wheels: this.wheels.map(w => [w.spin, w.omega, w.slip]),
      marks: this.marks.snapshot(),
    };
  }

  /** Validate everything before replacing a live drive. No simulation tick on load. */
  restore(raw: unknown): boolean {
    if (!raw || typeof raw !== "object") return false;
    const { version, position, previous, velocity, angles, rates, distance, steer, wheels, marks, roadRate, film } = raw as Record<string, unknown>;
    if (version !== 1 || !triple(position, 1e7) || !triple(previous, 1e7) || !triple(velocity, 1000) || !triple(angles, 1e7) ||
        Math.abs(angles[0]) > 0.75 || Math.abs(angles[2]) > 0.65 || !triple(rates, 4) ||
        !finite(distance, 1e10) || distance < 0 || !finite(steer, 0.6) || !Array.isArray(wheels) || wheels.length !== 4) return false;
    for (const w of wheels) if (!triple(w, 1e11) || Math.abs(w[1]) > 1e4 || w[2] < 0 || w[2] > 1) return false;
    if (roadRate !== undefined && !wheelValues(roadRate, -1.6, 1.6)) return false;
    if (film !== undefined && !wheelValues(film, 0, 1)) return false;
    if (!this.marks.restore(marks)) return false;
    this.position.fromArray(position);
    this.previous.fromArray(previous);
    this.velocity.fromArray(velocity);
    [this.pitch, this.yaw, this.roll] = angles;
    [this.pitchRate, this.yawRate, this.rollRate] = rates;
    this.distance = distance;
    this.steer = steer;
    for (const w of this.wheels) {
      [w.spin, w.omega] = wheels[w.index];
      this.roadRate[w.index] = roadRate?.[w.index] ?? 0;
      w.film = film?.[w.index] ?? 0;
    }
    this.probeWheels(false);
    // Wind or an impact can change velocity after the last tyre solve. Keep
    // its stamped shear until the next step, even on a newly sampled road.
    for (const w of this.wheels) w.slip = wheels[w.index][2];
    this.marks.present(this.wheels);
    return true;
  }
}
