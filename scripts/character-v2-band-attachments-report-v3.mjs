/** New target-bound actual report; never updates a failed or historical report. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { validateAttachmentBand } from './character-v2-band-attachments-qa-v3.mjs';
import {
  attachmentFolder,
  attachmentNormalPath,
  makeAttachmentNormalCertificate,
} from './character-v2-band-attachment-normals-v2.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function attachmentActualReport() {
  const bytes = await readFile(attachmentFolder + 'manifest.json'),
    manifest = JSON.parse(bytes);
  for (const [path, hash] of Object.entries(manifest.sourceBindings))
    assert.equal(
      sha(await readFile(path)),
      hash,
      'Native source binding changed ' + path,
    );
  for (const [name, value] of Object.entries(manifest.files)) {
    const data = await readFile(attachmentFolder + name);
    assert.equal(sha(data), value.sha256);
    assert.equal(data.length, value.bytes);
  }
  const certificate = await makeAttachmentNormalCertificate();
  assert.deepEqual(
    certificate,
    JSON.parse(await readFile(attachmentNormalPath, 'utf8')),
  );
  const results = [];
  for (const { id } of manifest.selection)
    results.push(
      await validateAttachmentBand(
        id,
        await readFile(attachmentFolder + id + '.glb'),
        {
          before: await readFile(
            attachmentFolder + id + '-native-before-patch.glb',
          ),
          patchReport: manifest.bodyBytePatches[id],
          rootY: manifest.contactCorrections[id].rootY,
        },
      ),
    );
  return {
    schema: 'kimorel.band-attachment-actual-qa/v1',
    status: 'actual-engineering-pass-pending-parent-closure',
    manifestSha256: sha(bytes),
    orientationProof: {
      originalCheckerSha256: sha(
        await readFile('scripts/character-v2-band-attachments-qa-v2.mjs'),
      ),
      successorCheckerSha256: sha(
        await readFile('scripts/character-v2-band-attachments-qa-v3.mjs'),
      ),
      predicateSha256: sha(
        await readFile('scripts/character-v2-band-attachment-orientation.mjs'),
      ),
      policy:
        'Finite nonzero quaternions normalized before SAME1e-10 dot-angle criterion; no source/asset/physical threshold change',
    },
    nativeFileHashesVerified: Object.keys(manifest.files).length,
    sourceBindingsVerified: Object.keys(manifest.sourceBindings).length,
    normalCertificateSha256: sha(await readFile(attachmentNormalPath)),
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
    pending: [
      'Full ordinary checks',
      'Independent verification',
      'Actual reimported views',
      'Parent work-unit commit',
    ],
    rejected: [
      'seated-band-hamstring-curl: retained original cuff gap27.426800mm exceeds25mm',
    ],
    inventoryClaim:
      'Only these actual results; prior65/new union must be independently reconciled, never inferred from preflight',
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const report = await attachmentActualReport(),
    path = attachmentFolder + 'qa-report.json';
  if (process.argv.includes('--check'))
    assert.deepEqual(report, JSON.parse(await readFile(path, 'utf8')));
  else
    await writeFile(path, JSON.stringify(report, null, 2) + '\n', {
      flag: 'wx',
    });
  console.log(
    'ACTUAL_ATTACHMENT_REPORT',
    report.results.length,
    'pending parent closure',
  );
}
