/** Independent basic-batch diagnostics. Failure never activates an export. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';

const folder = 'pipeline/character-v2/catalog-v2-basic-1/';
const sha = (value) => createHash('sha256').update(value).digest('hex');
export async function validateBasicBatch() {
  const manifest = JSON.parse(await readFile(folder + 'manifest.json', 'utf8'));
  assert.equal(manifest.schema, 'kimorel.basic-catalog/v1');
  assert.equal(manifest.inventory.length, 31);
  assert.equal(new Set(manifest.inventory.map((row) => row.id)).size, 31);
  for (const [name, expected] of Object.entries(manifest.derivedBody))
    assert.equal(
      sha(await readFile('pipeline/character-v2/catalog-v2-groin-1/' + name)),
      expected,
    );
  for (const [file, key] of [
    ['build_basic_catalog.py', 'sourceSha256'],
    ['basic_catalog.py', 'helperSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
    ['catalog_motion.py', 'adapterSha256'],
  ])
    assert.equal(
      sha(await readFile('pipeline/character-v2/' + file)),
      manifest[key],
    );
  for (const [name, info] of Object.entries(manifest.files)) {
    assert(!name.includes('/') && !name.includes('..'));
    assert.equal(sha(await readFile(folder + name)), info.sha256);
  }
  const profiles = JSON.parse(
    await readFile('pipeline/character/motion-profiles.json', 'utf8'),
  );
  const results = [];
  for (const row of manifest.inventory) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
    const bytes = await readFile(folder + row.id + '.glb');
    assert.equal(sha(bytes), manifest.exercises[row.id].sha256);
    try {
      const report = await validateRetargetExercise(row.id, bytes, {
        clip: row.clip,
        kind: row.kind,
        profile: profiles[row.id],
      });
      results.push({ status: 'passed-core-and-semantic-support', ...report });
    } catch (error) {
      results.push({ id: row.id, status: 'rejected', error: error.message });
    }
  }
  return {
    schema: 'kimorel.basic-catalog-qa/v1',
    results,
    passed: results.filter((row) => row.status !== 'rejected').length,
    rejected: results.filter((row) => row.status === 'rejected').length,
    limitations: [
      'Paired/sliding contact patch validation and visual acceptance remain required before activation.',
    ],
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = await validateBasicBatch();
  console.log(JSON.stringify(result, null, 2));
  if (result.rejected) process.exitCode = 1;
}
