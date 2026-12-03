/** New evidence only: never replace historical rejected band reports. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { bandsFolder, validateBand } from './character-v2-bands-numeric-qa.mjs';
import {
  valueCertificatePath,
  makeNormalValueCertificate,
} from './character-v2-band-normal-values.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const numericReportPath = bandsFolder + 'actual-numeric-qa-report.json';
export async function numericBandReport() {
  const certificate = await makeNormalValueCertificate(),
    manifest = JSON.parse(
      await readFile(bandsFolder + 'manifest.json', 'utf8'),
    ),
    results = [];
  for (const { id } of manifest.selection) {
    try {
      results.push(
        await validateBand(id, await readFile(bandsFolder + id + '.glb'), {
          before: await readFile(bandsFolder + id + '-native-before-patch.glb'),
          patchReport: manifest.bodyBytePatches[id],
          rootY: manifest.contactCorrections[id].rootY,
        }),
      );
    } catch (error) {
      results.push({
        id,
        status: 'rejected',
        error: error.message,
        actual121FrameBodyAndContactGates: 'attempted-not-proven-pass',
      });
    }
  }
  const passedIds = results
    .filter((r) => r.status === 'actual-engineering-pass')
    .map((r) => r.id);
  return {
    schema: 'kimorel.bands-numeric-actual-qa/v1',
    status:
      passedIds.length === 6
        ? 'six-actual-engineering-pass'
        : 'partial-or-rejected',
    normalContract: certificate.status,
    normalCertificateSha256: sha(await readFile(valueCertificatePath)),
    checkerSha256: sha(
      await readFile('scripts/character-v2-bands-numeric-qa.mjs'),
    ),
    numericProofCheckerSha256: sha(
      await readFile('scripts/character-v2-band-normal-values.mjs'),
    ),
    frozenPhysicalValidatorSha256: manifest.sources.qa,
    manifestSha256: sha(await readFile(bandsFolder + 'manifest.json')),
    previousScopedEngineeringCandidates: 55,
    passedIds,
    engineeringCandidateCount: 55 + passedIds.length,
    pendingCount: 45 - passedIds.length,
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
    gpuBitIdentityClaim: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const report = await numericBandReport();
  await writeFile(numericReportPath, JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
  });
  console.log(JSON.stringify(report));
}
