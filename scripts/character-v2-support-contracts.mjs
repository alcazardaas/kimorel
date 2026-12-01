/** Fixed new-body anatomical/phase contracts; original v1 boxes are not selectors. */
import assert from 'node:assert/strict';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
export const supportIds =
  'bulgarian-split-squat seated-calf-raise seated-knee-extension seated-trunk-rotation sit-to-stand step-up bench-dip childs-pose forearm-wall-slide half-kneeling-hip-flexor-stretch ninety-ninety-hip-rotation pike-push-up shoulder-pendulum wall-sit'.split(
    ' ',
  );
const ground = (patch, from = 0, to = 1) => ({
  patch,
  from,
  to,
  axis: 1,
  plane: 0,
  tolerance: 0.008,
  ground: true,
});
const prop = (
  patch,
  id,
  from = 0,
  to = 1,
  axis = 1,
  face = 1,
  tolerance = 0.035,
) => ({ patch, prop: id, from, to, axis, face, tolerance, ground: false });
export function supportContract(id, profile) {
  assert(supportIds.includes(id), 'Unsupported physical support ID');
  if (id === 'step-up')
    assert.deepEqual(
      profile.contactPhases,
      [
        { bones: ['right_foot'], from: 0, to: 1 / 6 },
        { bones: ['left_foot'], from: 1 / 6, to: 5 / 6 },
        { bones: ['right_foot'], from: 5 / 6, to: 1 },
      ],
      'Step-up source support phases changed',
    );
  if (id === 'sit-to-stand')
    assert.deepEqual(
      profile.surfaceContacts.map((r) => [r.from, r.to]),
      [
        [0, 0],
        [1, 1],
      ],
      'Seat endpoint phases changed',
    );

  const feet = ['left', 'right'].map((s) => ground('sole:' + s + '_foot'));
  let rules;
  if (id === 'bulgarian-split-squat')
    rules = [feet[0], prop('sole:right_foot', 'bench')];
  else if (id === 'step-up')
    rules = [
      ground('sole:right_foot', 0, 1 / 6),
      ground('sole:right_foot', 5 / 6, 1),
      prop('sole:left_foot', 'box', 1 / 6, 5 / 6),
      prop('sole:right_foot', 'box', 0.5, 0.5),
    ];
  else if (id === 'seated-calf-raise')
    rules = [
      ground('forefoot:left_foot'),
      ground('forefoot:right_foot'),
      prop('seat', 'bench'),
    ];
  else if (id === 'seated-knee-extension')
    rules = [feet[1], prop('seat', 'bench')];
  else if (id === 'seated-trunk-rotation')
    rules = [...feet, prop('seat', 'bench')];
  else if (id === 'sit-to-stand')
    rules = [...feet, prop('seat', 'bench', 0, 0), prop('seat', 'bench', 1, 1)];
  else if (id === 'bench-dip')
    rules = [
      ...feet,
      prop('palm:left_hand', 'bench'),
      prop('palm:right_hand', 'bench'),
    ];
  else if (id === 'shoulder-pendulum')
    rules = [...feet, prop('palm:left_hand', 'pendulum-table')];
  else if (id === 'wall-sit') rules = [...feet, prop('back', 'wall', 0, 1, 2)];
  else if (id === 'forearm-wall-slide')
    rules = [
      ...feet,
      prop('forearm:left_forearm', 'wall', 0, 1, 2, -1, 0.008),
      prop('forearm:right_forearm', 'wall', 0, 1, 2, -1, 0.008),
    ];
  else if (id === 'half-kneeling-hip-flexor-stretch')
    rules = [
      feet[0],
      ground('dorsalFoot:right_foot'),
      ground('patella:right_shin'),
    ];
  else if (id === 'childs-pose')
    rules = ['left', 'right'].flatMap((s) => [
      ground('dorsalFoot:' + s + '_foot'),
      ground('patella:' + s + '_shin'),
      ground('palm:' + s + '_hand'),
    ]);
  else rules = [...feet, ground('palm:left_hand'), ground('palm:right_hand')];
  const props = (profile.props ?? []).map((instance) => {
    assert(definitions[instance.id]);
    return {
      ...instance,
      boxes: definitions[instance.id].boxes.map(([x, y, z, sx, sy, sz]) => [
        x + instance.translation[0] - sx / 2,
        x + instance.translation[0] + sx / 2,
        y + instance.translation[1] - sy / 2,
        y + instance.translation[1] + sy / 2,
        z + instance.translation[2] - sz / 2,
        z + instance.translation[2] + sz / 2,
      ]),
    };
  });
  for (const r of rules)
    if (r.prop) {
      const p = props.find((p) => p.id === r.prop);
      assert(p);
      r.bounds = p.boxes[0];
      r.plane = r.bounds[r.axis * 2 + (r.face === -1 ? 0 : 1)];
    }
  return { id, rules, props };
}
export function supportPatches(mesh, contract) {
  const ordinary = contract.rules.filter(
    (r) => !['seat', 'forefoot', 'dorsalFoot'].includes(r.patch.split(':')[0]),
  );
  const out = anatomicalPatches(mesh, { rules: ordinary });
  const position = mesh.geometry.attributes.position;
  for (const name of new Set(contract.rules.map((r) => r.patch))) {
    const [type, bone] = name.split(':');
    if (!['seat', 'forefoot', 'dorsalFoot'].includes(type)) continue;
    out[name] = [];
    for (let i = 0; i < position.count; i++) {
      const weights = {};
      for (let k = 0; k < 4; k++) {
        const w = mesh.geometry.attributes.skinWeight.getComponent(i, k);
        if (w > 0)
          weights[
            mesh.skeleton.bones[
              mesh.geometry.attributes.skinIndex.getComponent(i, k)
            ].name
          ] = w;
      }
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      if (
        type === 'seat'
          ? Math.abs(x) < 0.16 &&
            y > 0.85 &&
            y < 0.98 &&
            z < -0.045 &&
            (weights.pelvis ?? 0) +
              (weights.left_thigh ?? 0) +
              (weights.right_thigh ?? 0) >
              0.8
          : (weights[bone] ?? 0) > 0.8 &&
            (type === 'forefoot' ? y < 0.06 && z > 0.13 : y > 0.1 && y < 0.15)
      )
        out[name].push(i);
    }
    assert(out[name].length > 0, 'Missing fixed support domain ' + name);
  }
  return out;
}
export function penetration(point, box) {
  const p = point.toArray();
  if (!p.every((v, a) => v > box[a * 2] && v < box[a * 2 + 1])) return 0;
  return Math.min(...p.flatMap((v, a) => [v - box[a * 2], box[a * 2 + 1] - v]));
}
