/** Static physical floor predicates; only validated virtual trajectory boundary differs. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json'),
);
export async function measureCandidateFloor(id, v, { rootY = 0 } = {}) {
  const contract = contractFor(id, profiles[id]),
    m = v.mesh,
    patches = anatomicalPatches(v.mesh, contract),
    bones = new Map(m.skeleton.bones.map((b) => [b.name, b]));
  const ruleSamples = contract.rules.map(() => []),
    phaseAnchors = new Map(),
    articulationBase = new Map(),
    articulationMax = {};
  let minY = Infinity,
    maxPinnedPlanarDrift = 0,
    maxPairedBoneError = 0,
    maxSlidingBoneError = 0,
    maxSlidingSkinError = 0;
  const slideBase = new Map();
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const time = frame / 30,
        phase = frame / 120;
      const points = v.sample(time);
      minY = Math.min(minY, ...points.map((p) => p.y));
      contract.rules.forEach((rule, index) => {
        if (phase < rule.from || phase > rule.to) return;
        const ii = patches[rule.patch],
          low = Math.min(...ii.map((i) => points[i].y));
        ruleSamples[index].push(low);
        if (
          /^(sole|sideFoot|palm|patella|forearm):/.test(rule.patch) &&
          !rule.sliding
        ) {
          const center = ii
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / ii.length);
          if (!phaseAnchors.has(index)) phaseAnchors.set(index, center);
          const start = phaseAnchors.get(index);
          maxPinnedPlanarDrift = Math.max(
            maxPinnedPlanarDrift,
            Math.hypot(center.x - start.x, center.z - start.z),
          );
        }
      });
      for (const pair of contract.paired)
        maxPairedBoneError = Math.max(
          maxPairedBoneError,
          bones
            .get(pair.b)
            .getWorldPosition(new Vector3())
            .sub(bones.get(pair.a).getWorldPosition(new Vector3()))
            .distanceTo(new Vector3(...pair.offset)),
        );
      for (const slide of contract.sliding) {
        const position = bones.get(slide.bone).getWorldPosition(new Vector3()),
          amount = (1 - Math.cos(2 * Math.PI * phase)) / 2,
          expected = new Vector3(...slide.from)
            .lerp(new Vector3(...slide.to), amount)
            .add(new Vector3(0, -0.008360867388546467 + rootY, 0));
        maxSlidingBoneError = Math.max(
          maxSlidingBoneError,
          position.distanceTo(expected),
        );
        const patch = contract.rules.find(
            (r) => r.sliding && r.bone === slide.bone,
          ).patch,
          ii = patches[patch],
          center = ii
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / ii.length);
        if (frame === 0) slideBase.set(slide.bone, { center, expected });
        const start = slideBase.get(slide.bone),
          actualDelta = center.clone().sub(start.center),
          wantedDelta = expected.clone().sub(start.expected);
        maxSlidingSkinError = Math.max(
          maxSlidingSkinError,
          actualDelta.distanceTo(wantedDelta),
        );
      }
      for (const a of contract.articulations) {
        const q = bones.get(a.bone).quaternion.clone();
        if (frame === 0) articulationBase.set(a.bone, q);
        articulationMax[a.bone] = Math.max(
          articulationMax[a.bone] ?? 0,
          2 *
            Math.acos(
              Math.min(1, Math.abs(q.dot(articulationBase.get(a.bone)))),
            ),
        );
      }
    }
  } finally {
    v.close();
  }
  let lower = -0.08,
    upper = 0.08;
  const failures = [];
  lower = Math.max(lower, -0.008 - minY);
  const supports = contract.rules.map((rule, index) => {
    const values = ruleSamples[index];
    assert(values.length > 0, 'No samples in declared support phase');
    const lo = Math.min(...values),
      hi = Math.max(...values);
    lower = Math.max(lower, -0.008 - lo);
    upper = Math.min(upper, 0.008 - hi);
    if (hi - lo >= 0.008) failures.push(rule.patch + ' vertical contact drift');
    return {
      ...rule,
      vertices: patches[rule.patch].length,
      samples: values.length,
      minimumY: lo,
      maximumY: hi,
      driftMeters: hi - lo,
    };
  });
  if (maxPinnedPlanarDrift >= 0.008)
    failures.push('Pinned anatomical patch planar drift');
  if (contract.paired.length)
    failures.push('Paired actual surface-to-surface contact proof pending');
  if (maxPairedBoneError > 0.005)
    failures.push('Paired source support separation');
  if (maxSlidingBoneError > 0.005 || maxSlidingSkinError > 0.007)
    failures.push('Source sliding contact trajectory');
  for (const a of contract.articulations)
    if (
      articulationMax[a.bone] < a.minRadians ||
      articulationMax[a.bone] > (a.maxRadians ?? Infinity)
    )
      failures.push('Source articulation ' + a.bone);
  if (lower > upper)
    failures.push('No constant-root whole-skin/support feasibility interval');
  const additionalRootY =
    lower <= upper
      ? lower <= 0 && upper >= 0
        ? 0
        : (lower + upper) / 2
      : null;
  return {
    id,
    family: contract.family,
    supports,
    minimumSkinY: minY,
    rootInterval: { lower, upper, rootY: additionalRootY, budgetMeters: 0.08 },
    maximumPinnedPlanarDriftMeters: maxPinnedPlanarDrift,
    maximumPairedBoneErrorMeters: maxPairedBoneError,
    maximumSlidingBoneErrorMeters: maxSlidingBoneError,
    maximumSlidingSkinErrorMeters: maxSlidingSkinError,
    articulations: articulationMax,
    elevatedPairedBones: contract.elevatedPairedBones,
    failures,
  };
}
