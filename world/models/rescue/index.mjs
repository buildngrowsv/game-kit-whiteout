// Whiteout ’87 • Val Serein mountain rescue. Original editable Three.js source.
// 3.90 m overall, wheelbase 2.40, track 1.44. The ground plane is y = 0.
// The driver, steering, four wipers, suspension, wheels and parcel have independent pivots.
import { workshop, pivot } from './forms.mjs';
import { coachwork } from './coachwork.mjs';
import { fittings, interior } from './fittings.mjs';
import { equipment } from './equipment.mjs';
import { runningGear } from './running-gear.mjs';

export function buildRescue({ detail = 0, revision = 3 } = {}) {
  const kit = workshop(detail);
  const root = pivot(null, 'root');
  const body = pivot(root, 'body');
  coachwork(body, kit);
  interior(body, kit);
  fittings(body, kit);
  equipment(body, kit, revision);
  runningGear(root, body, kit);
  return root;
}
