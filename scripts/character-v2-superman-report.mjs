/** Fresh actual-only report or read-only exact reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import {
  validateBinding,
  validateActual,
  folder,
} from './character-v2-superman-qa.mjs';
await validateBinding();
const report = {
  schema: 'kimorel.superman-qa/v1',
  results: [await validateActual(await readFile(folder + 'superman.glb'))],
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = folder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(
  'SUPERMAN_ACTUAL',
  process.argv.includes('--check') ? 'REPRODUCED' : 'FRESH_REPORT',
);
