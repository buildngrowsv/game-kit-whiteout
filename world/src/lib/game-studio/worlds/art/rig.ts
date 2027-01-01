// @genflick-pure
/** Local transform hierarchies. Both GLB takes and the runtime driver
 * use this same list of sockets, collision volumes and model-space axes. */
export const scarfJoints = ["scarf0", "scarf1", "scarf2", "scarf3", "scarf4"] as const;

// A previous approved take without motors can still occupy the same root.
// Keep the bindings at the physical spindle positions across live exchanges.
export const bladeSpindles = {
  wiperL: [-.112, .982, -.775], wiperR: [.510, .982, -.775],
  wiperRearL: [-.107, 1.008, 1.805], wiperRear: [.507, 1.008, 1.805],
} as const;
export const rigs = {
  rima: {
    elementId: "crown-rima",
    skin: { pivot: "scarf0", joints: [
      "hips", "chest", "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR",
      "thighL", "shinL", "footL", "thighR", "shinR", "footR", ...scarfJoints,
    ] },
    parents: {
      hips: "", chest: "hips", head: "chest",
      upperArmL: "chest", forearmL: "upperArmL", handL: "forearmL",
      upperArmR: "chest", forearmR: "upperArmR", handR: "forearmR",
      thighL: "hips", shinL: "thighL", footL: "shinL",
      thighR: "hips", shinR: "thighR", footR: "shinR",
      winch: "hips", spool: "winch", fairlead: "winch",
      scarf0: "chest", scarf1: "scarf0", scarf2: "scarf1", scarf3: "scarf2", scarf4: "scarf3",
    },
    collision: {
      shape: "capsule", start: [0, .285, 0], end: [0, 1.465, 0], radius: .285,
      socket: "fairlead", soleOffset: [0, -.095, -.032],
    },
    distance: 13,
  },
  rescue: {
    elementId: "whiteout-rescue",
    skin: { pivot: "column", joints: ["body", "column"] },
    parents: {
      body: "", cargo: "body", driverHead: "body", column: "body",
      wiperL: "body", wiperR: "body", wiperRearL: "body", wiperRear: "body",
      suspensionFL: "", wheelFL: "suspensionFL", suspensionFR: "", wheelFR: "suspensionFR",
      suspensionRL: "", wheelRL: "suspensionRL", suspensionRR: "", wheelRR: "suspensionRR",
    },
    collision: {
      shape: "box", min: [-.84, .135, -1.95], max: [.84, 1.5, 1.95],
      roofLoad: { socket: "cargo", center: [0, .235, .01], halfSize: [.415, .235, .346] },
      tyreRadius: .32, track: 1.44, wheelbase: 2.4,
    },
    distance: 23,
  },
} as const;

export type HeroKey = keyof typeof rigs;
export type RimaPose = {
  /** Absolute animation time in seconds. Gait is a continuous stride angle.
   * L contacts at phase 0, R at pi. Foot heights are signed local metres. */
  time?: number;
  speed?: number;
  gait?: number;
  action?: "idle" | "walk" | "run" | "jump" | "swing" | "land" | "lever";
  tension?: number;
  lean?: number;
  wind?: number;
  leftFoot?: number;
  rightFoot?: number;
  /** Leave all human joints under an independent contact solver. */
  equipmentOnly?: boolean;
  /** Finger closure by hand, ordered left then right. */
  grip?: readonly [number, number];
  /** Actual line travel in metres, positive when paying out. */
  cable?: number;
};

export type RescuePose = {
  time?: number;
  steer?: number;
  spin?: number;
  /** Individual wheel inputs in front left, front right, rear left, rear right order. */
  wheelSteer?: readonly number[];
  wheelSpin?: readonly number[];
  /** Force divided by the static tyre load, ordered as wheelSpin. */
  wheelLoad?: readonly number[];
  /** Optional manual stroke, from parked (0) to fully swept (1). */
  wipers?: number;
  /** Vertical hub offsets in metres relative to the yaw-only vehicle root.
   * Use the solved wheel.hubOffset, including road grade, in wheelSpin order. */
  suspension?: readonly number[];
  pitch?: number;
  roll?: number;
  heave?: number;
  cargo?: number;
  brake?: number;
  lights?: number;
};

