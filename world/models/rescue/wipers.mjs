import { pivot, steps } from './forms.mjs';

// Two short blades on a split hatch, two long blades on the windscreen.
// All knuckles rest at zero. The rig sweeps the arms around the negative
// glass normal for the front pair and around the matching rear spindle.
export function wipers(body, kit, rear) {
  const { near, m, pin, sweep, patch, rime } = kit;
  const slope = rear ? -.559 : .592;
  const length = Math.hypot(slope, .462);
  const ty = .462 / length, tz = slope / length, side = rear ? 1 : -1;
  const point = (x, up, out) => [x, up * ty - side * out * tz, up * tz + side * out * ty];
  const names = rear ? ['wiperRearL', 'wiperRear'] : ['wiperL', 'wiperR'];
  const span = rear ? .401 : .482;
  for (let i = 0; i < 2; ++i) {
    const at = rear ? [i ? .507 : -.107, 1.008, 1.805] : [i ? .510 : -.112, .982, -.775];
    const arm = pivot(body, names[i], at);
    const mount = d => point(0, 0, d).map((q, k) => at[k] + q);
    pin(body, m.black, mount(-.028), mount(-.008), .023, .017);
    pin(body, m.alloy, mount(-.009), mount(.003), .013, .01, 6);
    pin(arm, m.black, point(0, 0, .001), point(0, 0, .016), .015, .013);
    const blade = (t, d, offset = 0) => point(-.046 - t * span,
      .075 + (.042 + .004 * i) * t + offset, d + .0018 * Math.sin(Math.PI * t));
    // Tapered pressed arm with a raised spine and a separate swivel.
    const hinge = point(-.055, .011, .016);
    const end = blade(.49, .012);
    pin(arm, m.black, point(0, 0, .009), hinge, .012, .009, 6);
    pin(arm, m.slate, hinge, end, .009, .006, 6);
    sweep(arm, m.black, steps(near ? 8 : 3, t => blade(t, -.007)), .006, near ? 6 : 4);
    if (!near) continue;
    pin(arm, m.alloy, point(0, 0, .016), point(0, 0, .02), .007, .006, 6);
    pin(arm, m.black, blade(.49, .013, -.012), blade(.49, .013, .012), .008, .008, 6);
    pin(arm, m.steel, blade(.49, .013, .011), blade(.49, .013, .014), .004, .004);
    patch(arm, m.tyre, 8, 1, (u, v) => blade(u, -.015 + v * .006, -.002));
    sweep(arm, m.slate, steps(8, t => blade(.133 + t * .735, -.003 + .021 * Math.sin(Math.PI * t))), .004, 5);
    for (const centre of [.137, .863]) {
      sweep(arm, m.black, [-.117, 0, .117].map(t => blade(centre + t, t ? -.006 : .002)), .0047, 5);
      pin(arm, m.alloy, blade(centre, -.002, -.005), blade(centre, -.002, .005), .003);
    }
    rime(arm, 17, (u, v, h) => blade(.24 + .62 * u, -.003 + .006 * h, .003 + .012 * v), .33);
  }
}
