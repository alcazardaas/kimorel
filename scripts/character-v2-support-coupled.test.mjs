import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  supportCoupledVirtual,
  coupledJoints,
  coupledId,
} from './character-v2-support-coupled-virtual.mjs';
import {
  supportPitchArcs,
  deriveCoupled,
  coefficients,
  reserve,
} from './character-v2-support-coupled-preflight.mjs';
import {
  supportContract,
  supportPatches,
} from './character-v2-support-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import {
  adjustSource,
  assertCoupledScene,
} from './character-v2-support-coupled-qa.mjs';
const plan = JSON.parse(
  await readFile('pipeline/character-v2/support-coupled-plan.json'),
);
const correction = plan.results[0];
test('complete analytic arcs honor every vertex floor and each fixed patch, not a sampled pitch fit', () => {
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
  const c = coefficients(2, 4, 0);
  assert.deepEqual(c, { a: 1, b: 3, c: 1 });
  assert.equal(reserve, 0.00002);
});
test('all121 independent full-skin derivation reproduces frozen equator/pitch construction', async () => {
  assert.deepEqual(await deriveCoupled(), correction);
  assert.equal(correction.samples, 121);
  assert.equal(correction.edges, 78222);
  assert.deepEqual(correction.failures, []);
  assert(correction.footPitchChangeRadians > 1.17);
  assert(correction.affineResidualMeters < reserve);
});
test('all121 Python canonical frames and JS original-source corrections agree; all unaffected WORLD joints/morphs preserved', async () => {
  const native = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/support_coupled.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({'old':m.CANONICAL_FRAMES(m.IDS[0]),'new':m.frames(m.IDS[0])}))",
      ],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    ),
  );
  const v = await virtualRetarget(coupledId);
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const { joints, length } = coupledJoints(
        v.source.scene,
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
        if (!['right_shin', 'right_foot'].includes(name))
          assert.deepEqual(n, old);
      }
      const knee = joints.get('right_shin'),
        foot = joints.get('right_foot');
      assert(
        Math.abs(knee.position.distanceTo(foot.position) - length) < 1e-12,
      );
      assert.equal(knee.position.y, foot.position.y);
      assert(foot.position.z < knee.position.z);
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
  assert.deepEqual(native.new[0].joints, native.new[120].joints);
});
test('original incompatible root interval stays empty; out-of-arc real pose fails physical constraints', async () => {
  const v = await virtualRetarget(coupledId);
  const contract = supportContract(coupledId, profiles[coupledId]);
  const patches = supportPatches(v.mesh, contract);
  let lo = -Infinity,
    hi = Infinity;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      lo = Math.max(lo, -0.008 - Math.min(...points.map((p) => p.y)));
      for (const ids of Object.values(patches)) {
        const y = Math.min(...ids.map((i) => points[i].y));
        lo = Math.max(lo, -0.008 - y);
        hi = Math.min(hi, 0.008 - y);
      }
    }
  } finally {
    v.close();
  }
  assert(lo > hi);
  assert(Math.abs(lo + 0.008) < 1e-6);
  assert(hi < -0.047);
  const bad = await supportCoupledVirtual(coupledId, Math.PI);
  try {
    const p = bad.sample(0);
    assert(
      Math.min(...p.map((v) => v.y)) < -0.008 ||
        Math.min(...patches['dorsalFoot:right_foot'].map((i) => p[i].y)) >
          0.008,
    );
  } finally {
    bad.close();
  }
});
test('permuted/repeated phase sampling retains the full 26939-point hold rather than mutable source drift', async () => {
  const v = await supportCoupledVirtual(coupledId, correction.footPitch);
  try {
    const expected = v.sample(0).map((p) => p.toArray());
    assertCoupledScene(v.actual.scene, profiles[coupledId]);
    assert.equal(meshEdges(v.mesh).length, 78222);
    for (const f of [120, 61, 1, 119, 0, 30, 90])
      assert.deepEqual(
        v.sample(f / 30).map((p) => p.toArray()),
        expected,
      );
    assert.equal(v.mesh.geometry.attributes.position.count, 26939);
  } finally {
    v.close();
  }
});

test('raw byte whitelist derives the unchanged native active field and refuses non-target bytes before loader normalization', async () => {
  const { assertCoupledByteBoundary, skinLayout } =
    await import('./character-v2-support-coupled-byte-proof.mjs');
  const { Buffer } = await import('node:buffer');
  const bytes = await readFile(
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
  );
  const proof = await assertCoupledByteBoundary(bytes, bytes);
  assert.equal(proof.restoredVertices, 13308);
  assert.equal(proof.allowedBytes, 266160);
  const layout = skinLayout(bytes),
    bad = Buffer.from(bytes);
  bad[layout.positions.offset] ^= 1;
  await assert.rejects(assertCoupledByteBoundary(bytes, bad), /Non-target/);
  let head = -1;
  for (let i = 0; i < 26939; i++)
    if (
      bytes.readFloatLE(
        layout.positions.offset + i * layout.positions.stride + 4,
      ) > 1.7
    ) {
      head = i;
      break;
    }
  assert(head >= 0);
  const changed = Buffer.from(bytes);
  changed[layout.weights.offset + head * layout.weights.stride] ^= 1;
  await assert.rejects(assertCoupledByteBoundary(bytes, changed), /Non-target/);
});
