/** Fresh actual-only report; --check is read-only reproduction. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  pikeFolder,
  validatePikeBinding,
  validatePikeExercise,
} from './character-v2-pike-qa-v2.mjs';
const manifest = await validatePikeBinding();
const results = [];
for (const row of manifest.selection)
  results.push(
    await validatePikeExercise(
      row.id,
      await readFile(pikeFolder + row.id + '.glb'),
    ),
  );
const report = {
  schema: 'kimorel.pike-qa/v1',
  status: 'actual-engineering-pass-pending-parent-verification',
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
  validatorSources: Object.fromEntries(
    await Promise.all(
      [
        'scripts/character-v2-pike-qa-v2.mjs',
        'scripts/character-v2-pike-report-v2.mjs',
      ].map(async (path) => [
        path,
        createHash('sha256')
          .update(await readFile(path))
          .digest('hex'),
      ]),
    ),
  ),
  results,
};
const file = pikeFolder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(
  'PIKE_ACTUAL',
  results.map((r) => r.id),
  process.argv.includes('--check') ? 'REPRODUCED' : 'FRESH_REPORT',
);
