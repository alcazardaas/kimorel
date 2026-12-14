/** Actual-only report; never runs authoring or changes a native artifact. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import {
  folder,
  validateBinding,
  validateActual,
} from './character-v2-hip-thrust-qa.mjs';
await validateBinding();
const report = {
  schema: 'kimorel.hip-thrust-actual/v1',
  results: [
    await validateActual(
      'hip-thrust',
      await readFile(folder + 'hip-thrust.glb'),
    ),
  ],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = folder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log('HIP_THRUST_ACTUAL', report);
