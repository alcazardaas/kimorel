/** Fresh actual-only report; --check is read-only reproduction. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import {
  supportCoupledFolder,
  validateSupportCoupledBinding,
  validateSupportCoupledExercise,
} from './character-v2-support-coupled-qa-v2.mjs';
const manifest = await validateSupportCoupledBinding();
const results = [];
for (const row of manifest.selection)
  results.push(
    await validateSupportCoupledExercise(
      row.id,
      await readFile(supportCoupledFolder + row.id + '.glb'),
    ),
  );
const report = {
  schema: 'kimorel.support-coupled-qa/v1',
  status: 'actual-engineering-pass-pending-parent-verification',
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
  validatorSources: Object.fromEntries(
    await Promise.all(
      [
        'scripts/character-v2-support-coupled-qa.mjs',
        'scripts/character-v2-support-coupled-qa-v2.mjs',
        'scripts/character-v2-support-coupled-report-v2.mjs',
        'pipeline/character-v2/support-coupled-checker-path-failure.json',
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
const file = supportCoupledFolder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(
  'COUPLED_SUPPORT_ACTUAL',
  results.map((r) => r.id),
  process.argv.includes('--check') ? 'REPRODUCED' : 'FRESH_REPORT',
);
