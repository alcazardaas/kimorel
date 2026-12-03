/** Complete constructive candidate check after exact analytic selection, never an offset search. */
import { Vector3 } from 'three';
import { measureSupport } from './character-v2-support-preflight.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { supportRootVirtual } from './character-v2-support-root-virtual.mjs';
export async function measureSupportRoot(id, v) {
  const c = supportContract(id, profiles[id]),
    patches = supportPatches(v.mesh, c),
    sample = v.sample,
    first = new Map();
  let maximumPhasePlanarDrift = 0;
  v.sample = (time) => {
    const points = sample(time);
    c.rules.forEach((r, index) => {
      if (time / 4 < r.from || time / 4 > r.to) return;
      const center = patches[r.patch]
        .reduce((sum, i) => sum.add(points[i]), new Vector3())
        .multiplyScalar(1 / patches[r.patch].length);
      if (!first.has(index)) first.set(index, center.clone());
      maximumPhasePlanarDrift = Math.max(
        maximumPhasePlanarDrift,
        Math.hypot(
          center.x - first.get(index).x,
          center.z - first.get(index).z,
        ),
      );
    });
    return points;
  };
  const r = await measureSupport(id, v);
  if (maximumPhasePlanarDrift > 0.008)
    r.failures.push('Fixed floor/box phase patch planar drift');
  return {
    ...r,
    status: r.failures.length
      ? 'corrective-preflight-rejected'
      : 'virtual-preflight-pass-not-exported',
    samples: 121,
    edges: 78222,
    maximumPhasePlanarDrift,
    minimumReachMargin: Number.isFinite(v.minimumReachMargin)
      ? v.minimumReachMargin
      : null,
  };
}
export async function preflightSupportRoot(id, rootY, pinRight) {
  return measureSupportRoot(id, await supportRootVirtual(id, rootY, pinRight));
}
