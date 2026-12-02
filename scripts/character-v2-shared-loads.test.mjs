import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Object3D, Scene, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sharedIds } from './character-v2-shared-load-physics.mjs';
import { sharedGoals } from './character-v2-shared-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
test('all ten source profiles preserve primary front rack span and plate endpoint phases', () => {
  assert.equal(sharedIds.length, 10);
  assert.equal(profiles['barbell-front-squat'].barGripSpan, 0.45);
  assert.deepEqual(profiles['barbell-conventional-deadlift'].barFloorPhases, [
    { from: 0, to: 0, height: 0.01 },
    { from: 1, to: 1, height: 0.01 },
  ]);
});
test('physical-object travel is measured without pretending bars are bones', () => {
  const scene = new Scene(),
    bar = new Object3D();
  bar.name = 'barbell';
  scene.add(bar);
  scene.updateMatrixWorld(true);
  const goals = sharedGoals(scene, {
    jointTravel: [{ bone: 'barbell', axis: 1, minMeters: 0.3, maxMeters: 0.4 }],
  });
  goals.sample(0);
  bar.position.y = 0.35;
  scene.updateMatrixWorld(true);
  goals.sample(1);
  assert.deepEqual(goals.finish().failures, []);
  const frozen = sharedGoals(scene, {
    jointTravel: [{ bone: 'barbell', axis: 1, minMeters: 0.3, maxMeters: 0.4 }],
  });
  frozen.sample(0);
  frozen.sample(1);
  assert.deepEqual(frozen.finish().failures, [
    'Authored physical-object travel barbell',
  ]);
});
test('three root corrections are unique midpoint solutions of retained all-frame bounds', async () => {
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/shared-load-plan.json', 'utf8'),
    ),
    ready = plan.results.filter(
      (r) => r.status === 'virtual-preflight-pass-not-exported',
    );
  assert.equal(plan.results.length, 10);
  assert.equal(ready.length, 5);
  const corrected = ready.filter((r) => r.rootY !== 0);
  assert.equal(corrected.length, 3);
  for (const r of corrected) {
    const d = r.rootCorrectionDerivation;
    assert.equal(r.rootY, (d.lower + d.upper) / 2);
    assert(d.marginMeters > 0.002);
    assert(r.maximumGripDrift <= 0.005);
    assert(r.maximumFloorPhaseError <= 0.005);
    assert(r.minimumSkinY >= -0.008);
    assert.deepEqual(r.failures, []);
  }
});
test('actual neutral hand rest bases require corrected palm marker offsets', async () => {
  const b = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    g = await new GLTFLoader().parseAsync(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      '',
    );
  g.scene.updateMatrixWorld(true);
  const delta = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7);
  let uncorrected = 0;
  for (const side of ['left', 'right']) {
    const rest = g.scene
        .getObjectByName(side + '_hand')
        .getWorldQuaternion(new Quaternion())
        .normalize(),
      canonical = new Vector3(side === 'left' ? 0.02 : -0.02, -0.055, 0.005),
      parent = delta.clone().multiply(rest),
      corrected = canonical
        .clone()
        .applyQuaternion(rest.clone().invert())
        .applyQuaternion(parent),
      expected = canonical.clone().applyQuaternion(delta);
    assert(corrected.distanceTo(expected) < 1e-12);
    uncorrected = Math.max(
      uncorrected,
      canonical.clone().applyQuaternion(parent).distanceTo(expected),
    );
  }
  assert(uncorrected > 0.001);
});
