/** Complete sampled root-placement construction; original bench remains fixed. */
import assert from 'node:assert/strict';
import { sharedVirtual } from './character-v2-shared-preflight.mjs';
import { sharedDomains } from './character-v2-shared-load-physics.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
export const ids = ['hip-thrust'];
export function union(rows) {
  const out = [];
  for (const [a, b] of rows.map((r) => [...r]).sort((a, b) => a[0] - b[0])) {
    assert(Number.isFinite(a) && Number.isFinite(b) && a <= b);
    if (out.length && a <= out.at(-1)[1])
      out.at(-1)[1] = Math.max(out.at(-1)[1], b);
    else out.push([a, b]);
  }
  return out;
}
export function intersection(a, b) {
  return union(
    a.flatMap((x) =>
      b
        .map((y) => [Math.max(x[0], y[0]), Math.min(x[1], y[1])])
        .filter((r) => r[0] <= r[1]),
    ),
  );
}
export function subtractOpen(a, b) {
  for (const e of union(b))
    a = a.flatMap((x) =>
      e[1] <= x[0] || e[0] >= x[1]
        ? [x]
        : [
            [x[0], Math.min(e[0], x[1])],
            [Math.max(e[1], x[0]), x[1]],
          ].filter((r) => r[0] <= r[1] && (r[1] <= e[0] || r[0] >= e[1])),
    );
  return union(a);
}
export async function derive() {
  const v = await sharedVirtual(ids[0]),
    c = sharedDomains(v.mesh, ids[0]);
  const boxes = definitions.bench.boxes.map(([x, y, z, sx, sy, sz]) => [
    x - sx / 2,
    x + sx / 2,
    y - sy / 2,
    y + sy / 2,
    z - 0.53 - sz / 2,
    z - 0.53 + sz / 2,
  ]);
  let regions = [[-0.08, 0.08]],
    lower = -0.08,
    upper = 0.08;
  const contact = [],
    exclusions = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const p = v.sample(frame / 30),
        b = boxes[0];
      const eligible = c.patches.upperBack.filter(
        (i) =>
          p[i].x >= b[0] && p[i].x <= b[1] && p[i].z >= b[4] && p[i].z <= b[5],
      );
      assert(eligible.length);
      const intervals = union(
        eligible.map((i) => [b[3] - 0.035 - p[i].y, b[3] + 0.035 - p[i].y]),
      );
      regions = intersection(regions, intervals);
      contact.push({ frame, eligible, intervals });
      for (const q of p) {
        lower = Math.max(lower, -0.008 - q.y);
        for (const b of boxes)
          if (
            q.x > b[0] + 0.015 &&
            q.x < b[1] - 0.015 &&
            q.z > b[4] + 0.015 &&
            q.z < b[5] - 0.015
          )
            exclusions.push([b[2] + 0.015 - q.y, b[3] - 0.015 - q.y]);
      }
      for (const side of ['left', 'right']) {
        const y = Math.min(
          ...c.patches['sole:' + side + '_foot'].map((i) => p[i].y),
        );
        lower = Math.max(lower, -0.008 - y);
        upper = Math.min(upper, 0.008 - y);
      }
    }
  } finally {
    v.close();
  }
  const excluded = union(exclusions),
    feasible = subtractOpen(intersection(regions, [[lower, upper]]), excluded);
  assert.equal(feasible.length, 1);
  assert(feasible[0][0] < feasible[0][1]);
  return {
    samples: 121,
    contact,
    wholeSkinAndSole: [lower, upper],
    benchPenetrationOpenExclusions: excluded,
    feasible,
    rootY: (feasible[0][0] + feasible[0][1]) / 2,
    selection:
      'midpoint of complete121 contact-union / floor / sole intersection minus whole-skin bench penetration exclusions; not minimum displacement or anatomy approval',
  };
}
