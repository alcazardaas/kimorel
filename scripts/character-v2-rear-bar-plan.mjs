/** Explicit fresh rear-bar source construction or exact reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  rearBarIds,
  deriveRearBarOffset,
  rearBarVirtual,
} from './character-v2-rear-bar.mjs';
import { measureShared } from './character-v2-shared-preflight.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const base = JSON.parse(
  await readFile('pipeline/character-v2/shared-load-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  ...Object.keys(
    JSON.parse(
      await readFile('pipeline/character-v2/stationary-back-plan.json'),
    ).sources,
  ),
  'pipeline/character-v2/exercise-pilot/dumbbell-shoulder-press.glb',
  'scripts/character-v2-rear-bar-source-proof.mjs',
  'scripts/character-v2-shared-loads-structure.mjs',
  'scripts/character-v2-load-stance-core-qa.mjs',
  'scripts/character-v2-pike-byte-proof.mjs',
  'assets/exercises/barbell-back-squat.glb',
  'assets/exercises/barbell-good-morning.glb',
  'pipeline/character/motion_barbell.py',
  'scripts/character-v2-rear-bar.mjs',
  'scripts/character-v2-rear-bar-plan.mjs',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const results = [];
for (const id of rearBarIds) {
  const construction = await deriveRearBarOffset(id);
  const physical = await measureShared(
    id,
    await rearBarVirtual(id, construction),
  );
  assert.deepEqual(physical.failures, []);
  results.push({
    id,
    construction,
    morphReference: 'original-canonical-before-arm-IK',
    physical,
  });
}
const value = {
  schema: 'kimorel.rear-bar-plan/v1',
  selection: rearBarIds,
  bodySha256: base.bodySha256,
  sources,
  results,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = 'pipeline/character-v2/rear-bar-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log('REAR_BAR_PLAN', JSON.stringify(results));