export type JointWriter = (name: string, rx: number, ry: number, rz: number, dx?: number, dy?: number, dz?: number) => void;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const tau = Math.PI * 2;
const scarves = scarfJoints;
const arms = [
  ["upperArmL", "forearmL", "handL", "thighL", "shinL", "footL"],
  ["upperArmR", "forearmR", "handR", "thighR", "shinR", "footR"],
] as const;

/** Two-link sagittal solve. The supporting foot travels linearly back
 * through stance. Its return has zero vertical velocity at both contacts. */
function legs(write: JointWriter, side: 0 | 1, phase: number, stride: number,
  lift: number, pelvis: number, height: number, airborne: boolean, tension: number, plant: number) {
  const [, , , hip, knee, ankle] = arms[side];
  if (airborne) {
    const gather = side ? -.1 : .95;
    write(hip, gather + .41 * tension, 0, side ? -.09 : .1);
    write(knee, side ? -1.04 : -.72, 0, 0);
    write(ankle, -.16 - gather * .26, 0, 0);
    return;
  }
  const fraction = phase / tau + side * .5;
  const cycle = fraction - Math.floor(fraction);
  const swing = Math.max(0, cycle * 2 - 1);
  const s = Math.sin(Math.PI * swing);
  // Hermite return with the same fore-aft velocity at lift-off and landing.
  const forward = plant + stride * (cycle < .5 ? 1 - 4 * cycle
    : -1 - 2 * swing + 4 * swing * swing * (3 - 2 * swing));
  const down = .82 + pelvis - clamp(height, -.14, .2) - lift * s * s;
  const reach = clamp(Math.hypot(down, forward), .22, .81999);
  const bend = Math.acos(clamp((reach * reach - .415 ** 2 - .405 ** 2) / (2 * .415 * .405), -1, 1));
  const thigh = Math.atan2(forward, down) + Math.atan2(.405 * Math.sin(bend), .415 + .405 * Math.cos(bend));
  write(hip, thigh, 0, 0);
  write(knee, -bend, 0, 0);
  write(ankle, bend - thigh - lift * 1.25 * s, 0, 0);
}

