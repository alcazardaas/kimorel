/** Actual-only report; never runs authoring or changes a native artifact. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import {
  folder,
  validateBinding,
  validateActual,
} from './character-v2-floor-press-qa.mjs';
await validateBinding();
const report = {
  schema: 'kimorel.floor-press-actual/v1',
  results: [
    await validateActual(
      'dumbbell-floor-press',
      await readFile(folder + 'dumbbell-floor-press.glb'),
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
console.log('FLOOR_PRESS_ACTUAL', report);
