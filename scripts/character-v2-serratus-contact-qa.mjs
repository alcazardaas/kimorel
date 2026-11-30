/** Actual-GLB contact-only successor; fixed anatomical patches remain unchanged. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  validateRepairExercise,
  repairFolder,
} from './character-v2-basic-repair-qa.mjs';

export const contactFolder =
  'pipeline/character-v2/catalog-v2-serratus-contact-1/';
export const declaration = { rootY: -0.001727, spineX: -0.0764 };
const inputBody = {
  'source.blend':
    '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
  'character.glb':
    '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
  'native-weight-proof.json':
    '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
};
const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function validateSerratusContact(bytes) {
  return validateRepairExercise('supine-serratus-punch', bytes, {
    contactCorrection: declaration,
  });
}
export async function validateSerratusBinding() {
  const manifest = JSON.parse(
    await readFile(contactFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(manifest.schema, 'kimorel.serratus-contact/v1');
  assert.deepEqual(manifest.contactCorrection, declaration);
  assert.deepEqual(manifest.inputBody, inputBody);
  assert.deepEqual(Object.keys(manifest.exercises), ['supine-serratus-punch']);
  for (const n of [
    'source.blend',
    'character.glb',
    'native-weight-proof.json',
  ]) {
    const before = await readFile(repairFolder + n),
      after = await readFile(contactFolder + n);
    assert.equal(sha(before), manifest.inputBody[n]);
    assert.deepEqual(
      after,
      before,
      'Contact-only variant changed immutable body',
    );
  }
  for (const [file, key] of [
    ['build_serratus_contact.py', 'sourceSha256'],
    ['serratus_contact.py', 'contactSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
  ])
    assert.equal(
      sha(await readFile('pipeline/character-v2/' + file)),
      manifest[key],
    );
  for (const [name, info] of Object.entries(manifest.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|blend|json)$/.test(name));
    const b = await readFile(contactFolder + name);
    assert.equal(b.length, info.bytes);
    assert.equal(sha(b), info.sha256);
  }
  assert.equal(manifest.humanApproval, false);
  assert.equal(manifest.anatomicalValidation, false);
  assert.equal(manifest.physicalDeviceApproval, false);
  return manifest;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await validateSerratusBinding();
  console.log(
    JSON.stringify(
      await validateSerratusContact(
        await readFile(contactFolder + 'supine-serratus-punch.glb'),
      ),
      null,
      2,
    ),
  );
}
