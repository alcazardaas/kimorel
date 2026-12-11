/** Fresh shared actual report or exact read-only reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { ids } from './character-v2-stationary-back.mjs';
import {
  folder,
  validateBinding,
  validateActual,
} from './character-v2-stationary-back-qa.mjs';
await validateBinding();
const results = [];
for (const id of ids)
  results.push(await validateActual(id, await readFile(folder + id + '.glb')));
const report = {
    schema: 'kimorel.stationary-back-qa/v1',
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  },
  file = folder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(
  'STATIONARY_BACK_ACTUAL',
  process.argv.includes('--check') ? 'REPRODUCED' : 'FRESH_REPORT',
);
