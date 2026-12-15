/** Focused exploratory kinematics only: the three constructions remain rejected. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import {
  pinnedJoint,
  correctedJoints,
  gluteVirtual,
} from './character-v2-glute-bridge.mjs';
test('original endpoint IK preserves both lengths and rejects unreachable or degenerate chains', () => {
  const a = new Vector3(),
    e = new Vector3(0.4, 0.2, 0),
    w = new Vector3(0.8, 0, 0),
    shoulder = new Vector3(0, 0.05, 0),
    r = pinnedJoint(a, e, w, shoulder, e);
  assert(Math.abs(shoulder.distanceTo(r.point) - a.distanceTo(e)) < 1e-14);
  assert(Math.abs(r.point.distanceTo(w) - e.distanceTo(w)) < 1e-14);
  assert(r.reachMargin > 0);
  assert.throws(
    () => pinnedJoint(a, e, w, new Vector3(0, 4, 0), e),
    /unreachable/,
  );
  assert.throws(
    () => pinnedJoint(a, e, w, a, new Vector3(0.4, 0, 0)),
    /Degenerate/,
  );
});
test('construction-only rigid affine offset preserves original torso temporal travel and head WORLD orientation', async () => {
  const v = await gluteVirtual();
  try {
    v.sample(0);
    const pivot = v.source.scene
        .getObjectByName('chest')
        .getWorldPosition(new Vector3())
        .toArray(),
      row = { pivot, chestX: Math.PI / 12, neckX: 0, rootY: 0 },
      q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), row.chestX),
      old = [],
      next = [];
    for (const time of [0, 2]) {
      v.sample(time);
      const before = new Map(
          v.source.scene.getObjectsByProperty('isBone', true).map((b) => [
            b.name,
            {
              position: b.getWorldPosition(new Vector3()),
              rotation: b.getWorldQuaternion(new Quaternion()),
            },
          ]),
        ),
        { joints } = correctedJoints(v.source.scene, row, {
          pinEndpoints: false,
        });
      for (const name of ['pelvis', 'spine', 'chest']) {
        const expected = before
          .get(name)
          .position.clone()
          .sub(new Vector3(...pivot))
          .applyQuaternion(q)
          .add(new Vector3(...pivot));
        assert(joints.get(name).position.distanceTo(expected) < 1e-14);
        assert(
          1 -
            Math.abs(
              joints
                .get(name)
                .rotation.dot(q.clone().multiply(before.get(name).rotation)),
            ) <
            1e-14,
        );
      }
      assert(
        joints.get('head').rotation.angleTo(before.get('head').rotation) < 1e-7,
      );
      old.push(before.get('chest').position);
      next.push(joints.get('chest').position);
    }
    assert(
      next[1]
        .clone()
        .sub(next[0])
        .distanceTo(old[1].clone().sub(old[0]).applyQuaternion(q)) < 1e-14,
    );
  } finally {
    v.close();
  }
});
test('all three retained complete121 constructive failures remain explicit, not export readiness', async () => {
  for (const name of [
    'construction-initial.txt',
    'construction-upper-torso.txt',
    'construction-rigid-world.txt',
  ]) {
    const s = await readFile(
      'pipeline/character-v2/glute-bridge-source-diagnostics-1/' + name,
      'utf8',
    );
    assert(s.includes('fixed-torso intersection empty'));
    assert(s.includes('"vertex":4817'));
    assert(!s.includes('virtual-preflight-pass-not-exported'));
  }
});
