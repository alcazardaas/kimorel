/** Explicit fresh capture or exact read-only shared-supine plan reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ids, derive } from './character-v2-supine.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const base = JSON.parse(
  await readFile('pipeline/character-v2/superman-plan.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'assets/exercises/bicycle-crunch.glb',
  'assets/exercises/curl-up.glb',
  'scripts/character-v2-supine.mjs',
  'scripts/character-v2-supine-plan.mjs',
  'scripts/character-v2-support-root-virtual.mjs',
  'pipeline/character-v2/pike_contact.py',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const results = [];
for (const id of ids) results.push(await derive(id));
const value = {
  schema: 'kimorel.supine-plan/v1',
  bodySha256: base.bodySha256,
  sources,
  selection: ids,
  results,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const path = 'pipeline/character-v2/supine-plan.json';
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
    'SUPINE_PLAN',
    r.id,
    r.construction,
    'root',
    Math.min(...r.rootSamples),
    Math.max(...r.rootSamples),
    'floor',
    r.physical.minimumSkinY,
    'edge',
    r.physical.edgeRatio,
    'failures',
    r.physical.failures,
  );
