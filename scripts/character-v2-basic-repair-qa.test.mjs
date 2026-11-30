import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  shoulderField,
  validateRepairBody,
  validateRepairExercise,
  repairFolder,
} from './character-v2-basic-repair-qa.mjs';

test('compact native shoulder field retains tiny slots and exact exterior', () => {
  const old = {
    chest: 0.79,
    left_upper_arm: 0.20999999,
    left_clavicle: 0.00000001,
  };
  assert.deepEqual(shoulderField([0.4, 1.27, -0.095], old), old);
  const actual = shoulderField([0.185, 1.27, -0.095], old);
  assert.deepEqual(Object.keys(actual), Object.keys(old));
  assert(actual.left_clavicle > 0);
  assert(actual.chest > old.chest);
});
test('actual native proof covers full boundary; missing and altered boundary fail', async () => {
  assert.deepEqual(await validateRepairBody(), {
    changedVertices: 951,
    boundaryEdges: 426,
  });
  const proof = JSON.parse(
    await readFile(repairFolder + 'native-weight-proof.json', 'utf8'),
  );
  const missing = globalThis.structuredClone(proof);
  missing.field.boundaryEdges.pop();
  await assert.rejects(
    validateRepairBody(missing),
    /Incomplete support boundary/,
  );
  const changed = globalThis.structuredClone(proof);
  changed.field.boundaryEdges.find(
    (r) => r.lengthMeters >= 0.001,
  ).gradientAfter += 1;
  await assert.rejects(
    validateRepairBody(changed),
    /Boundary gradient mismatch/,
  );
});
test('actual repaired hold retains canonical correction, static identity and real forearm support', async () => {
  const result = await validateRepairExercise(
    'forearm-plank',
    await readFile(repairFolder + 'forearm-plank.glb'),
  );
  assert.equal(result.movementMeters, 0);
  assert(result.edgeRatio <= 6);
  assert(result.anatomicalPatchContacts.leftForearm.maximumY < 0.008);
  await assert.rejects(
    validateRepairExercise(
      'forearm-plank',
      await readFile(
        'pipeline/character-v2/catalog-v2-basic-1/forearm-plank.glb',
      ),
    ),
    /Native named skin weights changed/,
  );
});
test('actual serratus still fails fixed upper-back patch; never hide the gap with another patch', async () => {
  await assert.rejects(
    validateRepairExercise(
      'supine-serratus-punch',
      await readFile(repairFolder + 'supine-serratus-punch.glb'),
    ),
    /Fixed anatomical support back/,
  );
});
