/** Explicit fresh plan capture, or read-only exact reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { derive } from './character-v2-superman.mjs';
export const sha = (b) => createHash('sha256').update(b).digest('hex');
const original = JSON.parse(
  await readFile('pipeline/character-v2/pike-plan.json'),
);
const paths = [
  ...Object.keys(original.sources),
  'assets/exercises/superman.glb',
  'pipeline/character/motion_mobility.py',
  'pipeline/character/motions.py',
  'scripts/character-v2-superman.mjs',
  'scripts/character-v2-superman-plan.mjs',
  'scripts/character-v2-floor-contracts.mjs',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const value = {
  schema: 'kimorel.superman-plan/v1',
  bodySha256: sha(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
  ),
  sources,
  results: [await derive()],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const path = 'pipeline/character-v2/superman-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(path)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log('SUPERMAN_PLAN', value.results[0]);
