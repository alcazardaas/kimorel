/** Explicit isolated bench-press construction capture or exact replay. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  derive,
  ids,
  measure,
  benchVirtual,
} from './character-v2-bench-press.mjs';
const base = JSON.parse(
  await readFile('pipeline/character-v2/hip-thrust-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'scripts/character-v2-stationary-back.mjs',
  'assets/exercises/barbell-bench-press.glb',
  'scripts/character-v2-bench-press.mjs',
  'scripts/character-v2-bench-press-plan.mjs',
  'scripts/character-v2-bench-press-report.mjs',
  'scripts/character-v2-bench-press-source-proof.mjs',
  'scripts/character-v2-bench-press.test.mjs',
  'scripts/character-v2-bench-press-actual.test.mjs',
  'pipeline/tests/test_bench_press.py',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [
      p,
      createHash('sha256')
        .update(await readFile(p))
        .digest('hex'),
    ]),
  ),
);
const construction = await derive(),
  physical = await measure(await benchVirtual(construction));
assert.deepEqual(physical.failures, []);
const value = {
  schema: 'kimorel.bench-press-plan/v1',
  selection: ids,
  bodySha256: base.bodySha256,
  sources,
  results: [
    {
      id: ids[0],
      construction,
      morphReference: 'original-canonical-before-torso-placement',
      physical,
    },
  ],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = 'pipeline/character-v2/bench-press-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log('BENCH_PRESS_PLAN', physical);
