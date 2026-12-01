/** Independent virtual full-skin feasibility; no export/approval side effects. */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import { profileGoals } from './character-v2-profile-goals.mjs';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  supportIds,
  supportContract,
  supportPatches,
  penetration,
} from './character-v2-support-contracts.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
export async function measureSupport(id, v) {
  const contract = supportContract(id, profiles[id]),
    patches = supportPatches(v.mesh, contract),
    edges = meshEdges(v.mesh);
  const supports = contract.rules.map((r) => ({
    ...r,
    samples: 0,
    vertices: patches[r.patch].length,
    minimum: Infinity,
    maximum: -Infinity,
    maximumGap: 0,
  }));
  const firstCenters = new Map();
  const goals = profileGoals(v.actual.scene, profiles[id]);
  let maximumGroundPlanarDrift = 0;
  let minimumSkinY = Infinity,
    edgeRatio = 0,
    maximumPropPenetration = 0;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      goals.sample(f);
      minimumSkinY = Math.min(minimumSkinY, ...points.map((p) => p.y));
      for (const { pair, rest } of edges)
        edgeRatio = Math.max(
          edgeRatio,
          points[pair[0]].distanceTo(points[pair[1]]) / rest,
        );
      for (const p of points)
        for (const prop of contract.props)
          for (const box of prop.boxes)
            maximumPropPenetration = Math.max(
              maximumPropPenetration,
              penetration(p, box),
            );
      for (const r of supports)
        if (f / 120 >= r.from && f / 120 <= r.to) {
          r.samples++;
          if (r.ground) {
            const center = patches[r.patch]
              .reduce((sum, i) => sum.add(points[i]), new Vector3())
              .multiplyScalar(1 / patches[r.patch].length);
            const key = supports.indexOf(r);
            if (!firstCenters.has(key)) firstCenters.set(key, center.clone());
            const first = firstCenters.get(key);
            maximumGroundPlanarDrift = Math.max(
              maximumGroundPlanarDrift,
              Math.hypot(center.x - first.x, center.z - first.z),
            );
          }

          const candidates = patches[r.patch]
            .map((i) => points[i])
            .filter(
              (p) =>
                !r.bounds ||
                [0, 1, 2]
                  .filter((a) => a !== r.axis)
                  .every(
                    (a) =>
                      p.getComponent(a) >= r.bounds[a * 2] &&
                      p.getComponent(a) <= r.bounds[a * 2 + 1],
                  ),
            );
          const signed = candidates.map(
              (p) => p.getComponent(r.axis) - r.plane,
            ),
            distance = signed.length ? Math.min(...signed) : Infinity;
          r.minimum = Math.min(r.minimum, distance);
          r.maximum = Math.max(r.maximum, distance);
          r.maximumGap = Math.max(
            r.maximumGap,
            signed.length ? Math.min(...signed.map(Math.abs)) : Infinity,
          );
        }
    }
  } finally {
    v.close();
  }
  const authored = goals.finish();
  const failures = [...authored.failures];
  if (minimumSkinY < -0.008) failures.push('Whole-skin floor penetration');
  if (maximumGroundPlanarDrift > 0.008)
    failures.push('Ground patch planar drift');
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  if (maximumPropPenetration > 0.015)
    failures.push('Original 15mm rigid-prop penetration');
  for (const r of supports)
    if (
      !r.samples ||
      r.maximumGap > r.tolerance ||
      (r.ground &&
        (r.minimum < -0.008 ||
          r.maximum > 0.008 ||
          r.maximum - r.minimum >= 0.008))
    )
      failures.push('Physical support ' + r.patch + ' ' + r.from + '..' + r.to);
  return {
    id,
    status: failures.length
      ? 'infeasible-unchanged-source'
      : 'virtual-preflight-pass-not-exported',
    minimumSkinY,
    edgeRatio,
    maximumPropPenetration,
    maximumGroundPlanarDrift,
    supports,
    authoredGoals: authored.goals,
    failures,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const id of supportIds) {
    try {
      console.log(JSON.stringify(await preflightSupport(id)));
    } catch (error) {
      console.log(
        JSON.stringify({ id, status: 'preflight-error', error: error.message }),
      );
    }
  }

export async function preflightSupport(id) {
  return measureSupport(id, await virtualRetarget(id));
}
