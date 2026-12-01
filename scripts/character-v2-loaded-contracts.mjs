/** New-body semantic grip domains and original finite-cylinder equipment bounds. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4 } from 'three';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
export const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
export const loadedIds = Object.entries(profiles)
  .filter(
    ([id, p]) =>
      id !== 'dumbbell-shoulder-press' &&
      (p.equipment || p.sharedBar || p.landminePivot),
  )
  .map(([id]) => id)
  .sort();
assert.equal(loadedIds.length, 26);
export const standingDumbbellIds = loadedIds.filter(
  (id) =>
    profiles[id].equipment &&
    profiles[id].contacts.every((n) => n.endsWith('_foot')),
);
assert.equal(standingDumbbellIds.length, 11);
export const dumbbellSegments = [
  [-0.115, -0.065, 0.07],
  [-0.065, 0.065, 0.016],
  [0.065, 0.115, 0.07],
];
export function semanticDomains(mesh) {
  const hand = { left: [], right: [] },
    head = [];
  for (let i = 0; i < 26939; i++) {
    const w = {};
    for (let k = 0; k < 4; k++) {
      const a = mesh.geometry.attributes.skinWeight.getComponent(i, k);
      if (a > 0)
        w[
          mesh.skeleton.bones[
            mesh.geometry.attributes.skinIndex.getComponent(i, k)
          ].name
        ] = a;
    }
    for (const s of ['left', 'right'])
      if (
        Object.entries(w)
          .filter(
            ([n]) =>
              n === s + '_hand' ||
              new RegExp('^' + s + '_(thumb|index|middle|ring|little)_').test(
                n,
              ),
          )
          .reduce((sum, [, a]) => sum + a, 0) > 0.5
      )
        hand[s].push(i);
    if ((w.head ?? 0) > 0.5) head.push(i);
  }
  assert(hand.left.length > 0 && hand.right.length > 0 && head.length > 0);
  return { hand, head };
}
function cylinderDistance(p, lo, hi, r) {
  const a = Math.max(lo - p.x, p.x - hi),
    b = Math.hypot(p.y, p.z) - r;
  return (
    Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(Math.max(a, b), 0)
  );
}
export function equipmentDistance(p) {
  return Math.min(
    ...dumbbellSegments.map(([lo, hi, r]) => cylinderDistance(p, lo, hi, r)),
  );
}
export function polyDepth(p, segments = dumbbellSegments) {
  let maximum = 0;
  for (const [lo, hi, r] of segments) {
    if (p.x < lo || p.x > hi || Math.abs(p.y) > r || Math.abs(p.z) > r)
      continue;
    let d = Math.min(p.x - lo, hi - p.x);
    for (let j = 0; j < 12; j++) {
      const a = ((j + 0.5) * Math.PI) / 6;
      d = Math.min(
        d,
        r * Math.cos(Math.PI / 12) - p.y * Math.cos(a) - p.z * Math.sin(a),
      );
    }
    maximum = Math.max(maximum, d);
  }
  return maximum;
}
export function measureDumbbells(points, transforms, domains) {
  let worstBodyContact = null;
  let maximumGripGap = 0,
    minimumHeadClearance = Infinity,
    maximumBodyPenetration = 0;
  for (const [side, matrix] of Object.entries(transforms)) {
    const inverse = new Matrix4().copy(matrix).invert(),
      local = points.map((p) => p.clone().applyMatrix4(inverse)),
      own = new Set(domains.hand[side]);
    const gap = Math.min(
      ...domains.hand[side]
        .map((i) => local[i])
        .filter((p) => Math.abs(p.x) < 0.065)
        .map((p) => Math.abs(Math.hypot(p.y, p.z) - 0.016)),
    );
    maximumGripGap = Math.max(maximumGripGap, gap);
    minimumHeadClearance = Math.min(
      minimumHeadClearance,
      ...domains.head.map((i) => equipmentDistance(local[i])),
    );
    for (let i = 0; i < local.length; i++)
      if (!own.has(i)) {
        const depth = polyDepth(local[i]);
        if (depth > maximumBodyPenetration) {
          maximumBodyPenetration = depth;
          worstBodyContact = { side, vertex: i, local: local[i].toArray() };
        }
      }
  }
  return {
    maximumGripGap,
    minimumHeadClearance,
    maximumBodyPenetration,
    worstBodyContact,
  };
}
export function loadedSoles(mesh) {
  return anatomicalPatches(mesh, {
    rules: ['left', 'right'].map((s) => ({ patch: 'sole:' + s + '_foot' })),
  });
}
