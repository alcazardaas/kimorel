/** Fixed new-body surfaces and unchanged source physical support bounds. */
import assert from 'node:assert/strict';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
import { profiles, semanticDomains } from './character-v2-loaded-contracts.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
export const supportedLoadIds = [
  'dumbbell-chest-fly',
  'dumbbell-floor-press',
  'dumbbell-pullover',
  'lying-triceps-extension',
  'side-lying-dumbbell-external-rotation',
];
export function supportedContract(id) {
  assert(supportedLoadIds.includes(id), 'Unsupported supported load');
  const p = profiles[id],
    side = id.startsWith('side-lying-'),
    bench = !!p.props;
  const props = (p.props ?? []).map((instance) => ({
    ...instance,
    boxes: definitions[instance.id].boxes.map(([x, y, z, sx, sy, sz]) => [
      x + instance.translation[0] - sx / 2,
      x + instance.translation[0] + sx / 2,
      y + instance.translation[1] - sy / 2,
      y + instance.translation[1] + sy / 2,
      z + instance.translation[2] - sz / 2,
      z + instance.translation[2] + sz / 2,
    ]),
  }));
  const floor = (patch) => ({
    patch,
    plane: 0,
    tolerance: 0.008,
    from: 0,
    to: 1,
  });
  const rules = side
    ? ['pelvisSide', 'shoulderSide', 'sideFoot:left_foot', 'lowerLegSide'].map(
        floor,
      )
    : ['sole:left_foot', 'sole:right_foot'].map(floor);
  if (!side) {
    if (bench) {
      assert.deepEqual(
        p.surfaceContacts.map((r) => [
          r.prop,
          r.box ?? 0,
          r.axis,
          r.from,
          r.to,
        ]),
        [
          ['flat-bench', 0, 1, 0, 1],
          ['flat-bench', 5, 1, 0, 1],
        ],
      );
      for (const [patch, box] of [
        ['sacrum', 0],
        ['back', 0],
        ['headBack', 5],
      ]) {
        const bounds = props[0].boxes[box];
        rules.push({
          patch,
          plane: bounds[3],
          tolerance: 0.035,
          from: 0,
          to: 1,
          bounds,
        });
      }
    } else rules.push(...['sacrum', 'back'].map(floor));
  }
  return {
    id,
    rules,
    props,
    paired: p.pairedContacts ?? [],
    sliding: p.slidingContacts ?? [],
  };
}
function weight(mesh, i, match) {
  let sum = 0;
  for (let k = 0; k < 4; k++)
    if (
      match(
        mesh.skeleton.bones[
          mesh.geometry.attributes.skinIndex.getComponent(i, k)
        ].name,
      )
    )
      sum += mesh.geometry.attributes.skinWeight.getComponent(i, k);
  return sum;
}
export function supportedDomains(mesh, contract) {
  const ordinary = contract.rules.filter(
    (r) => !['headBack', 'lowerLegSide'].includes(r.patch),
  );
  const patches = anatomicalPatches(mesh, { rules: ordinary }),
    a = mesh.geometry.attributes.position;
  for (const name of ['headBack', 'lowerLegSide'])
    if (contract.rules.some((r) => r.patch === name)) {
      patches[name] = [];
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          y = a.getY(i),
          z = a.getZ(i);
        if (
          name === 'headBack'
            ? Math.abs(x) < 0.1 &&
              y > 1.62 &&
              y < 1.83 &&
              z < -0.07 &&
              weight(mesh, i, (n) => n === 'head') > 0.5
            : x > 0.18 &&
              y > 0.16 &&
              y < 0.85 &&
              Math.abs(z) < 0.08 &&
              weight(mesh, i, (n) => ['left_thigh', 'left_shin'].includes(n)) >
                0.8
        )
          patches[name].push(i);
      }
      assert(
        patches[name].length > 0,
        'Missing fixed anatomical patch ' + name,
      );
    }
  const paired = contract.paired.map((pair) => ({
    ...pair,
    aSkin: [],
    bSkin: [],
  }));
  for (const pair of paired)
    for (let i = 0; i < a.count; i++) {
      if (weight(mesh, i, (n) => n === pair.a) > 0.8) pair.aSkin.push(i);
      if (weight(mesh, i, (n) => n === pair.b) > 0.8) pair.bSkin.push(i);
    }
  for (const pair of paired) assert(pair.aSkin.length && pair.bSkin.length);
  return { ...semanticDomains(mesh), patches, paired };
}
export function pairedSurfaceGap(points, a, b) {
  let squared = Infinity;
  for (const i of a)
    for (const j of b)
      squared = Math.min(squared, points[i].distanceToSquared(points[j]));
  return Math.sqrt(squared);
}
export function rootInterval(minimumSkinY, supports) {
  let lower = Math.max(-0.08, -0.008 - minimumSkinY),
    upper = 0.08;
  for (const s of supports) {
    lower = Math.max(lower, s.plane - s.tolerance - s.min);
    upper = Math.min(upper, s.plane + s.tolerance - s.max);
  }
  return { lower, upper, feasible: lower <= upper };
}
