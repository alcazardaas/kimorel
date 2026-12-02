/** New-body finite-shaft, real palm, plate/pad and raised-support contracts. */
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { triangleDistance } from './barbell-qa.mjs';
import { semanticDomains, profiles } from './character-v2-loaded-contracts.mjs';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
export const sharedIds = Object.entries(profiles)
  .filter(([, p]) => p.sharedBar || p.landminePivot)
  .map(([id]) => id)
  .sort();
assert.equal(sharedIds.length, 10);
export function sharedDomains(mesh, id) {
  const profile = profiles[id],
    domains = semanticDomains(mesh),
    names = ['sole:left_foot', 'sole:right_foot'];
  if (
    [
      'barbell-back-squat',
      'barbell-good-morning',
      'barbell-bench-press',
      'hip-thrust',
    ].includes(id)
  )
    names.push('upperBack');
  if (id === 'barbell-bench-press') names.push('chestFront', 'sacrum');
  if (id === 'hip-thrust') names.push('pelvisFront');
  const patches = anatomicalPatches(mesh, {
    rules: names.map((patch) => ({ patch })),
  });
  const position = mesh.geometry.attributes.position;
  if (id === 'barbell-front-squat') patches.rackFront = [];
  if (id === 'barbell-bench-press') patches.headBack = [];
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
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    if (
      patches.rackFront &&
      Math.abs(x) < 0.32 &&
      y > 1.3 &&
      y < 1.53 &&
      z > 0.06 &&
      (w.chest ?? 0) +
        (w.left_clavicle ?? 0) +
        (w.right_clavicle ?? 0) +
        (w.left_upper_arm ?? 0) +
        (w.right_upper_arm ?? 0) >
        0.5
    )
      patches.rackFront.push(i);
    if (
      patches.headBack &&
      Math.abs(x) < 0.09 &&
      y > 1.62 &&
      y < 1.83 &&
      z < -0.06 &&
      (w.head ?? 0) > 0.5
    )
      patches.headBack.push(i);
  }
  for (const [n, ids] of Object.entries(patches))
    assert(ids.length, 'Empty fixed shared-load anatomy ' + n);
  const hands = new Set(
    profile.landminePivot
      ? domains.hand.right
      : [...domains.hand.left, ...domains.hand.right],
  );
  const sets = Object.fromEntries(
      Object.entries(patches).map(([n, ids]) => [n, new Set(ids)]),
    ),
    index = mesh.geometry.index,
    triangles = [];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [0, 1, 2].map((k) => index.getX(i + k));
    triangles.push({
      ids,
      hand: ids.every((i) => hands.has(i)),
      domains: Object.fromEntries(
        Object.entries(sets).map(([n, set]) => [
          n,
          ids.every((i) => set.has(i)),
        ]),
      ),
    });
  }
  return { id, profile, domains, patches, triangles };
}
function boundsDistance(points, lo, hi) {
  const min = [0, 1, 2].map((a) =>
      Math.min(...points.map((p) => p.getComponent(a))),
    ),
    max = [0, 1, 2].map((a) =>
      Math.max(...points.map((p) => p.getComponent(a))),
    );
  return Math.hypot(
    Math.max(0, lo - max[0], min[0] - hi),
    Math.max(0, min[1], -max[1]),
    Math.max(0, min[2], -max[2]),
  );
}
export function sharedFrame(points, loadMatrix, context, phase) {
  const { profile, domains, patches, triangles } = context,
    inverse = loadMatrix.clone().invert(),
    local = points.map((p) => p.clone().applyMatrix4(inverse)),
    shaftA = new Vector3(profile.landminePivot ? 0 : -0.75, 0, 0),
    shaftB = new Vector3(profile.landminePivot ? 1.8 : 0.75, 0, 0);
  let minimumShaftClearance = Infinity,
    minimumPlateClearance = Infinity,
    minimumPadClearance = Infinity,
    maximumHandGap = 0;
  const contactNames = profile.barSurfaceContacts?.length
    ? [
        profile.barPad
          ? 'pelvisFront'
          : phase >= 0 &&
              ['barbell-back-squat', 'barbell-good-morning'].includes(
                context.id,
              )
            ? 'upperBack'
            : context.id === 'barbell-front-squat'
              ? 'rackFront'
              : 'chestFront',
      ]
    : [];
  const contacts = Object.fromEntries(contactNames.map((n) => [n, Infinity]));
  for (const item of triangles) {
    const p = item.ids.map((i) => local[i]),
      bound = boundsDistance(p, shaftA.x, shaftB.x);
    let distance;
    if (bound <= 0.1) {
      distance = triangleDistance(...p, shaftA, shaftB);
      if (!item.hand)
        minimumShaftClearance = Math.min(
          minimumShaftClearance,
          distance - 0.012,
        );
    } else if (!item.hand)
      minimumShaftClearance = Math.min(minimumShaftClearance, bound - 0.012);
    if (profile.landminePivot) {
      const bound = boundsDistance(p, 1.4, 1.45),
        d =
          bound > 0.15
            ? bound
            : triangleDistance(
                ...p,
                new Vector3(1.4, 0, 0),
                new Vector3(1.45, 0, 0),
              );
      minimumPlateClearance = Math.min(minimumPlateClearance, d - 0.13);
    }
    if (profile.barPad && !item.hand) {
      const bound = boundsDistance(p, -0.25, 0.25),
        d =
          bound > 0.08
            ? bound
            : triangleDistance(
                ...p,
                new Vector3(-0.25, 0, 0),
                new Vector3(0.25, 0, 0),
              );
      minimumPadClearance = Math.min(minimumPadClearance, d - 0.05);
    }
    for (const name of contactNames)
      if (item.domains[name]) {
        const d = profile.barPad
          ? triangleDistance(
              ...p,
              new Vector3(-0.25, 0, 0),
              new Vector3(0.25, 0, 0),
            )
          : (distance ?? triangleDistance(...p, shaftA, shaftB));
        contacts[name] = Math.min(
          contacts[name],
          Math.abs(d - (profile.barPad ? 0.05 : 0.012)),
        );
      }
  }
  if (!profile.landminePivot)
    minimumPlateClearance = 0.62 - Math.max(...local.map((p) => Math.abs(p.x)));
  for (const side of profile.landminePivot ? ['right'] : ['left', 'right']) {
    const center = profile.landminePivot
        ? 1.79
        : (side === 'left' ? 1 : -1) * (profile.barGripSpan ?? 0.33),
      lo = profile.landminePivot ? 0 : -0.75,
      hi = profile.landminePivot ? 1.8 : 0.75;
    const gap = Math.min(
      ...domains.hand[side]
        .map((i) => local[i])
        .filter((p) => Math.abs(p.x - center) < 0.065 && p.x >= lo && p.x <= hi)
        .map((p) => Math.abs(Math.hypot(p.y, p.z) - 0.012)),
    );
    maximumHandGap = Math.max(maximumHandGap, gap);
  }
  const support = [];
  if (context.id === 'barbell-bench-press')
    support.push(
      ['sacrum', 'flat-bench', 0],
      ['upperBack', 'flat-bench', 0],
      ['headBack', 'flat-bench', 5],
    );
  if (context.id === 'hip-thrust') support.push(['upperBack', 'bench', 0]);
  let maximumSupportGap = 0,
    maximumPropPenetration = 0;
  const boxes =
    context.actualPropBoxes ??
    (profile.props ?? []).flatMap((instance) =>
      definitions[instance.id].boxes.map(([x, y, z, sx, sy, sz], index) => ({
        id: instance.id,
        index,
        bounds: [
          x + instance.translation[0] - sx / 2,
          x + instance.translation[0] + sx / 2,
          y + instance.translation[1] - sy / 2,
          y + instance.translation[1] + sy / 2,
          z + instance.translation[2] - sz / 2,
          z + instance.translation[2] + sz / 2,
        ],
      })),
    );
  for (const p of points)
    for (const { bounds: b } of boxes)
      if (
        p.x > b[0] &&
        p.x < b[1] &&
        p.y > b[2] &&
        p.y < b[3] &&
        p.z > b[4] &&
        p.z < b[5]
      )
        maximumPropPenetration = Math.max(
          maximumPropPenetration,
          Math.min(
            p.x - b[0],
            b[1] - p.x,
            p.y - b[2],
            b[3] - p.y,
            p.z - b[4],
            b[5] - p.z,
          ),
        );
  for (const [name, id, index] of support) {
    const b = boxes.find((box) => box.id === id && box.index === index).bounds;
    const gap = Math.min(
      ...patches[name]
        .map((i) => points[i])
        .filter((p) => p.x >= b[0] && p.x <= b[1] && p.z >= b[4] && p.z <= b[5])
        .map((p) => Math.abs(p.y - b[3])),
    );
    maximumSupportGap = Math.max(maximumSupportGap, gap);
  }
  return {
    minimumShaftClearance,
    minimumPlateClearance,
    minimumPadClearance: profile.barPad ? minimumPadClearance : null,
    maximumHandGap,
    contacts,
    maximumSupportGap,
    maximumPropPenetration,
  };
}
