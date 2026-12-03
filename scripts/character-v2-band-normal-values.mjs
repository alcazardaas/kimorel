/** Explicit numeric Float32 proof: opposite-sign zero only, never byte identity. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { bandRaw } from './character-v2-band-raw-qa.mjs';
export const valueCertificatePath =
  'pipeline/character-v2/band-normal-value-certificate.json';
export const valuePaths = {
  diagnostic:
    'pipeline/character-v2/band-normal-codec-replay-4-diagnostic.json',
  source: 'pipeline/character-v2/certify_band_normal_encoding_v4.py',
  manifest: 'pipeline/character-v2/catalog-v2-bands-2/manifest.json',
  plan: 'pipeline/character-v2/band-plan.json',
};
const pinned = {
  manifest: '1442fdb859e2a2449cebfb2f7e68aba1309ff6bfc2f384d6fb9c9e26e49666bf',
  diagnostic:
    'ea0bddb782c84be30a970405590c341bc0a4b6b23b6bd95805ebb8dceaf6e3b2',
  source: '732713cc60c084730b130b132aa3b405fff7b6a35c4b370550c27e877f7fc100',
};
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function equalFiniteNormalWord(a, b) {
  assert(Number.isInteger(a) && a >= 0 && a <= 0xffffffff);
  assert(Number.isInteger(b) && b >= 0 && b <= 0xffffffff);
  assert(
    (a & 0x7f800000) !== 0x7f800000 && (b & 0x7f800000) !== 0x7f800000,
    'Non-finite normal value',
  );
  return a === b || ((a & 0x7fffffff) === 0 && (b & 0x7fffffff) === 0);
}
export function assertNormalValueHex(expectedHex, actualHex) {
  assert(
    /^[0-9a-f]{24}$/.test(expectedHex) && /^[0-9a-f]{24}$/.test(actualHex),
  );
  const expected = Buffer.from(expectedHex, 'hex'),
    actual = Buffer.from(actualHex, 'hex');
  let signedZeroEquivalences = 0;
  for (let i = 0; i < 3; i++) {
    const a = expected.readUInt32LE(i * 4),
      b = actual.readUInt32LE(i * 4);
    assert(equalFiniteNormalWord(a, b), 'Nonzero Float32 normal value differs');
    if (a !== b) signedZeroEquivalences++;
  }
  const square = [0, 4, 8].reduce(
    (sum, i) => sum + actual.readFloatLE(i) ** 2,
    0,
  );
  assert(Math.abs(square - 1) <= 4 * 2 ** -23, 'Normal unit arithmetic bound');
  return signedZeroEquivalences;
}
export async function normalValueInputs() {
  return Object.fromEntries(
    await Promise.all(
      Object.entries(valuePaths).map(async ([name, path]) => [
        name,
        await readFile(path),
      ]),
    ),
  );
}
export async function compileNormalValues(inputs) {
  inputs ??= await normalValueInputs();
  for (const [name, hash] of Object.entries(pinned))
    assert.equal(sha(inputs[name]), hash, 'Pinned normal value source changed');
  const diagnostic = JSON.parse(inputs.diagnostic),
    manifest = JSON.parse(inputs.manifest),
    plan = JSON.parse(inputs.plan);
  assert.equal(diagnostic.sourceSha256, pinned.source);
  assert.equal(diagnostic.status, 'rejected'); // Historical byte proof stays failed.
  assert.equal(sha(inputs.plan), manifest.sources.plan, 'Plan binding changed');
  const sourceBindings = {};
  for (const path of [
    'pipeline/character/motion_band.py',
    'pipeline/character-v2/build_exercise_pilot.py',
  ]) {
    const hash = sha(await readFile(path));
    assert.equal(
      hash,
      plan.sources[path],
      'Frozen geometry/helper source changed',
    );
    sourceBindings[path] = hash;
  }
  const action = 'pipeline/character-v2/band_action.py';
  sourceBindings[action] = sha(await readFile(action));
  assert.equal(
    sourceBindings[action],
    manifest.sources.action,
    'Frozen action changed',
  );
  // Pin the manifest independently of caller inputs, not merely its internal declarations.
  assert.equal(
    sha(inputs.manifest),
    sha(await readFile(valuePaths.manifest)),
    'Manifest binding changed',
  );
  const records = diagnostic.sourceRecords;
  assert.equal(records.length, 72);
  const lookup = new Map();
  for (const [index, r] of records.entries()) {
    assert(/^[0-9a-f]{24}$/.test(r.positionFloat32Hex));
    assertNormalValueHex(r.normalFloat32Hex, r.normalFloat32Hex);
    const n = Buffer.from(r.normalFloat32Hex, 'hex'),
      angle = (2 * Math.PI * (index % 8)) / 8;
    const dot =
      n.readFloatLE(4) * Math.cos(angle) + n.readFloatLE(8) * Math.sin(angle);
    assert(dot > 0 && r.sourceOutwardDot > 0, 'Source normal not outward');
    assert(!lookup.has(r.positionFloat32Hex), 'Duplicate source position');
    lookup.set(r.positionFloat32Hex, r);
  }
  assert.equal(manifest.selection.length, 6);
  assert.equal(new Set(manifest.selection.map((r) => r.id)).size, 6);
  return {
    diagnostic,
    manifest,
    records,
    lookup,
    bindings: {
      ...pinned,
      manifest: sha(inputs.manifest),
      plan: sha(inputs.plan),
      sourceBindings,
    },
  };
}
export function auditActualNormalValues(id, bytes, compiled) {
  assert.equal(
    sha(bytes),
    compiled.manifest.exercises[id]?.sha256,
    'Actual normal-value asset changed',
  );
  const { band, layout } = bandRaw(bytes),
    p = layout(band, 'POSITION'),
    n = layout(band, 'NORMAL');
  for (const a of [p, n])
    assert(a.count === 72 && a.type === 'VEC3' && a.componentType === 5126);
  const seen = new Set();
  let zero = 0;
  for (let i = 0; i < 72; i++) {
    const key = bytes
        .subarray(p.offset + i * p.stride, p.offset + i * p.stride + 12)
        .toString('hex'),
      r = compiled.lookup.get(key);
    assert(r && !seen.has(key), 'Actual exact POSITION mapping changed');
    seen.add(key);
    zero += assertNormalValueHex(
      r.normalFloat32Hex,
      bytes
        .subarray(n.offset + i * n.stride, n.offset + i * n.stride + 12)
        .toString('hex'),
    );
  }
  return {
    sha256: sha(bytes),
    exactPositionVertices: 72,
    exactNumericNormalVertices: 72,
    signedZeroEquivalences: zero,
    nonzeroValueDifferences: 0,
  };
}
export async function makeNormalValueCertificate() {
  const compiled = await compileNormalValues(); // Expected records fixed BEFORE actual NORMAL reads.
  const assets = {};
  for (const { id } of compiled.manifest.selection)
    assets[id] = auditActualNormalValues(
      id,
      await readFile('pipeline/character-v2/catalog-v2-bands-2/' + id + '.glb'),
      compiled,
    );
  return {
    schema: 'kimorel.band-normal-values/v1',
    status: 'exact-finite-float32-values-pass-not-byte-identity',
    zeroPolicy:
      'Identical finite words OR both magnitude bits zero; no other equivalence',
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
    exporterSources: {
      'blender/exp/nodes.py':
        '4ee23688b86f3250057b305fe9397755e6be1dcb4dd99c7ecc39e879a3f9cbcb',
      'blender/exp/primitive_extract.py':
        'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
      'io/com/constants.py':
        '199e6ef99c863b8bc0027c71a85a0e114cb798b2b006a8e1f0ade3edb24e7e13',
    },
    bindings: compiled.bindings,
    records: compiled.records,
    assets,
    normalVertices: 432,
    signedZeroEquivalences: Object.values(assets).reduce(
      (sum, a) => sum + a.signedZeroEquivalences,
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
export async function assertNumericBandNormals(id, bytes) {
  const certificate = JSON.parse(await readFile(valueCertificatePath, 'utf8'));
  assert.deepEqual(
    certificate,
    await makeNormalValueCertificate(),
    'Numeric certificate binding changed',
  );
  return auditActualNormalValues(id, bytes, await compileNormalValues());
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const certificate = await makeNormalValueCertificate();
  await writeFile(
    valueCertificatePath,
    JSON.stringify(certificate, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log(
    'EXACT_NUMERIC_NORMAL_VALUES',
    certificate.normalVertices,
    'zero-sign equivalences',
    certificate.signedZeroEquivalences,
    'NOT byte identity',
  );
}
