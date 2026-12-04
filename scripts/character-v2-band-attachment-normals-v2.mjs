/** New target-bound certificate; reuse only frozen source mathematical records. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {
  compileNormalValues,
  auditActualNormalValues,
} from './character-v2-band-normal-values.mjs';
export const attachmentFolder =
  'pipeline/character-v2/catalog-v2-band-attachments-2/';
export const attachmentNormalPath =
  attachmentFolder + 'normal-value-certificate.json';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function attachmentNormalInputs() {
  // Source records are frozen and validated before any new actual NORMAL read.
  const source = await compileNormalValues();
  const manifestBytes = await readFile(attachmentFolder + 'manifest.json'),
    manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.schema, 'kimorel.band-attachments/v1');
  assert.deepEqual(manifest.toolchain, {
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
  });
  for (const [path, hash] of Object.entries(manifest.sourceBindings))
    assert.equal(
      sha(await readFile(path)),
      hash,
      'Native source binding changed: ' + path,
    );
  assert.equal(
    manifest.sourceBindings['pipeline/character-v2/band_action.py'],
    source.bindings.sourceBindings['pipeline/character-v2/band_action.py'],
    'Frozen tube constructor differs',
  );
  assert.equal(
    manifest.sourceBindings['pipeline/character-v2/build_exercise_pilot.py'],
    source.bindings.sourceBindings[
      'pipeline/character-v2/build_exercise_pilot.py'
    ],
    'Coordinate construction differs',
  );
  assert.deepEqual(manifest.exporterSources, {
    'blender/exp/nodes.py':
      '4ee23688b86f3250057b305fe9397755e6be1dcb4dd99c7ecc39e879a3f9cbcb',
    'blender/exp/primitive_extract.py':
      'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
    'io/com/constants.py':
      '199e6ef99c863b8bc0027c71a85a0e114cb798b2b006a8e1f0ade3edb24e7e13',
  });
  const plan = JSON.parse(
    await readFile(
      'pipeline/character-v2/band-attachments-plan-2.json',
      'utf8',
    ),
  );
  assert.deepEqual(
    manifest.selection.map((r) => r.id).sort(),
    [...plan.selection].sort(),
    'New target selection differs from complete preflight',
  );
  assert.deepEqual(
    Object.keys(manifest.exercises).sort(),
    [...plan.selection].sort(),
  );
  assert(manifest.selection.length > 0 && manifest.selection.length <= 7);
  assert.equal(
    new Set(manifest.selection.map((r) => r.id)).size,
    manifest.selection.length,
  );
  return {
    ...source,
    manifest,
    bindings: {
      sourceMathematicalRecords: source.bindings,
      manifest: sha(manifestBytes),
      sourceBindings: manifest.sourceBindings,
      exporterSources: manifest.exporterSources,
    },
  };
}
export async function makeAttachmentNormalCertificate() {
  const compiled = await attachmentNormalInputs(),
    assets = {};
  for (const { id } of compiled.manifest.selection)
    assets[id] = auditActualNormalValues(
      id,
      await readFile(attachmentFolder + id + '.glb'),
      compiled,
    );
  return {
    schema: 'kimorel.band-attachment-normal-values/v1',
    status: 'exact-finite-float32-values-pass-not-byte-identity',
    bindings: compiled.bindings,
    records: compiled.records,
    assets,
    normalVertices: 72 * compiled.manifest.selection.length,
    signedZeroEquivalences: Object.values(assets).reduce(
      (s, a) => s + a.signedZeroEquivalences,
      0,
    ),
    nonzeroValueDifferences: 0,
    byteIdentityClaim: false,
    gpuBitIdentityClaim: false,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
export async function assertAttachmentNormalValues(id, bytes) {
  const certificate = JSON.parse(await readFile(attachmentNormalPath, 'utf8'));
  assert.deepEqual(
    certificate,
    await makeAttachmentNormalCertificate(),
    'New target normal certificate changed',
  );
  return auditActualNormalValues(id, bytes, await attachmentNormalInputs());
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const certificate = await makeAttachmentNormalCertificate();
  await writeFile(
    attachmentNormalPath,
    JSON.stringify(certificate, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log(
    'ATTACHMENT_NORMAL_VALUES',
    certificate.normalVertices,
    'NOT byte identity',
  );
}
