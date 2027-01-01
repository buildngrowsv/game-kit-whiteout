// @genflick-pure
"use client";

import { Vector3 } from "three";

export type TyreSurface = {
  grip: number;
  rolling?: number;
  /** Maximum throw and groove strength on this surface, each 0..1. */
  spray?: number;
  imprint?: number;
};

const surfaces: Record<string, TyreSurface> = {
  dry: { grip: 0.97 }, asphalt: { grip: 0.94 }, concrete: { grip: 0.9 },
  wet: { grip: 0.76, spray: 0.64, imprint: 0.56 },
  gravel: { grip: 0.64, rolling: 0.04, spray: 0.36, imprint: 0.52 },
  grass: { grip: 0.5, rolling: 0.067, spray: 0.22, imprint: 0.43 },
  mud: { grip: 0.38, rolling: 0.1, spray: 0.86, imprint: 0.94 },
  slush: { grip: 0.45, rolling: 0.054, spray: 1, imprint: 0.93 },
  snow: { grip: 0.52, rolling: 0.038, spray: 0.73, imprint: 0.81 },
  powder: { grip: 0.39, rolling: 0.089, spray: 1, imprint: 0.99 },
  deep: { grip: 0.35, rolling: 0.17, spray: 1, imprint: 1 },
  ice: { grip: 0.17, rolling: 0.009, spray: 0.08, imprint: 0.17 },
  blackIce: { grip: 0.14, rolling: 0.008, spray: 0.045, imprint: 0.11 },
};
const gravity = 9.81;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const coefficient = (n: number | undefined, fallback: number, hi = 1) =>
  n !== undefined && Number.isFinite(n) ? clamp(n, 0, hi) : fallback;

/** Reused views in FL, FR, RL, RR order. Point is the world patch. Positive travel
 * compresses the spring. Load is newtons. Spin is a rotation about local +X. */
export class CarWheel {
  readonly point = new Vector3();
  readonly normal = new Vector3(0, 1, 0);
  readonly floorVelocity = new Vector3();
  /** Particle launch velocity in world m/s. Spawn at point only when spray > 0. */
  readonly eject = new Vector3();
  private readonly forward = new Vector3();
  private readonly right = new Vector3();
  private sprayFactor = 0;
  private imprintFactor = 0;
  contact = false;
  movingFloor = false;
  surface = "";
  load = 0;
  /** 1 at rest on a horizontal surface. */
  loadRatio = 0;
  grip = 0;
  rolling = 0;
  travel = 0;
  /** Strut compression velocity in m/s, including the road profile. */
  strokeSpeed = 0;
  /** Vertical hub offset relative to a yaw-only root, for independent wheel rigs. */
  hubOffset = 0;
  /** Signed ground speed along the wheel and sideways to its right, in m/s. */
  patchSpeed = 0;
  lateralSlip = 0;
  /** Signed excess rolling speed divided by max(1, abs(patchSpeed)). */
  longitudinalSlip = 0;
  /** Combined skid intensity, spray emission and groove strength, each 0..1. */
  slip = 0;
  spray = 0;
  displacement = 0;
  /** Material retained between blocks as a wet tyre enters a drier patch. */
  film = 0;
  steer = 0;
  spin = 0;
  omega = 0;
  constructor(readonly index: number, readonly x: number, readonly z: number) {}

  /** Sample in the steered contact frame. A moving platform has already been subtracted. */
  traction(v: Vector3, yaw: number, studs: boolean, override?: TyreSurface) {
    this.forward.set(-Math.sin(yaw + this.steer), 0, -Math.cos(yaw + this.steer)).projectOnPlane(this.normal).normalize();
    this.right.crossVectors(this.forward, this.normal);
    this.patchSpeed = v.dot(this.forward);
    this.lateralSlip = v.dot(this.right);
    const material = surfaces[this.surface] ?? surfaces.asphalt;
    const compound = !studs ? 1 :
      (this.surface === "ice" || this.surface === "blackIce") ? 1.95 :
        (this.surface === "snow" || this.surface === "powder" || this.surface === "deep") ? 1.15 : 0.94;
    this.grip = coefficient(override?.grip ?? material.grip, 0.94, 2) * compound;
    this.rolling = coefficient(override?.rolling ?? material.rolling, 0.016, 0.5);
    this.sprayFactor = coefficient(override?.spray ?? material.spray, 0);
    this.imprintFactor = coefficient(override?.imprint ?? material.imprint, 0.12);
  }

