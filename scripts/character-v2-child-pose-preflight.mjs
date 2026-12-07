/** Root from fixed non-foot constraints; complete analytic bilateral foot pitch arcs. */
import assert from 'node:assert/strict';
import {
  childPoseVirtual,
  childPoseId,
} from './character-v2-child-pose-virtual.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import {
  coefficients,
  supportPitchArcs,
  reserve,
} from './character-v2-support-coupled-preflight.mjs';
import { intersection } from './character-v2-load-stance.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
export { coefficients, supportPitchArcs, reserve };
export function fixedRootInterval(points, patches, fixed) {
  let lower = -Infinity,
    upper = Infinity;
  assert(fixed.length > 0);
  for (const i of fixed)
    lower = Math.max(lower, -0.008 + reserve - points[i].y);
  for (const [name, ids] of Object.entries(patches)) {
    if (name.startsWith('dorsalFoot:')) continue;
    const witnesses = ids.filter((i) => fixed.includes(i));
    if (!witnesses.length) continue; // This original patch remains constrained in the complete pitch arcs.
    const y = Math.min(...witnesses.map((i) => points[i].y));
    lower = Math.max(lower, -0.008 + reserve - y);
    upper = Math.min(upper, 0.008 - reserve - y);
  }
  return { lower, upper };
}
export async function deriveChildPose() {
  const basis = [];
  for (const angle of [0, Math.PI / 2, Math.PI])
    basis.push(await childPoseVirtual(childPoseId, 0, angle));
  assert.equal(profiles[childPoseId].kind, 'hold');
  const contract = supportContract(childPoseId, profiles[childPoseId]);
  assert(
    contract.rules.every(
      (r) => r.ground && r.axis === 1 && r.plane === 0 && r.tolerance === 0.008,
    ),
  );
  const patches = supportPatches(basis[0].mesh, contract),
    fixed = [];
  for (let i = 0; i < 26939; i++) {
    let influence = 0;
    for (let k = 0; k < 4; k++) {
      const bone =
        basis[0].mesh.skeleton.bones[
          basis[0].mesh.geometry.attributes.skinIndex.getComponent(i, k)
        ].name;
      if (['left_foot', 'right_foot'].includes(bone))
        influence += basis[0].mesh.geometry.attributes.skinWeight.getComponent(
          i,
          k,
        );
    }
    if (influence === 0) fixed.push(i);
  }
  let lower = -Infinity,
    upper = Infinity,
    originalLower = -Infinity,
    originalUpper = Infinity;
  let rootY,
    rowsAtZero = null,
    allowed = [[Math.PI, 1.5 * Math.PI]],
    phaseCoefficientVariation = 0;
  try {
    // Two bounded-memory passes: derive the root, then intersect every phase's complete arcs.
    // Never retain121 full-skin coefficient arrays or assume exact floating-point hold equality.
    for (let f = 0; f <= 120; f++) {
      const zero = basis[0].sample(f / 30),
        original = basis[2].sample(f / 30);
      const interval = fixedRootInterval(zero, patches, fixed);
      lower = Math.max(lower, interval.lower);
      upper = Math.min(upper, interval.upper);
      originalLower = Math.max(
        originalLower,
        -0.008 - Math.min(...original.map((p) => p.y)),
      );
      for (const ids of Object.values(patches)) {
        const y = Math.min(...ids.map((i) => original[i].y));
        originalLower = Math.max(originalLower, -0.008 - y);
        originalUpper = Math.min(originalUpper, 0.008 - y);
      }
    }
    assert(
      Number.isFinite(lower) && Number.isFinite(upper) && lower < upper,
      'No bounded fixed non-foot root interval',
    );
    rootY = (lower + upper) / 2;
    for (let f = 0; f <= 120; f++) {
      const sets = basis.map((v) => v.sample(f / 30));
      const rows = sets[0].map((p, i) =>
        coefficients(p.y, sets[1][i].y, sets[2][i].y),
      );
      if (!f) rowsAtZero = rows;
      for (let i = 0; i < rows.length; i++)
        phaseCoefficientVariation = Math.max(
          phaseCoefficientVariation,
          Math.abs(rows[i].a - rowsAtZero[i].a) +
            Math.abs(rows[i].b - rowsAtZero[i].b) +
            Math.abs(rows[i].c - rowsAtZero[i].c),
        );
      allowed = intersection(
        allowed,
        supportPitchArcs(
          rows.map((r) => ({ ...r, c: r.c + rootY })),
          patches,
        ),
      );
    }
  } finally {
    basis.forEach((v) => v.close());
  }
  assert(allowed.length, 'No complete bilateral foot arc');
  const footPitch = (allowed[0][0] + allowed[0][1]) / 2;
  const v = await childPoseVirtual(childPoseId, rootY, footPitch),
    points = v.sample(0);
  const affineResidual = Math.max(
    ...points.map((p, i) => {
      const { a, b, c } = rowsAtZero[i];
      return Math.abs(
        p.y - (a * Math.cos(footPitch) + b * Math.sin(footPitch) + c + rootY),
      );
    }),
  );
  assert(
    affineResidual + phaseCoefficientVariation < reserve,
    'Analytic skin reserve exceeded',
  );
  const measured = await measureSupportRoot(childPoseId, v);
  return {
    id: childPoseId,
    rootY,
    rootInterval: { lower, upper },
    originalRootInterval: {
      lower: originalLower,
      upper: originalUpper,
      feasible: originalLower <= originalUpper,
    },
    footPitch,
    footPitchChangeRadians: footPitch - Math.PI,
    domain: [Math.PI, 1.5 * Math.PI],
    allowed,
    fixedVertices: fixed.length,
    selection:
      'midpoint of complete fixed non-foot root interval, then midpoint of first full-skin pitch-feasible arc; not a pose-change minimum',
    predictionReserveMeters: reserve,
    affineResidualMeters: affineResidual,
    phaseCoefficientVariationMeters: phaseCoefficientVariation,
    ...measured,
  };
}
