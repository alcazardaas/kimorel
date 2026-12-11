/** Explicit diagnostic capture or exact source/hash-bound reproduction; never exports. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  deriveCuff,
  assertCuffCertificate,
} from './character-v2-hamstring-cuff.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const base = JSON.parse(
  await readFile('pipeline/character-v2/band-attachments-plan-2.json'),
);
const paths = [
  ...Object.keys(base.sources),
  'assets/exercises/seated-band-hamstring-curl.glb',
  'scripts/character-v2-hamstring-cuff.mjs',
  'scripts/character-v2-hamstring-cuff-report.mjs',
  'scripts/character-v2-band-attachments-preflight.mjs',
];
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(paths)].sort().map(async (p) => [p, sha(await readFile(p))]),
  ),
);
const result = assertCuffCertificate(await deriveCuff());
const report = {
  schema: 'kimorel.hamstring-cuff-axial-diagnostic/v1',
  status: 'tested-axial-family-rejected-not-general-impossibility',
  selection: [result.id],
  bodySha256: base.bodySha256,
  sources,
  result,
  nativeExported: false,
  sourceReady: false,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file =
  'pipeline/character-v2/hamstring-cuff-source-diagnostics-1/report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else {
  assert(
    process.argv.includes('--capture'),
    'Use explicit --capture or --check',
  );
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
console.log(
  'CUFF_AXIAL_REJECTED',
  result.phases[37].bestPossibleGap,
  'minimum possible gap at frame37; no exporter',
);