  /** Absolute support is resolved by the suspension. Re-evaluate the wake at
   * the completed patch so an axle crossing onto ice changes independently. */
  finish(radius: number, cornerMass: number, dt: number) {
    this.loadRatio = this.load / (cornerMass * gravity);
    this.eject.set(0, 0, 0);
    // Drain at rest and shed faster as the grooves rotate. This short tail
    // follows the tyre. Already airborne particles belong to the renderer.
    this.film *= Math.exp(-dt * (4 + Math.abs(this.omega) * 0.25));
    if (this.load <= 0) {
      this.slip = this.longitudinalSlip = this.lateralSlip = this.patchSpeed = 0;
      this.spray = this.displacement = 0;
      return;
    }
    const speed = Math.abs(this.patchSpeed);
    const shear = -this.omega * radius - this.patchSpeed;
    this.longitudinalSlip = shear / Math.max(1, speed);
    const slipSpeed = Math.hypot(shear, this.lateralSlip);
    this.slip = clamp(slipSpeed / Math.max(2, speed) * 1.8, 0, 1);
    const pressure = Math.min(1.32, Math.sqrt(this.loadRatio));
    this.displacement = Math.min(1, this.imprintFactor * pressure * (1 + 0.22 * this.slip));
    // A locked tyre ploughs through water. A spinning tyre can also throw
    // material from a standstill. Neither emits when unloaded or parked.
    const churn = clamp(speed + 0.78 * slipSpeed - 0.2, 0, 38);
    this.film = Math.max(this.film, this.sprayFactor);
    this.spray = Math.min(1, this.film * pressure * (1 - Math.exp(-churn / 7.8)) * (1 + 0.45 * this.slip));
    if (this.spray > 0) {
      const side = Math.sign(this.x) * (0.32 + 0.13 * churn);
      this.eject.copy(this.floorVelocity)
        .addScaledVector(this.forward, 0.13 * this.patchSpeed - 0.38 * clamp(shear, -22, 22))
        .addScaledVector(this.right, side + 0.43 * this.lateralSlip)
        .addScaledVector(this.normal, 0.45 + Math.min(3.55, 0.145 * churn + 0.3 * Math.max(0, this.strokeSpeed)));
    }
  }

  /** Return force divided by one quarter of the sprung mass. Solve the rim
   * velocity and longitudinal shear together. Explicit wheel integration at
   * 60 Hz would alternate traction and braking as a slowly rolling car stops. */
  force(out: Vector3, radius: number, drive: number, brake: number, handbrake: boolean, dt: number) {
    const lock = handbrake && this.index >= 2;
    const inertia = 0.048; // wheel inertia / (corner mass × radius²)
    const rim = -this.omega * radius;
    if (!this.load) {
      const free = (rim + drive * dt / inertia) * Math.exp(-dt * (0.3 + 10 * brake));
      this.omega = lock ? 0 : clamp(-free / radius, -240, 240);
      this.spin += this.omega * dt;
      return out.set(0, 0, 0);
    }

    const load = this.loadRatio * gravity;
    // A more heavily loaded tyre has a larger, less efficient contact patch.
    const authority = this.grip * load * clamp(1.08 - 0.08 * this.loadRatio, 0.84, 1.08);
    const speed = Math.abs(this.patchSpeed);
    const parking = handbrake && !drive && !brake && speed < 0.4 && Math.abs(this.lateralSlip) < 0.4;
    const brakeShare = parking ? (lock ? 2 : 0) : 1;
    const grade = gravity * this.forward.y;
    const stopping = this.rolling * load + (lock ? 14 : brake * 11.5) * this.loadRatio;
    const oppose = clamp(brakeShare * (grade - this.patchSpeed / dt), -stopping, stopping);
    // Excess shaft speed winds down the drive torque instead of clamping
    // wheel speed. Stored rotational energy is still present on lift-off.
    const overrun = (rim - this.patchSpeed) * Math.sign(drive);
    const delivery = clamp((8.5 - overrun) / 7, 0, 1);
    const torque = (lock ? 0 : drive * delivery) + oppose;
    const peak = clamp(0.058 + 0.056 * this.grip + 0.52 * this.rolling, 0.06, 0.2);
    const compliance = peak * Math.max(1, speed) / Math.max(0.01, authority);
    const freeForce = (torque + inertia * (grade + (rim - this.patchSpeed) / dt)) /
      (1 + inertia * (1 + compliance / dt));
    // Blend into a static friction solve for the last fraction of a turn.
    const dynamic = drive ? 1 : clamp((Math.max(speed, Math.abs(rim)) - 0.12) / 0.88, 0, 1);
    const sliding = lock && !parking;
    const longitudinal = sliding ? grade - this.patchSpeed / dt : lock ? torque : torque + dynamic * (freeForce - torque);
    const stiffness = (this.index < 2 ? 57 : 65) * Math.sqrt(this.loadRatio) *
      clamp(Math.sqrt(this.grip / 0.76), 0.45, 1.15) / Math.max(1.6, speed);
    const corner = gravity * this.right.y - this.lateralSlip * Math.min(0.75 / dt, stiffness);
    // A locked wheel slides like a skid. Friction opposes the full velocity
    // vector rather than treating transverse slide as a small steering error.
    const sideways = sliding ? gravity * this.right.y - this.lateralSlip / dt : corner;
    // Steering and braking draw on one friction circle. Rear lock sacrifices
    // adhesion, while service pressure releases before a wheel reverses.
    const capacity = authority * (sliding ? 0.78 : 1);
    const demand = Math.hypot(longitudinal, sideways);
    const share = demand > capacity ? capacity / demand : 1;
    const traction = longitudinal * share;
    const nextSpeed = this.patchSpeed + dt * (traction - grade);
    const predicted = rim + dt * (torque - traction) / inertia;
    const sign = Math.sign(this.patchSpeed);
    const controlled = brake > 0 && sign && predicted * sign < nextSpeed * sign * (1 - peak)
      ? nextSpeed * (1 - peak) : predicted;
    const next = lock ? 0 : nextSpeed + dynamic * (controlled - nextSpeed);
    this.omega = -next / radius;
    this.spin -= (rim + next) * (0.5 * dt / radius);
    return out.copy(this.normal).multiplyScalar(load)
      .addScaledVector(this.forward, traction).addScaledVector(this.right, sideways * share);
  }
}
