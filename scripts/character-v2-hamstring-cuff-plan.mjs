/** Explicit complete-region source construction and exact reproduction, not export. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  deriveCuffYZ,
  measureCuffYZ,
} from './character-v2-hamstring-cuff-yz.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const base = JSON.parse(
  await readFile('pipeline/character-v2/band-attachments-plan-2.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'pipeline/character/motion_band_lower.py',
  'scripts/character-v2-hamstring-cuff-actual.mjs',
  'scripts/character-v2-hamstring-cuff-actual-report.mjs',
  'scripts/character-v2-hamstring-cuff-source-proof.mjs',
  'assets/exercises/seated-band-hamstring-curl.glb',
  'scripts/character-v2-hamstring-cuff.mjs',
  'scripts/character-v2-hamstring-cuff-yz.mjs',
  'scripts/character-v2-hamstring-cuff-plan.mjs',
  'scripts/character-v2-hamstring-cuff-normals.mjs',
  'scripts/character-v2-band-normal-values.mjs',
  'scripts/character-v2-band-attachment-orientation.mjs',
  'scripts/character-v2-band-attachments-preflight.mjs',
  'pipeline/character-v2/band-normal-codec-replay-4-diagnostic.json',
  'pipeline/character-v2/certify_band_normal_encoding_v4.py',
  'pipeline/character-v2/catalog-v2-bands-2/manifest.json',
  'pipeline/character-v2/band-plan.json',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const construction = await deriveCuffYZ();
assert(construction.feasible, 'No positive-area cuff construction');
const physical = await measureCuffYZ(construction);
assert.deepEqual(physical.failures, []);
const value = {
  schema: 'kimorel.hamstring-cuff-plan/v1',
  selection: ['seated-band-hamstring-curl'],
  bodySha256: base.bodySha256,
  sources,
  result: { id: 'seated-band-hamstring-curl', construction, physical },
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = 'pipeline/character-v2/hamstring-cuff-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log(
  'CUFF_YZ_SOURCE',
  construction.cuffDelta,
  physical.maximumCuffGap,
  physical.maximumCuffPenetration,
  'not exported',
);
