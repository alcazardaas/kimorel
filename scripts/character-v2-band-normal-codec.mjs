/** Fail-closed normal proof getter. Missing/rejected proof never aborts test collection. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  auditNormalReplay,
  assertExactNormalReplay,
} from './character-v2-band-normal-audit.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const path = 'pipeline/character-v2/band-normal-encoding-certificate-2.json';
const diagnosticBytes = await readFile(
    'pipeline/character-v2/band-normal-codec-replay-2-diagnostic.json',
  ),
  diagnostic = JSON.parse(diagnosticBytes),
  audit = auditNormalReplay(diagnostic);
const certificateBytes = await readFile(path).catch((error) => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
const certificate = certificateBytes ? JSON.parse(certificateBytes) : null;
const bindings = {
  sourceSha256: sha(
    await readFile('pipeline/character-v2/certify_band_normal_encoding_v3.py'),
  ),
  previousFailedReplaySha256: sha(
    await readFile('pipeline/character-v2/certify_band_normal_encoding.py'),
  ),
  sourceBandSha256: sha(await readFile('pipeline/character/motion_band.py')),
  nativeManifestSha256: sha(
    await readFile('pipeline/character-v2/catalog-v2-bands-2/manifest.json'),
  ),
};

function requireCertificate() {
  // Rejected finite values and signed-zero differences remain rejected. No
  // synthetic certificate, canonicalization, epsilon, or caller bypass exists.
  assertExactNormalReplay(diagnostic);
  assert(
    certificate,
    'Normal proof unavailable: exact native encoding certificate is absent',
  );
  assert.equal(certificate.schema, 'kimorel.band-normal-codec/v1');
  assert.equal(certificate.status, 'exact-float32-source-encoding-pass');
  assert.equal(certificate.blender, '5.2.4 LTS');
  assert.equal(certificate.buildHash, 'cd5dc428cce1');
  assert.equal(certificate.diagnosticSha256, sha(diagnosticBytes));
  for (const [key, value] of Object.entries(bindings))
    assert.equal(
      certificate[key],
      value,
      'Normal proof source binding changed',
    );
  assert.equal(certificate.sourceSha256, diagnostic.sourceSha256);
  assert.deepEqual(certificate.exporterSources, {
    'blender/exp/primitive_extract.py':
      'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
    'io/com/constants.py':
      '199e6ef99c863b8bc0027c71a85a0e114cb798b2b006a8e1f0ade3edb24e7e13',
  });
  assert.equal(certificate.records.length, 72);
  assert.equal(Object.keys(certificate.assets).length, 6);
  return certificate;
}
const key = (p) => p.map((x) => Math.round(x * 1e6)).join(',');
export function assertEncodedBandNormals(id, band) {
  const certificate = requireCertificate(),
    normals = new Map(
      certificate.records.map((r) => [key(r.position), r.normalFloat32Hex]),
    );
  assert.equal(normals.size, 72);
  assert.equal(certificate.assets[id]?.exactNormalVertices, 72);
  const p = band.geometry.attributes.position,
    n = band.geometry.attributes.normal;
  assert.equal(p.count, 72);
  assert.equal(n.count, 72);
  for (let i = 0; i < 72; i++) {
    const expected = normals.get(key([p.getX(i), p.getY(i), p.getZ(i)]));
    assert(expected, 'Missing original tube normal position');
    const actual = Buffer.alloc(12);
    for (let j = 0; j < 3; j++)
      actual.writeFloatLE(n.getComponent(i, j), j * 4);
    assert.equal(
      actual.toString('hex'),
      expected,
      'Exact native source-normal encoding mismatch',
    );
    const square = n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2;
    assert(
      Number.isFinite(square) && Math.abs(square - 1) <= 4 * 2 ** -23,
      'Encoded normal violates float32 unit arithmetic bound',
    );
    assert(
      certificate.records.find(
        (r) => key(r.position) === key([p.getX(i), p.getY(i), p.getZ(i)]),
      ).sourceOutwardDot > 0,
      'Encoded normal is not outward',
    );
  }
}
export function assertCertifiedActualAsset(id, bytes) {
  const certificate = requireCertificate();
  assert.equal(
    sha(bytes),
    certificate.assets[id]?.sha256,
    'Actual normal-certified asset changed',
  );
}
export const normalCodecEvidence = {
  status: 'rejected-normal-proof',
  certificatePath: path,
  certificatePresent: certificate !== null,
  certificateSha256: certificateBytes ? sha(certificateBytes) : null,
  diagnosticSha256: sha(diagnosticBytes),
  diagnosticMatmulDtype: diagnostic.matmulDtype,
  audit,
  checkerSha256: sha(await readFile(new URL(import.meta.url))),
  frozenNormalFailureSha256: sha(
    await readFile('pipeline/character-v2/band-native-qa-first-failure.json'),
  ),
};
