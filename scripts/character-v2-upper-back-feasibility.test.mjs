import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Vector3, Quaternion } from 'three';
import {
  ids,
  buildReport,
  verifyCertificate,
  counterexample,
  upperBackVirtual,
  correctedJoints,
} from './character-v2-upper-back-feasibility.mjs';
const path =
  'pipeline/character-v2/upper-back-source-diagnostics-1/report.json';
test('all five original121 trajectories and all9 patch witness rejection certificates reproduce', async () => {
  const old = JSON.parse(await readFile(path));
  assert.deepEqual(await buildReport(), old);
  assert.equal(old.acceptedEngineeringCount, 81);
  assert.deepEqual(old.selection, []);
  for (const r of old.results) {
    assert(r.original.rootInterval.lower > r.original.rootInterval.upper);
    assert.equal(r.original.samples, 121);
    verifyCertificate(r.necessaryCounterexample);
  }
});
test('a different coefficient sampling basis independently reproduces necessary empty arcs', async () => {
  const report = JSON.parse(await readFile(path));
  for (const row of report.results) {
    const other = await counterexample(row.id, 0.03);
    verifyCertificate(other);
    assert(other.maximumReconstructionError < 1e-9);
    assert.deepEqual(
      other.rows.map((r) => r.candidate),
      row.necessaryCounterexample.originalUpperBackPatch,
    );
  }
});
test('coupled correction restores source exactly and preserves original chest WORLD orientation', async () => {
  for (const id of ids) {
    const v = await upperBackVirtual(id);
    try {
      v.sample(0);
      const bones = v.source.scene.getObjectsByProperty('isBone', true),
        old = bones.map((b) => [b, b.position.clone(), b.quaternion.clone()]),
        chest = v.source.scene.getObjectByName('chest'),
        q = chest.getWorldQuaternion(new Quaternion()),
        r = correctedJoints(v.source.scene, { id, rootY: 0, spineX: -0.6 });
      assert(1 - Math.abs(r.joints.get('chest').rotation.dot(q)) < 1e-12);
      for (const [b, p, q] of old) {
        assert(b.position.equals(p));
        assert(b.quaternion.equals(q));
      }
      assert(
        r.joints
          .get('chest')
          .position.distanceTo(chest.getWorldPosition(new Vector3())) > 0.01,
      );
    } finally {
      v.close();
    }
  }
});
test('malformed or optimistic certificate cannot masquerade as migration success', async () => {
  const r = JSON.parse(await readFile(path)).results[0].necessaryCounterexample;
  for (const mutate of [
    (x) => {
      x.rows.pop();
    },
    (x) => {
      x.gateSeparationMeters = 0.02;
    },
    (x) => {
      x.rows[0].certificate = [];
    },
  ]) {
    const x = JSON.parse(JSON.stringify(r));
    mutate(x);
    assert.throws(() => verifyCertificate(x));
  }
});
