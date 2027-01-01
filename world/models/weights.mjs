// Bind-space envelopes are shared by continuous cloth and the stitches on it.
// Solve against the authored joint locations so late sleeve or leg-length
// changes preserve the elbow/knee centre and the loose cuff above each boot.
import { Vector3 } from "three";
import { rigs } from "../src/lib/game-studio/worlds/art/rig.ts";

function fade(a, b, x) {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return t*t*(3-2*t);
}

export function skinWeights(model) {
  const names = rigs.rima.skin.joints;
  const bind = Object.fromEntries(names.map((name, index) => [name, {
    index, position: new Vector3().setFromMatrixPosition(model.getObjectByName(name).matrixWorld),
  }]));
  function mix(batch, a, b, value) {
    const next = Math.round(value * 255);
    batch.bones.push(bind[a].index, bind[b].index, 0, 0);
    batch.weights.push(255-next, next, 0, 0);
  }
  const side = {};
  for (const s of ["L","R"]) {
    const upper = "upperArm"+s, fore = "forearm"+s, hand = "hand"+s;
    const thigh = "thigh"+s, shin = "shin"+s, foot = "foot"+s;
    const shoulder = bind[upper].position, elbow = bind[fore].position, wrist = bind[hand].position;
    const seat = bind[thigh].position, knee = bind[shin].position, ankle = bind[foot].position;
    side[upper] = side[fore] = (b,p) => {
      if (p.y > elbow.y + .148) {
        // Cloth nearest the collarbone follows the torso. The outer
        // sleeve stays coupled to the arm as it reaches above the shoulder.
        const inset = Math.abs(p.x) - Math.abs(shoulder.x);
        mix(b,"chest",upper,fade(-.046,.085,shoulder.y - p.y + .93 * inset + .036));
      } else if (p.y < wrist.y + .049) {
        mix(b,fore,hand,.42 * fade(.041,-.024,p.y-wrist.y));
      } else {
        const crease = (p.z-elbow.z)*.15;
        mix(b,upper,fore,fade(.063,-.059,p.y-elbow.y+crease));
      }
    };
    side[thigh] = side[shin] = (b,p) => {
      if (p.y > seat.y - .17) {
        mix(b,"hips",thigh,fade(.075,-.122,p.y-seat.y-.24*(p.z-seat.z)));
      } else if (p.y < ankle.y + .09) {
        mix(b,shin,foot,.38*fade(.09,-.018,p.y-ankle.y));
      } else {
        const r = .067 + .039*fade(.04,-.076,p.z-knee.z);
        mix(b,thigh,shin,fade(r,-r,p.y-knee.y));
      }
    };
  }
  side.chest = side.hips = (b,p) => mix(b,"hips","chest",fade(-.051,.122,p.y-bind.chest.position.y));
  side.scarf0 = (b,p,bend) => {
    const n = Math.max(0,Math.min(4,bend));
    const i = Math.floor(n);
    mix(b,"scarf"+i,"scarf"+Math.min(i+1,4),n-i);
  };
  return side;
}