/** Pure sampling keeps scrubbing, replay, exported motion and game rendering aligned. */
export function rimaPose(p: RimaPose, write: JointWriter) {
  const time = p.time ?? 0;
  const speed = Math.abs(p.speed ?? (p.action === "run" ? 5 : p.action === "walk" ? 1.6 : 0));
  const phase = p.gait ?? time * (speed > 3 ? tau / .62 : tau / .96);
  const load = clamp(p.tension ?? (p.action === "swing" ? 1 : 0), 0, 1);
  const air = p.action === "jump" || p.action === "swing";
  const pace = clamp(speed / 1.7, 0, 1);
  const sprint = clamp((speed - 1.7) / 3.6, 0, 1);
  const wind = clamp(p.wind ?? 0, -1, 1);
  const gust = clamp(.14 * speed + .44 * Math.abs(wind) + (air ? .45 : 0), 0, 1);
  const trail = clamp(p.grip?.[0] ?? load, 0, 1);
  const tow = .5 * (trail + clamp(p.grip?.[1] ?? load, 0, 1));
  // The knot bears the weight of the cloth. Crosswind catches the free end
  // first. Travel is phase-lagged down the seam, independent of frame rate.
  for (let i = 0; i < scarves.length; i++) {
    const u = i / (scarves.length - 1);
    const wave = Math.sin(time * 5.4 - i * 1.22) + .34 * Math.sin(time * 8.7 - i * 1.48);
    const sag = (i ? .058 : .162) * (1 - gust);
    const tug = gust * (.11 + .087 * u) + Math.abs(wind) * u * u * .155;
    const ripple = Math.sin(phase * 2 - 4.2 * u) * .038 * pace;
    write(scarves[i], sag - tug + (.019 + .092 * gust) * u * wave,
      .163 * wind + (.026 + .074 * gust) * Math.sin(time * 4.8 - i * .78) + .026*tow,
      (.028 + .105 * u) * wave - .026 * wind + ripple + u*.036*trail);
  }
  // Damped belt travel. A cable under load brings the frame tight to the
  // harness. Both the line socket and the reel ride on the same casting.
  const loose = (1 - tow) * pace;
  write("winch", -.048 * tow + .047 * loose * Math.cos(2 * phase - .58),
    .061 * loose * Math.sin(phase - .62), -.043 * loose * Math.cos(phase - .28),
    .006 * loose * Math.sin(phase - .7), .007 * loose * Math.cos(phase * 2 - .54) + .002 * tow);
  write("spool", (p.cable ?? time * load * .72) / .06, 0, 0);
  if (p.equipmentOnly) return;

  const lever = p.action === "lever" ? 1 : 0;
  const brace = p.action === "land" ? 1 : 0;
  const walk = air || brace || lever ? 0 : pace;
  const wait = air || brace || lever ? 0 : (1 - pace) ** 2;
  const stride = (.19 + .115 * sprint) * walk;
  const breathing = Math.sin(time * 2.8);
  const yaw = Math.cos(phase) * walk;
  const bank = clamp(p.lean ?? 0, -.46, .46);
  const ground = Math.min(0, clamp(p.leftFoot ?? 0, -.14, .2), clamp(p.rightFoot ?? 0, -.14, .2));
  const pelvis = air ? 0 : ground - .014 - .17 * brace - .067 * lever -
    (.016 + .05 * sprint + .032 * Math.cos(phase * 2)) * walk - .003 * breathing;
  write("hips", 0, 0, 0, .018 * Math.sin(phase) * walk - .024 * wait, pelvis, 0);
  const lean = -.05 - .18 * sprint - .35 * brace - .22 * lever + .27 * load + .018 * breathing;
  write("chest", lean - .022 * wait, -.17 * yaw + .14 * lever + .096 * wait,
    bank - .042 * wait, 0, .0035 * breathing);
  write("head", -.76 * lean + .024 * Math.sin(phase * 2) * walk + .084 * wait,
    .12 * yaw + .045 * Math.sin(time * 1.47) - wait * (.29 + .09 * Math.cos(.84 * time)),
    -.62 * bank + .035 * wait);
  for (const side of [0, 1] as const) {
    const [upper, lower, hand] = arms[side];
    const sign = side ? -1 : 1;
    const pull = load * (side ? 1 : .86);
    const seek = air ? .84 + .25 * sign : 0;
    const ready = wait * (side ? .72 : .19);
    write(upper, -.13 - sign * yaw * (.47 + .38 * sprint) + seek + .97 * pull + .74 * lever - .42 * brace
      + .12 * sign * wait, .045 * sign, sign * (.085 + .12 * ready + .09 * walk + .24 * brace + .21 * (air ? 1 : 0)));
    write(lower, .28 + .52 * sprint + .16 * sign * yaw + .42 * pull + .7 * lever + .49 * ready,
      -.16 * sign, -.1 * sign);
    write(hand, -.055 + .25 * lever - .18 * ready, .045 * sign, -.065 * sign);
    legs(write, side, phase, stride, (.113 + .097 * sprint) * walk, pelvis,
      (side ? p.rightFoot : p.leftFoot) ?? 0, air, load, .102 * sign * wait);
  }
}

