/** Parent-native artifacts only. Check mode never writes or promotes exercises. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateSupportedLoad } from './character-v2-shoulder-loads-supported-v2.mjs';
import { validateSharedLoad } from './character-v2-shoulder-loads-shared.mjs';
import {
  validateShoulderLoadsBinding,
  shoulderLoadsFolder,
  shoulderLoadByteProof,
  sha,
} from './character-v2-shoulder-loads-reference.mjs';
export async function shoulderLoadsReport() {
  const manifest = await validateShoulderLoadsBinding(),
    results = [];
  for (const row of manifest.selection) {
    const bytes = await readFile(shoulderLoadsFolder + row.id + '.glb'),
      byteProof = await shoulderLoadByteProof(row.id, bytes),
      report = await (row.id === 'dumbbell-pullover'
        ? validateSupportedLoad(row.id, bytes)
        : validateSharedLoad(row.id, bytes, 0));
    results.push({ ...report, byteProof });
  }
  return {
    schema: 'kimorel.shoulder-loads-qa/v1',
    status: 'two-actual-engineering-pass-pending-parent-verification',
    manifestSha256: sha(await readFile(shoulderLoadsFolder + 'manifest.json')),
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const report = await shoulderLoadsReport(),
    file = shoulderLoadsFolder + 'qa-report.json';
  if (process.argv.includes('--check'))
    assert.deepEqual(JSON.parse(await readFile(file)), report);
  else await writeFile(file, JSON.stringify(report, null, 2) + '\n');
  console.log('SHOULDER_LOADS_ACTUAL_QA_PASS', report.results.length);
}
