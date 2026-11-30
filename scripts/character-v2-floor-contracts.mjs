/** Anatomical v2 surface domains. V1 profile bounds are intent, never vertex indices. */
import assert from 'node:assert/strict';
export const groups = {
  'side-support': [
    'side-lying-clamshell',
    'side-lying-hip-abduction',
    'side-plank',
    'thoracic-open-book',
  ],
  quadruped: [
    'bird-dog',
    'cat-cow',
    'fire-hydrant',
    'quadruped-hip-extension',
    'quadruped-thoracic-rotation',
  ],
  supine: [
    'bicycle-crunch',
    'curl-up',
    'dead-bug',
    'glute-bridge',
    'hollow-body-hold',
    'reverse-crunch',
    'single-leg-glute-bridge',
    'straight-leg-raise',
    'supine-heel-slide',
    'supine-pelvic-tilt',
    'supine-trunk-rotation',
  ],
  prone: ['prone-hamstring-curl', 'prone-hip-extension', 'superman'],
};
export const floorIds = Object.values(groups).flat();
assert.equal(new Set(floorIds).size, 23);
export function contractFor(id, profile) {
  const family = Object.entries(groups).find(([, ids]) =>
    ids.includes(id),
  )?.[0];
  assert(family, 'Unsupported complex floor ID');
  const paired =
    profile.pairedContacts ??
    (id === 'thoracic-open-book'
      ? [{ a: 'left_foot', b: 'right_foot', offset: [0, 0.125, 0] }]
      : []);
  const elevated = new Set(paired.map((p) => p.b));
  const patchFor = (bone) => {
    if (bone.endsWith('_foot'))
      return (family === 'side-support' ? 'sideFoot:' : 'sole:') + bone;
    if (bone.endsWith('_hand')) return 'palm:' + bone;
    if (bone.endsWith('_shin')) return 'patella:' + bone;
    if (bone.endsWith('_forearm')) return 'forearm:' + bone;
    if (bone === 'chest') {
      if (family === 'prone') return 'chestFront';
      return [
        'glute-bridge',
        'single-leg-glute-bridge',
        'reverse-crunch',
        'supine-pelvic-tilt',
        'supine-trunk-rotation',
      ].includes(id)
        ? 'upperBack'
        : 'back';
    }
    if (bone === 'pelvis')
      return family === 'prone'
        ? 'pelvisFront'
        : family === 'side-support'
          ? 'pelvisSide'
          : 'sacrum';
    throw Error('Missing independent anatomical rule: ' + bone);
  };
  const rules = [
    ...(profile.contacts ?? [])
      .filter((n) => !elevated.has(n))
      .map((bone) => ({ bone, patch: patchFor(bone), from: 0, to: 1 })),
    ...(profile.contactPhases ?? []).flatMap((p) =>
      p.bones
        .filter((n) => !elevated.has(n))
        .map((bone) => ({
          bone,
          patch: patchFor(bone),
          from: p.from,
          to: p.to,
        })),
    ),
    ...(profile.slidingContacts ?? []).map((p) => ({
      bone: p.bone,
      patch: patchFor(p.bone),
      from: 0,
      to: 1,
      sliding: true,
    })),
  ];
  if (['side-lying-clamshell', 'side-lying-hip-abduction'].includes(id))
    rules.push({
      bone: 'left_upper_arm',
      patch: 'shoulderSide',
      from: 0,
      to: 1,
    });
  assert(rules.length > 0);
  for (const rule of rules)
    assert(
      Number.isFinite(rule.from) &&
        Number.isFinite(rule.to) &&
        0 <= rule.from &&
        rule.from <= rule.to &&
        rule.to <= 1,
      'Invalid source contact phase',
    );
  return {
    id,
    family,
    rules,
    paired,
    sliding: profile.slidingContacts ?? [],
    articulations: profile.articulations ?? [],
    elevatedPairedBones: [...elevated],
  };
}
function weights(mesh, i) {
  const out = {};
  for (let s = 0; s < 4; s++) {
    const w = mesh.geometry.attributes.skinWeight.getComponent(i, s);
    if (w > 0)
      out[
        mesh.skeleton.bones[
          mesh.geometry.attributes.skinIndex.getComponent(i, s)
        ].name
      ] = w;
  }
  return out;
}
export function anatomicalPatches(neutral, contract) {
  const names = [...new Set(contract.rules.map((r) => r.patch))],
    result = Object.fromEntries(names.map((n) => [n, []]));
  for (let i = 0; i < 26939; i++) {
    const a = neutral.geometry.attributes.position,
      x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i),
      w = weights(neutral, i);
    assert(
      !(w.root > 0),
      'Uniform-root feasibility requires all skin below pelvis',
    );
    for (const name of names) {
      const [type, bone] = name.split(':'),
        side = bone?.split('_')[0];
      let include = false;
      if (type === 'sole') include = y < 0.06 && (w[bone] ?? 0) > 0.8;
      else if (type === 'sideFoot')
        include =
          y < 0.14 &&
          x - (side === 'left' ? 0.145 : -0.145) > 0.035 &&
          (w[bone] ?? 0) > 0.8;
      else if (type === 'palm')
        include =
          y > 0.9 &&
          y < 0.93 &&
          Math.abs(x) > 0.42 &&
          Math.abs(x) < 0.49 &&
          z < -0.008 &&
          (w[bone] ?? 0) > 0.8;
      else if (type === 'patella')
        include =
          y > 0.43 &&
          y < 0.55 &&
          Math.abs(x) > 0.08 &&
          Math.abs(x) < 0.23 &&
          z > 0.035 &&
          x * (side === 'left' ? 1 : -1) > 0 &&
          (w[bone] ?? 0) + (w[side + '_thigh'] ?? 0) > 0.8;
      else if (type === 'forearm')
        include =
          y > 0.95 &&
          y < 1.13 &&
          Math.abs(x) > 0.32 &&
          Math.abs(x) < 0.47 &&
          z < 0.01 &&
          (w[bone] ?? 0) > 0.8;
      else if (type === 'back')
        include =
          Math.abs(x) < 0.1 &&
          y > 1.25 &&
          y < 1.45 &&
          z < -0.1 &&
          (w.chest ?? 0) > 0.5;
      else if (type === 'upperBack')
        include =
          Math.abs(x) < 0.12 &&
          y > 1.43 &&
          y < 1.53 &&
          z < -0.08 &&
          (w.chest ?? 0) + (w.neck ?? 0) > 0.8;
      else if (type === 'sacrum')
        include =
          Math.abs(x) < 0.075 &&
          y > 0.9 &&
          y < 1.02 &&
          z < -0.12 &&
          (w.pelvis ?? 0) > 0.5;
      else if (type === 'chestFront')
        include =
          Math.abs(x) < 0.1 &&
          y > 1.25 &&
          y < 1.45 &&
          z > 0.105 &&
          (w.chest ?? 0) > 0.5;
      else if (type === 'pelvisFront')
        include =
          Math.abs(x) < 0.075 &&
          y > 0.9 &&
          y < 1.02 &&
          z > 0.085 &&
          (w.pelvis ?? 0) > 0.5;
      else if (type === 'pelvisSide')
        include =
          x > 0.17 &&
          y > 0.9 &&
          y < 1.05 &&
          Math.abs(z) < 0.09 &&
          (w.pelvis ?? 0) + (w.left_thigh ?? 0) > 0.8;
      else if (type === 'shoulderSide')
        include =
          x > 0.22 &&
          x < 0.32 &&
          y > 1.2 &&
          y < 1.35 &&
          Math.abs(z) < 0.06 &&
          (w.left_upper_arm ?? 0) > 0.5;
      if (include) result[name].push(i);
    }
  }
  for (const [name, ii] of Object.entries(result))
    assert(ii.length > 0, 'Empty independent anatomical patch ' + name);
  return result;
}
