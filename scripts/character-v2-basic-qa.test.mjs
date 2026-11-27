import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';

const path = 'pipeline/character-v2/catalog-v2-basic-1/forearm-plank.glb';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);

test('actual hold is not rejected as frozen repetition but remains subject to contact gates', async () => {
  const bytes = await readFile(path);
  const core = await validateRetargetExercise('forearm-plank', bytes, {
    clip: 'hold',
    kind: 'hold',
    profile: {},
  });
  assert.equal(core.movementMeters, 0);
  assert.equal(core.loopErrorMeters, 0);
  assert(core.edgeRatio <= 6);
  await assert.rejects(
    validateRetargetExercise('forearm-plank', bytes, {
      clip: 'hold',
      kind: 'hold',
      profile: profiles['forearm-plank'],
    }),
    /left_forearm actual floor support/,
  );
});

test('a hold cannot be silently treated as a repetition', async () => {
  await assert.rejects(
    validateRetargetExercise('forearm-plank', await readFile(path)),
    /Expected declared exercise clip/,
  );
});

test('actual new-body shoulder failure is retained as a negative fixture, never accepted by relaxed bounds', async () => {
  await assert.rejects(
    validateRetargetExercise(
      'supine-serratus-punch',
      await readFile(
        'pipeline/character-v2/catalog-v2-basic-1/supine-serratus-punch.glb',
      ),
      { profile: profiles['supine-serratus-punch'] },
    ),
    /whole-mesh 6x deformation bound/,
  );
});
