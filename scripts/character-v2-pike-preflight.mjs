/** Root selected analytically from every phase's unchanged upper-body constraints. */
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { pikeId, pikeVirtual } from './character-v2-pike-virtual.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
export const reserve = 0.00002;
export function reachInterval(hip, knee, foot) {
  const upper = hip.distanceTo(knee),
    lower = knee.distanceTo(foot),
    d = hip.clone().sub(foot);
  const square = (upper + lower - reserve) ** 2 - d.x * d.x - d.z * d.z;
  assert(square > 0, 'No robust pinned-ankle reach interval');
  const span = Math.sqrt(square);
  return {
    lower: -d.y - span,
    upper: -d.y + span,
    inner: Math.abs(upper - lower) + reserve,
  };
}
export function fixedPikeRoot(points, patches, fixed) {
  assert(fixed.size > 0, 'Empty fixed upper-body field');
  let lower = -Infinity,
    upper = 0;
  for (const i of fixed)
    lower = Math.max(lower, -0.008 + reserve - points[i].y);
  for (const side of ['left', 'right']) {
    const ids = patches['palm:' + side + '_hand'];
    assert(
      ids?.length && ids.every((i) => fixed.has(i)),
      'Palms must retain their exact leg-independent field',
    );
    const y = Math.min(...ids.map((i) => points[i].y));
    lower = Math.max(lower, -0.008 + reserve - y);
    upper = Math.min(upper, 0.008 - reserve - y);
  }
  return { lower, upper };
}
export async function derivePike() {
  const v = await virtualRetarget(pikeId),
    contract = supportContract(pikeId, profiles[pikeId]);
  assert.equal(profiles[pikeId].kind ?? 'repetition', 'repetition');
  assert(
    contract.rules.every(
      (r) => r.ground && r.axis === 1 && r.plane === 0 && r.tolerance === 0.008,
    ),
  );
  const patches = supportPatches(v.mesh, contract),
    fixed = new Set();
  for (let i = 0; i < 26939; i++) {
    let influence = 0;
    for (let k = 0; k < 4; k++) {
      const n =
        v.mesh.skeleton.bones[
          v.mesh.geometry.attributes.skinIndex.getComponent(i, k)
        ].name;
      if (/^(left|right)_(thigh|shin|foot)$/.test(n))
        influence += v.mesh.geometry.attributes.skinWeight.getComponent(i, k);
    }
    if (influence === 0) fixed.add(i);
  }
  let lower = -Infinity,
    upper = 0,
    originalLower = -Infinity,
    originalUpper = Infinity;
  const inner = [];
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30),
        r = fixedPikeRoot(points, patches, fixed);
      lower = Math.max(lower, r.lower);
      upper = Math.min(upper, r.upper);
      originalLower = Math.max(
        originalLower,
        -0.008 - Math.min(...points.map((p) => p.y)),
      );
      for (const ids of Object.values(patches)) {
        const y = Math.min(...ids.map((i) => points[i].y));
        originalLower = Math.max(originalLower, -0.008 - y);
        originalUpper = Math.min(originalUpper, 0.008 - y);
      }
      for (const side of ['left', 'right']) {
        const get = (n) =>
          v.source.scene
            .getObjectByName(side + '_' + n)
            .getWorldPosition(new Vector3());
        const h = get('thigh'),
          k = get('shin'),
          a = get('foot'),
          reach = reachInterval(h, k, a);
        lower = Math.max(lower, reach.lower);
        upper = Math.min(upper, reach.upper);
        inner.push({ h: h.toArray(), a: a.toArray(), inner: reach.inner });
      }
    }
  } finally {
    v.close();
  }
  assert(
    Number.isFinite(lower) && lower < upper,
    'No bounded pike root interval',
  );
  const rootY = (lower + upper) / 2;
  for (const row of inner)
    assert(
      new Vector3(...row.h)
        .add(new Vector3(0, rootY, 0))
        .distanceTo(new Vector3(...row.a)) > row.inner,
      'Inner reach sphere excludes selected root',
    );
  const report = await measureSupportRoot(
    pikeId,
    await pikeVirtual(pikeId, rootY),
  );
  return {
    id: pikeId,
    rootY,
    rootInterval: { lower, upper },
    originalRootInterval: {
      lower: originalLower,
      upper: originalUpper,
      feasible: originalLower <= originalUpper,
    },
    fixedVertices: fixed.size,
    morphReference: 'original-canonical-before-IK',
    predictionReserveMeters: reserve,
    selection:
      'midpoint of complete fixed upper-body floor/palm and outer pinned-ankle reach intersection; exact original knee-plane IK, inner reach independently verified; not a pose-change minimum',
    ...report,
  };
}
