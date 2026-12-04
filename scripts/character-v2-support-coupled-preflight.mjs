/** Exact foot-pitch feasible arcs at the fixed-knee shin-sphere equator. */
import assert from 'node:assert/strict';
import {
  supportCoupledVirtual,
  coupledId,
} from './character-v2-support-coupled-virtual.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import {
  trigPositive,
  intersection,
  union,
} from './character-v2-load-stance.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
export const reserve = 0.00002;
export function coefficients(zero, half, full) {
  const c = (zero + full) / 2;
  return { a: zero - c, b: half - c, c };
}
export function supportPitchArcs(rows, patches) {
  const maximum = 2 * Math.PI;
  let arcs = [[Math.PI, 1.5 * Math.PI]];
  for (const { a, b, c } of rows) {
    arcs = intersection(arcs, trigPositive(a, b, c + 0.008 - reserve, maximum));
    if (!arcs.length) return [];
  }
  for (const ids of Object.values(patches)) {
    assert(ids.length > 0, 'Missing fixed contact patch');
    const contact = union(
      ids.flatMap((i) => {
        const { a, b, c } = rows[i];
        return trigPositive(-a, -b, 0.008 - reserve - c, maximum);
      }),
    );
    arcs = intersection(arcs, contact);
  }
  return arcs;
}
export async function deriveCoupled() {
  const basis = await Promise.all(
    [0, Math.PI / 2, Math.PI].map((a) => supportCoupledVirtual(coupledId, a)),
  );
  const contract = supportContract(coupledId, profiles[coupledId]);
  assert(
    contract.rules.every(
      (r) => r.ground && r.axis === 1 && r.plane === 0 && r.tolerance === 0.008,
    ),
  );
  const patches = supportPatches(basis[0].mesh, contract);
  let allowed = [[Math.PI, 1.5 * Math.PI]],
    rowsAtZero = null;
  try {
    for (let f = 0; f <= 120; f++) {
      const sets = basis.map((v) => v.sample(f / 30));
      const rows = sets[0].map((p, i) =>
        coefficients(p.y, sets[1][i].y, sets[2][i].y),
      );
      if (!f) rowsAtZero = rows;
      allowed = intersection(allowed, supportPitchArcs(rows, patches));
    }
  } finally {
    basis.forEach((v) => v.close());
  }
  const arc = allowed[0];
  assert(arc, 'No analytic coupled contact construction');
  const footPitch = (arc[0] + arc[1]) / 2;
  const v = await supportCoupledVirtual(coupledId, footPitch),
    points = v.sample(0);
  const affineResidual = Math.max(
    ...points.map((p, i) => {
      const { a, b, c } = rowsAtZero[i];
      return Math.abs(
        p.y - (a * Math.cos(footPitch) + b * Math.sin(footPitch) + c),
      );
    }),
  );
  assert(affineResidual < reserve, 'Analytic skin model reserve exceeded');
  const measured = await measureSupportRoot(coupledId, v);
  return {
    id: coupledId,
    ankleHeightMode: 'fixed-knee-shin-sphere-equator',
    footPitch,
    footPitchChangeRadians: footPitch - Math.PI,
    domain: [Math.PI, 1.5 * Math.PI],
    allowed,
    selection:
      'midpoint of first complete pitch-feasible arc at exact fixed-knee shin-sphere equator; not a global pose-change minimum',
    predictionReserveMeters: reserve,
    affineResidualMeters: affineResidual,
    ...measured,
  };
}
