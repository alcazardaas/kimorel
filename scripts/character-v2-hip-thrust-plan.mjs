/** Explicit isolated hip-thrust construction capture or exact replay. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { derive, ids } from './character-v2-hip-thrust.mjs';
import { preflightShared } from './character-v2-shared-preflight.mjs';
const base = JSON.parse(
  await readFile('pipeline/character-v2/rear-bar-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'pipeline/character-v2/shared_loads.py',
  'pipeline/character-v2/shared_load_action.py',
  'pipeline/character-v2/rigid_support_props.py',
  'assets/exercises/hip-thrust.glb',
  'scripts/character-v2-hip-thrust.mjs',
  'scripts/character-v2-hip-thrust-plan.mjs',
  'scripts/character-v2-hip-thrust-source-proof.mjs',
  'scripts/character-v2-hip-thrust-report.mjs',
  'scripts/character-v2-hip-thrust.test.mjs',
  'scripts/character-v2-hip-thrust-actual.test.mjs',
  'pipeline/tests/test_hip_thrust.py',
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
const construction = await derive();
const physical = await preflightShared(ids[0], { rootY: construction.rootY });
assert.deepEqual(physical.failures, []);
const value = {
  schema: 'kimorel.hip-thrust-plan/v1',
  selection: ids,
  bodySha256: base.bodySha256,
  sources,
  results: [
    {
      id: ids[0],
      construction,
      morphReference: 'original-canonical-unmodified',
      physical,
    },
  ],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = 'pipeline/character-v2/hip-thrust-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
console.log('HIP_THRUST_PLAN', construction.rootY, physical);
