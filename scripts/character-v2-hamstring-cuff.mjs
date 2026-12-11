/** Exact cuff-center axial feasibility with original marker, tube and source bones. */
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
import { profiles } from './character-v2-loaded-contracts.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import { bodyDatum } from './character-v2-shared-preflight.mjs';
import {
  attachmentDomains,
  attachmentPreflight,
} from './character-v2-band-attachments-preflight.mjs';
export const cuffId = 'seated-band-hamstring-curl';
export function unionIntervals(input, mergeTouching = true) {
  assert(
    input.every(
      (r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite),
    ),
    'Finite interval pairs required',
  );
  const result = [];
  for (const [lo, hi] of input
    .filter(([lo, hi]) => lo <= hi)
    .sort((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && (mergeTouching ? lo <= last[1] : lo < last[1]))
      last[1] = Math.max(last[1], hi);
    else result.push([lo, hi]);
  }
  return result;
}
export function intersectIntervals(a, b) {
  return unionIntervals(
    a.flatMap(([lo, hi]) =>
      b.map(([x, y]) => [Math.max(lo, x), Math.min(hi, y)]),
    ),
  );
}
export function excludeOpenIntervals(input, excluded) {
  let result = input.map((x) => [...x]);
  for (const [lo, hi] of unionIntervals(excluded, false)) {
    result = result.flatMap(([a, b]) => {
      if (hi <= a || lo >= b) return [[a, b]];
      const next = [];
      if (a <= lo) next.push([a, lo]);
      if (hi <= b) next.push([hi, b]);
      return next;
    });
  }
  return result;
}
export function phaseCuffIntervals(
  local,
  domain,
  { gap = 0.025, penetration = 0.003 } = {},
) {
  const center = profiles[cuffId].elasticBand.attachments[0].strap.center;
  const inner = [0.145, 0.205],
    halfAxial = 0.045 / 2,
    slab = halfAxial + 0.01;
  const contact = unionIntervals(
    domain.flatMap((i) => {
      const p = local[i],
        distance = Math.abs(
          Math.min(
            inner[0] / 2 - Math.abs(p.x - center[0]),
            inner[1] / 2 - Math.abs(p.z - center[2]),
          ),
        );
      return distance <= gap
        ? [[p.y - center[1] - slab, p.y - center[1] + slab]]
        : [];
    }),
  );
  let bestPossibleGap = Infinity;
  let bestPossibleWitness = null;
  for (const i of domain) {
    const p = local[i],
      distance = Math.abs(
        Math.min(
          inner[0] / 2 - Math.abs(p.x - center[0]),
          inner[1] / 2 - Math.abs(p.z - center[2]),
        ),
      );
    const lo = p.y - center[1] - slab,
      hi = p.y - center[1] + slab;
    if (
      Math.max(lo, -halfAxial) <= Math.min(hi, halfAxial) &&
      distance < bestPossibleGap
    ) {
      bestPossibleGap = distance;
      bestPossibleWitness = {
        vertex: i,
        point: p.toArray(),
        axialEligibleInterval: [lo, hi],
      };
    }
  }
  const forbidden = [];
  for (const p of local)
    for (const box of definitions['band-shin-strap'].boxes) {
      const dx = box[3] / 2 - Math.abs(p.x - center[0] - box[0]),
        dz = box[5] / 2 - Math.abs(p.z - center[2] - box[2]);
      if (dx > penetration && dz > penetration) {
        const half = box[4] / 2 - penetration;
        forbidden.push([
          p.y - center[1] - box[1] - half,
          p.y - center[1] - box[1] + half,
        ]);
      }
    }
  return {
    contact,
    bestPossibleGap,
    bestPossibleWitness,
    forbidden: unionIntervals(forbidden, false),
    feasible: excludeOpenIntervals(
      intersectIntervals([[-halfAxial, halfAxial]], contact),
      forbidden,
    ),
  };
}
export async function deriveCuff() {
  const original = await attachmentPreflight(cuffId, { physical: false });
  assert(original.rootInterval.feasible);
  const rootY = (original.rootInterval.lower + original.rootInterval.upper) / 2;
  const originalPhysical = await attachmentPreflight(cuffId, { rootY });
  assert.deepEqual(originalPhysical.failures, ['cuff gap25mm']);
  const v = await bandVirtual(cuffId),
    spec = profiles[cuffId].elasticBand.attachments,
    domain = attachmentDomains(v.mesh, spec)[0];
  assert.equal(domain.length, 979);
  let intervals = [[-0.0225, 0.0225]],
    contactOnly = intervals.map((x) => [...x]);
  const phases = [];
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30),
        bone = v.source.scene.getObjectByName('right_shin'),
        origin = bone
          .getWorldPosition(new Vector3())
          .add(new Vector3(0, bodyDatum + rootY, 0)),
        inverse = bone.getWorldQuaternion(new Quaternion()).invert();
      const local = points.map((p) =>
        p
          .clone()
          .add(new Vector3(0, rootY, 0))
          .sub(origin)
          .applyQuaternion(inverse),
      );
      const phase = phaseCuffIntervals(local, domain);
      intervals = intersectIntervals(intervals, phase.feasible);
      contactOnly = intersectIntervals(contactOnly, phase.contact);
      phases.push({
        frame: f,
        ...phase,
        cumulative: intervals.map((x) => [...x]),
      });
    }
  } finally {
    v.close();
  }
  return {
    id: cuffId,
    construction:
      'complete-axial-cuff-contact-union-minus-whole-skin-penetration',
    rootY,
    rootDerivation: original.rootInterval,
    originalPhysical,
    markerAxialRange: [-0.0225, 0.0225],
    domainVertices: domain.length,
    intervals,
    contactOnlyIntervals: contactOnly,
    phases,
    constructionStatus:
      'tested-axial-family-rejected-not-general-impossibility',
    feasible: intervals.some(([lo, hi]) => hi > lo),
    originalSourceUnchanged: true,
  };
}
export function assertCuffCertificate(value) {
  assert.equal(value.id, cuffId);
  assert.equal(value.domainVertices, 979);
  assert.equal(value.phases.length, 121);
  assert.deepEqual(value.markerAxialRange, [-0.0225, 0.0225]);
  assert.equal(
    value.rootY,
    (value.rootDerivation.lower + value.rootDerivation.upper) / 2,
  );
  let result = [[-0.0225, 0.0225]],
    contactOnly = result.map((x) => [...x]);
  for (const [f, row] of value.phases.entries()) {
    assert.equal(row.frame, f);
    const feasible = excludeOpenIntervals(
      intersectIntervals(
        value.markerAxialRange.length ? [value.markerAxialRange] : [],
        row.contact,
      ),
      row.forbidden,
    );
    assert.deepEqual(feasible, row.feasible);
    result = intersectIntervals(result, feasible);
    contactOnly = intersectIntervals(contactOnly, row.contact);
    assert.deepEqual(result, row.cumulative);
    assert(Number.isFinite(row.bestPossibleGap) && row.bestPossibleGap >= 0);
  }
  assert.deepEqual(result, value.intervals);
  assert.deepEqual(contactOnly, value.contactOnlyIntervals);
  assert.equal(
    value.feasible,
    result.some(([lo, hi]) => hi > lo),
  );
  assert.deepEqual(value.originalPhysical.failures, ['cuff gap25mm']);
  assert(value.phases[37].bestPossibleGap > 0.025);
  assert.deepEqual(
    intersectIntervals([value.markerAxialRange], value.phases[37].contact),
    [],
  );
  assert.equal(value.feasible, false);
  return value;
}