const wheels = [
  ["suspensionFL", "wheelFL"], ["suspensionFR", "wheelFR"],
  ["suspensionRL", "wheelRL"], ["suspensionRR", "wheelRR"],
] as const;

export function bladeStroke(time: number, rear: boolean, override?: number) {
  const t = rear ? (time % 4.28 - 1.19) / 1.48 : (time % 2.74 - .48) / 1.26;
  return clamp(override ?? (.5 - .5 * Math.cos(clamp(t, 0, 1)*tau)), 0, 1);
}

function sweep(write: JointWriter, rear: boolean, position: number) {
  // The spindle points out of the sloped pane. The blade rotates around that
  // axis instead of describing a circle in the vehicle XY plane.
  const half = position * (rear ? .7175 : .765);
  const a = rear ? -.559 : .592;
  const radial = Math.sin(half) / Math.hypot(a, .462);
  const y = a * radial, z = -.462 * radial, w = Math.cos(half);
  const rx = Math.atan2(-2 * y * z, 1 - 2 * y * y);
  const ry = Math.asin(clamp(2 * w * y, -1, 1));
  const rz = Math.atan2(2 * w * z, 1 - 2 * (y * y + z * z));
  write(rear ? "wiperRearL" : "wiperL", rx, ry, rz);
  write(rear ? "wiperRear" : "wiperR", rx, ry, rz);
}

export function rescuePose(p: RescuePose, write: JointWriter) {
  const roll = clamp(p.roll ?? 0, -.28, .28);
  const pitch = clamp(p.pitch ?? 0, -.22, .22);
  const cargo = clamp(p.cargo ?? 0, -.105, .105);
  // Rotate about the sprung mass centre, not the asphalt.
  write("body", pitch, 0, roll, .57 * Math.sin(roll),
    clamp(p.heave ?? 0, -.1, .1) + .57 * (1 - Math.cos(pitch) * Math.cos(roll)),
    -.57 * Math.sin(pitch) * Math.cos(roll));
  write("cargo", 0, -.11 * cargo, -.23 * cargo, cargo, Math.abs(cargo) * .09);
  const steering = clamp(p.steer ?? ((p.wheelSteer?.[0] ?? 0) + (p.wheelSteer?.[1] ?? 0)) / 2, -.75, .75);
  const time = p.time ?? 0;
  // Crank returns to the sill with zero angular speed. Rear glass has a
  // longer dwell and a separate motor, as on a winter-service hatch.
  sweep(write, false, bladeStroke(time, false, p.wipers));
  sweep(write, true, bladeStroke(time, true, p.wipers));
  write("driverHead", -.033 + Math.sin(time * 2.35) * .016 - .13 * (p.brake ?? 0),
    .64 * steering + .066 * Math.sin(1.63 * time), -.48 * roll - .06 * steering);
  // The same angled column used by the cockpit loft in pilot.mjs. Convert
  // axis-angle to XYZ Euler so the sampled GLB and the live rig coincide.
  const half = steering * .36, w = Math.cos(half);
  const radius = Math.sin(half) / Math.hypot(.621, .783);
  const y = radius * .621, z = radius * .783;
  write("column", Math.atan2(-2 * y * z, 1 - 2 * y * y), Math.asin(2 * w * y),
    Math.atan2(2 * w * z, 1 - 2 * (y * y + z * z)));
  for (let i = 0; i < 4; i++) {
    const [knuckle, wheel] = wheels[i];
    const steer = p.wheelSteer?.[i] ?? (i < 2 ? p.steer ?? 0 : 0);
    // The solver already limits the spring stroke. Hub height also includes
    // the slope beneath this axle, which can exceed that stroke at rest.
    const hub = p.suspension?.[i] ?? 0;
    write(knuckle, 0, clamp(steer, -.75, .75), 0, 0, Number.isFinite(hub) ? hub : 0);
    write(wheel, p.wheelSpin?.[i] ?? p.spin ?? 0, 0, 0);
  }
}
