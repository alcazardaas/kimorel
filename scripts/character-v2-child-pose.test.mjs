import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  childPoseVirtual,
  childPoseJoints,
  childPoseId,
} from './character-v2-child-pose-virtual.mjs';
import {
  deriveChildPose,
  fixedRootInterval,
  supportPitchArcs,
  reserve,
} from './character-v2-child-pose-preflight.mjs';
import {
  adjustSource,
  assertChildPoseScene,
  childPoseFolder,
} from './character-v2-child-pose-qa.mjs';
const plan = JSON.parse(
  await readFile('pipeline/character-v2/child-pose-plan.json'),
);
const correction = plan.results[0];
test('fixed non-foot witness root and complete pitch arcs preserve the unchanged contact limits', () => {
  assert.deepEqual(
    fixedRootInterval([{ y: 0 }], { 'palm:left_hand': [0] }, [0]),
    { lower: -0.008 + reserve, upper: 0.008 - reserve },
  );
  assert.deepEqual(supportPitchArcs([{ a: 0, b: 0, c: 0 }], { contact: [0] }), [
    [Math.PI, 1.5 * Math.PI],
  ]);
  assert.deepEqual(
    supportPitchArcs([{ a: 0, b: 0, c: -0.009 }], { contact: [0] }),
    [],
  );
  assert.deepEqual(
    supportPitchArcs([{ a: 0, b: 0, c: 0.009 }], { contact: [0] }),
    [],
  );
  assert.throws(
    () => supportPitchArcs([{ a: 0, b: 0, c: 0 }], { contact: [] }),
    /Missing/,
  );
  assert.equal(
    childPoseFolder,
    'pipeline/character-v2/catalog-v2-child-pose-1/',
  );
  assert.equal(plan.schema, 'kimorel.child-pose-preflight/v1');
  assert.equal(reserve, 0.00002);
});
test('complete121 analytic construction reproduces selected root and bilateral WORLD-foot arc', async () => {
  assert.deepEqual(await deriveChildPose(), correction);
  assert.equal(correction.samples, 121);
  assert.equal(correction.edges, 78222);
  assert.deepEqual(correction.failures, []);
  assert(
    correction.originalRootInterval.lower >
      correction.originalRootInterval.upper,
  );
  assert(correction.footPitchChangeRadians > 1.13);
  assert(correction.affineResidualMeters < reserve);
});
test('independent Python canonical121 frames agree with JS WORLD source correction and preserve all morph/segment inputs', async () => {
  const native = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/child_pose_contact.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({'old':m.CANONICAL_FRAMES(m.IDS[0]),'new':m.frames(m.IDS[0])}))",
      ],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    ),
  );
  const v = await virtualRetarget(childPoseId);
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const { joints } = childPoseJoints(
        v.source.scene,
        correction.rootY,
        correction.footPitch,
      );
      for (const [name, j] of joints) {
        const n = native.new[f].joints[name],
          old = native.old[f].joints[name];
        assert(
          j.position.distanceTo(new Vector3(...n.position)) < 2e-6,
          'Canonical position ' + name,
        );
        assert(
          1 -
            Math.abs(
              j.rotation
                .clone()
                .normalize()
                .dot(new Quaternion(...n.rotation).normalize()),
            ) <
            2e-12,
          'Canonical WORLD orientation ' + name,
        );
        if (!['left_foot', 'right_foot'].includes(name))
          assert.deepEqual(n.rotation, old.rotation);
        const root = name === 'root' ? 0 : correction.rootY;
        assert.deepEqual(n.position, [
          old.position[0],
          old.position[1] + root,
          old.position[2],
        ]);
      }
      assert.deepEqual(native.old[f].morphWeights, native.new[f].morphWeights);
      const before = v.source.scene
        .getObjectsByProperty('isBone', true)
        .map((b) => [
          b,
          b.position.clone(),
          b.quaternion.clone(),
          b.scale.clone(),
        ]);
      const restore = adjustSource(v.source, correction);
      for (const [b] of before) {
        const j = joints.get(b.name);
        assert(
          b.getWorldPosition(new Vector3()).distanceTo(j.position) < 1e-12,
        );
        assert(
          1 -
            Math.abs(
              b
                .getWorldQuaternion(new Quaternion())
                .normalize()
                .dot(j.rotation.clone().normalize()),
            ) <
            1e-12,
        );
      }
      restore();
      for (const [b, p, q, s] of before) {
        assert.deepEqual(b.position, p);
        assert.deepEqual(b.quaternion.toArray(), q.toArray());
        assert.deepEqual(b.scale, s);
      }
    }
  } finally {
    v.close();
  }
});
test('repeated/reversed phase sampling preserves26939-point original hold; wrong pitch remains a physical rejection', async () => {
  const v = await childPoseVirtual(
    childPoseId,
    correction.rootY,
    correction.footPitch,
  );
  try {
    const expected = v.sample(0).map((p) => p.toArray());
    assertChildPoseScene(v.actual.scene, { props: [] });
    assert.equal(meshEdges(v.mesh).length, 78222);
    for (const f of [120, 61, 1, 119, 0, 30, 90])
      assert(
        isDeepStrictEqual(
          v.sample(f / 30).map((p) => p.toArray()),
          expected,
        ),
        'Hold source drift',
      );
  } finally {
    v.close();
  }
  const bad = await childPoseVirtual(childPoseId, correction.rootY, Math.PI);
  const rejected = await measureSupportRoot(childPoseId, bad);
  assert(
    rejected.failures.some(
      (f) => f.includes('Physical support') || f.includes('floor penetration'),
    ),
  );
});
test('raw restoration whitelist keeps every non-target byte unchanged before loader normalization', async () => {
  const { assertChildPoseByteBoundary, skinLayout } =
    await import('./character-v2-child-pose-byte-proof.mjs');
  const { Buffer } = await import('node:buffer');
  const bytes = await readFile(
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
  );
  const proof = await assertChildPoseByteBoundary(bytes, bytes);
  assert.equal(proof.restoredVertices, 13308);
  assert.equal(proof.allowedBytes, 266160);
  const changed = Buffer.from(bytes),
    layout = skinLayout(bytes);
  changed[layout.positions.offset] ^= 1;
  await assert.rejects(
    assertChildPoseByteBoundary(bytes, changed),
    /Non-target/,
  );
});
