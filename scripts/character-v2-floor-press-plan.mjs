/** Explicit isolated floor-press analytic capture or exact replay. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { derive, ids } from './character-v2-floor-press.mjs';
const base = JSON.parse(
  await readFile('pipeline/character-v2/bench-press-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'assets/exercises/dumbbell-floor-press.glb',
  'assets/equipment/dumbbell.glb',
  'pipeline/character/motion_strength.py',
  'scripts/character-v2-supported-loads-preflight.mjs',
  'scripts/character-v2-supported-loads-contracts.mjs',
  'scripts/character-v2-floor-press.mjs',
  'scripts/character-v2-floor-press-plan.mjs',
  'scripts/character-v2-floor-press-report.mjs',
  'scripts/character-v2-floor-press-source-proof.mjs',
  'scripts/character-v2-floor-press.test.mjs',
  'scripts/character-v2-floor-press-actual.test.mjs',
  'pipeline/character-v2/floor_press_action.py',
  'pipeline/character-v2/standing_load_action.py',
  'pipeline/character-v2/supported_loads.py',
  'pipeline/character-v2/bench_press.py',
  'pipeline/tests/test_floor_press.py',
];
const sources = {};
for (const p of [...new Set(paths)].sort())
  sources[p] = createHash('sha256')
    .update(await readFile(p))
    .digest('hex');
const construction = await derive();
assert.deepEqual(construction.physical.failures, []);
const value = {
  schema: 'kimorel.floor-press-plan/v1',
  selection: ids,
  bodySha256: base.bodySha256,
  sources,
  results: [construction],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = 'pipeline/character-v2/floor-press-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log('FLOOR_PRESS_PLAN', construction.physical);
