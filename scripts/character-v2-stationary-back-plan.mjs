/** Explicit fresh capture or exact read-only shared-stationary-back plan reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ids, derive } from './character-v2-stationary-back.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const base = JSON.parse(
  await readFile('pipeline/character-v2/supine-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'assets/exercises/straight-leg-raise.glb',
  'assets/exercises/supine-heel-slide.glb',
  'scripts/character-v2-stationary-back.mjs',
  'scripts/character-v2-stationary-back-plan.mjs',
  'scripts/character-v2-support-root-virtual.mjs',
  'pipeline/character-v2/pike_contact.py',
  'pipeline/character/motion_floor.py',
  'scripts/character-v2-shoulder-candidate-floor.mjs',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const results = [];
for (const id of ids) results.push(await derive(id));
const value = {
  schema: 'kimorel.stationary-back-plan/v1',
  bodySha256: base.bodySha256,
  sources,
  selection: ids,
  results,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const path = 'pipeline/character-v2/stationary-back-plan.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(path)), value);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
}
for (const r of results)
  console.log(
    'STATIONARY_BACK_PLAN',
    r.id,
    r.construction,
    'root',
    Math.min(...[r.rootY]),
    Math.max(...[r.rootY]),
    'floor',
    r.physical.minimumSkinY,
    'edge',
    r.physical.edgeRatio,
    'failures',
    r.physical.failures,
  );
