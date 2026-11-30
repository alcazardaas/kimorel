import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  contactFolder,
  validateSerratusBinding,
  validateSerratusContact,
} from './character-v2-serratus-contact-qa.mjs';
import {
  repairFolder,
  validateRepairExercise,
} from './character-v2-basic-repair-qa.mjs';

test('actual contact-only successor preserves body and meets every unchanged surface gate', async () => {
  await validateSerratusBinding();
  const result = await validateSerratusContact(
    await readFile(contactFolder + 'supine-serratus-punch.glb'),
  );
  assert.equal(result.samples, 121);
  assert.equal(result.testedEdges, 78222);
  assert(result.edgeRatio <= 6);
  assert(result.anatomicalPatchContacts.back.maximumY <= 0.008);
  assert(result.minimumSkinY >= -0.008);
  assert.equal(result.anatomicalValidation, false);
  assert.equal(result.humanApproval, false);
});
test('retained previous successor still fails14mm fixed-back support; new declaration cannot hide old trajectories', async () => {
  const previous = await readFile(repairFolder + 'supine-serratus-punch.glb');
  await assert.rejects(
    validateRepairExercise('supine-serratus-punch', previous),
    /Fixed anatomical support back/,
  );
  await assert.rejects(
    validateSerratusContact(previous),
    /canonical trajectory\/rest basis/,
  );
});
test('new successor cannot masquerade as old contact declaration', async () => {
  await assert.rejects(
    validateRepairExercise(
      'supine-serratus-punch',
      await readFile(contactFolder + 'supine-serratus-punch.glb'),
    ),
    /canonical trajectory\/rest basis/,
  );
});
