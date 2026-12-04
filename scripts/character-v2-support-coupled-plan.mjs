/** Explicit fresh plan from complete analytic source/body constraints; never exports. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deriveCoupled } from './character-v2-support-coupled-preflight.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const old = JSON.parse(
  await readFile('pipeline/character-v2/support-root-plan.json'),
);
const files = [
  ...Object.keys(old.sources),
  'assets/exercises/half-kneeling-hip-flexor-stretch.glb',
  'pipeline/character-v2/support_coupled.py',
  'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
  'pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json',
  'pipeline/character-v2/catalog-v2-basic-repair-1/native-weight-proof.json',
  ...['plan', 'preflight', 'virtual', 'qa', 'byte-proof', 'report'].map(
    (n) => 'scripts/character-v2-support-coupled-' + n + '.mjs',
  ),
];
const results = [await deriveCoupled()];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(files)].sort().map(async (f) => [f, sha(await readFile(f))]),
  ),
);
await writeFile(
  'pipeline/character-v2/support-coupled-plan.json',
  JSON.stringify(
    {
      schema: 'kimorel.support-coupled-preflight/v1',
      status: 'virtual-diagnostics-not-exports',
      bodySha256: sha(await readFile(bodyFile)),
      sources,
      results,
    },
    null,
    2,
  ) + '\n',
  { flag: 'wx' },
);
console.log(results.map((r) => [r.id, r.status, r.footPitch, r.failures]));
