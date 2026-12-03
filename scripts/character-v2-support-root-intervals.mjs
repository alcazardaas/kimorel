/** Exact vertical-root feasibility from fixed anatomical patches and finite prop volumes. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
export const supportRootIds = ['seated-knee-extension', 'step-up'];
export function intersect(a, b) {
  const out = [];
  for (const x of a)
    for (const y of b) {
      const lo = Math.max(x[0], y[0]),
        hi = Math.min(x[1], y[1]);
      if (lo <= hi) out.push([lo, hi]);
    }
  return merge(out);
}
export function merge(values) {
  const sorted = values.map((v) => [...v]).sort((a, b) => a[0] - b[0]),
    out = [];
  for (const v of sorted) {
    if (out.length && out.at(-1)[1] >= v[0])
      out.at(-1)[1] = Math.max(out.at(-1)[1], v[1]);
    else out.push(v);
  }
  return out;
}
export function subtractOpen(values, [lo, hi]) {
  if (lo >= hi) return values;
  const out = [];
  for (const [a, b] of values) {
    if (b <= lo || a >= hi) out.push([a, b]);
    else {
      if (a <= lo) out.push([a, lo]);
      if (b >= hi) out.push([hi, b]);
    }
  }
  return out;
}
export function forbiddenRoot(point, box) {
  // A depth >15mm requires all three inward distances to exceed15mm.
  const margin = 0.015;
  if (
    point.x <= box[0] + margin ||
    point.x >= box[1] - margin ||
    point.z <= box[4] + margin ||
    point.z >= box[5] - margin
  )
    return null;
  const interval = [box[2] + margin - point.y, box[3] - margin - point.y];
  return interval[0] < interval[1] ? interval : null;
}
export async function analyzeSupportRoot(id) {
  assert(supportRootIds.includes(id));
  const v = await virtualRetarget(id),
    c = supportContract(id, profiles[id]),
    patches = supportPatches(v.mesh, c);
  let allowed = [[-0.08, 0.08]],
    supportAllowed = [[-0.08, 0.08]],
    minimumSkinY = Infinity,
    forbidden = [];
  const limiting = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = v.sample(frame / 30),
        minimum = Math.min(...points.map((p) => p.y));
      minimumSkinY = Math.min(minimumSkinY, minimum);
      supportAllowed = intersect(supportAllowed, [[-0.008 - minimum, 0.08]]);
      for (const rule of c.rules) {
        if (frame / 120 < rule.from || frame / 120 > rule.to) continue;
        assert.equal(
          rule.axis,
          1,
          'Vertical root solver needs horizontal support faces',
        );
        const candidates = patches[rule.patch]
          .map((i) => points[i])
          .filter(
            (p) =>
              !rule.bounds ||
              [0, 2].every(
                (a) =>
                  p.getComponent(a) >= rule.bounds[a * 2] &&
                  p.getComponent(a) <= rule.bounds[a * 2 + 1],
              ),
          );
        let intervals;
        if (rule.ground) {
          const low = Math.min(...candidates.map((p) => p.y));
          intervals = [[-0.008 - low, 0.008 - low]];
        } else
          intervals = merge(
            candidates.map((p) => [
              rule.plane - rule.tolerance - p.y,
              rule.plane + rule.tolerance - p.y,
            ]),
          );
        supportAllowed = intersect(supportAllowed, intervals);
      }
      for (let vertex = 0; vertex < points.length; vertex++)
        for (const prop of c.props)
          for (let box = 0; box < prop.boxes.length; box++) {
            const interval = forbiddenRoot(points[vertex], prop.boxes[box]);
            if (interval && interval[1] >= -0.08 && interval[0] <= 0.08)
              forbidden.push({
                interval,
                vertex,
                frame,
                prop: prop.id,
                box,
                point: points[vertex].toArray(),
              });
          }
    }
  } finally {
    v.close();
  }
  allowed = supportAllowed;
  for (const row of forbidden) {
    const previous = allowed;
    allowed = subtractOpen(allowed, row.interval);
    if (JSON.stringify(previous) !== JSON.stringify(allowed))
      limiting.push(row);
  }
  const widest = allowed
    .filter(([a, b]) => b > a)
    .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
  return {
    id,
    samples: 121,
    minimumSkinY,
    supportAllowed,
    allowed,
    rootY: widest ? (widest[0] + widest[1]) / 2 : null,
    feasible: !!widest,
    forbiddenCount: forbidden.length,
    limitingForbidden: limiting,
    forbiddenUnion: merge(forbidden.map((r) => r.interval)),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const id of supportRootIds)
    console.log(JSON.stringify(await analyzeSupportRoot(id)));
