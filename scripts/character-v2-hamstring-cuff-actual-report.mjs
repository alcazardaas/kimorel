/** New cuff target actual proof; explicit fresh capture or exact reproduction. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import {
  cuffFolder,
  validateCuffBinding,
} from './character-v2-hamstring-cuff-actual.mjs';
import { validateAttachmentBand } from './character-v2-hamstring-cuff-qa.mjs';
const m = await validateCuffBinding(),
  results = [];
for (const { id } of m.selection)
  results.push(
    await validateAttachmentBand(id, await readFile(cuffFolder + id + '.glb'), {
      before: await readFile(cuffFolder + id + '-native-before-patch.glb'),
      patchReport: m.bodyBytePatches[id],
      ...m.contactCorrections[id],
    }),
  );
const value = {
  schema: 'kimorel.hamstring-cuff-actual-qa/v1',
  results,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = cuffFolder + 'qa-report.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), value);
else
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
console.log(
  'CUFF_ACTUAL',
  process.argv.includes('--check') ? 'REPRODUCED' : 'FRESH',
);
