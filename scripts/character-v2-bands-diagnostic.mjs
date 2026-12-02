/** Reproducible rejected-band closeout. Passing diagnostics never promotes assets. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import {
  bandRaw,
  bodyProjection,
  assertBodyOnlyBytePatch,
} from './character-v2-band-raw-qa.mjs';
import { validateBand, bandsFolder } from './character-v2-bands-actual-qa.mjs';
import { auditNormalReplay } from './character-v2-band-normal-audit.mjs';
import { normalCodecEvidence } from './character-v2-band-normal-codec.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function diagnoseBands() {
  const manifestBytes = await readFile(bandsFolder + 'manifest.json'),
    manifest = JSON.parse(manifestBytes);
  const frozenSources = {
    source: 'pipeline/character-v2/build_bands.py',
    helper: 'pipeline/character-v2/band_migration.py',
    action: 'pipeline/character-v2/band_action.py',
    plan: 'pipeline/character-v2/band-plan.json',
    weights: 'pipeline/character-v2/band_body_weights.py',
    qa: 'scripts/character-v2-bands-qa.mjs',
  };
  for (const [key, path] of Object.entries(frozenSources))
    assert.equal(
      sha(await readFile(path)),
      manifest.sources[key],
      'Frozen native source changed: ' + path,
    );
  for (const [name, value] of Object.entries(manifest.files)) {
    const bytes = await readFile(bandsFolder + name);
    assert.equal(sha(bytes), value.sha256, 'Native output changed: ' + name);
    assert.equal(bytes.length, value.bytes);
  }
  const firstPath = 'pipeline/character-v2/band-attempt-1-sources.json',
    firstBytes = await readFile(firstPath),
    first = JSON.parse(firstBytes);
  for (const row of Object.values(first.sources))
    assert.equal(
      sha(row.content),
      row.sha256,
      'First-attempt source snapshot changed',
    );
  for (const [path, value] of Object.entries(first.outputs)) {
    const bytes = await readFile(path);
    assert.equal(sha(bytes), value.sha256, 'First-attempt output changed');
    assert.equal(bytes.length, value.bytes);
  }
  const replayFailures = [];
  for (const [number, script] of [
    [1, 'certify_band_normal_encoding.py'],
    [2, 'certify_band_normal_encoding_v2.py'],
    [3, 'certify_band_normal_encoding_v3.py'],
  ]) {
    const path = `pipeline/character-v2/band-normal-codec-replay-${number}-failure.json`,
      bytes = await readFile(path),
      failure = JSON.parse(bytes);
    assert.equal(sha(failure.scriptContent), failure.scriptSha256);
    assert.equal(
      sha(await readFile('pipeline/character-v2/' + script)),
      failure.scriptSha256,
    );
    replayFailures.push({
      number,
      path,
      sha256: sha(bytes),
      scriptSha256: failure.scriptSha256,
      status: failure.status,
      error: failure.error,
    });
  }
  const diagnosticPath =
      'pipeline/character-v2/band-normal-codec-replay-2-diagnostic.json',
    diagnosticBytes = await readFile(diagnosticPath),
    diagnostic = JSON.parse(diagnosticBytes),
    audit = auditNormalReplay(diagnostic);
  assert.equal(
    sha(diagnosticBytes),
    '6c2351336c39903db72974d955a9b29c689e653e4a0bad4783a3484123dcb822',
  );
  assert.deepEqual(
    [
      audit.vertices,
      audit.words,
      audit.mismatchingVertices,
      audit.differingWords,
      audit.zeroSignOnlyWords,
      audit.nonzeroWords,
      audit.nonFiniteWords,
    ],
    [432, 1296, 108, 120, 96, 24, 0],
  );
  assert.equal(diagnostic.status, 'rejected');
  assert.equal(normalCodecEvidence.certificatePresent, false);
  const reference = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    results = [];
  for (const row of manifest.selection) {
    const id = row.id,
      bytes = await readFile(bandsFolder + id + '.glb'),
      before = await readFile(bandsFolder + id + '-native-before-patch.glb'),
      patchReport = manifest.bodyBytePatches[id];
    const raw = bandRaw(bytes),
      byteProof = assertBodyOnlyBytePatch(before, bytes, patchReport);
    assertRawNamedSkin(bodyProjection(bytes), reference);
    const normal = raw.layout(raw.band, 'NORMAL');
    assert.equal(normal.count, 72);
    assert.equal(normal.componentType, 5126);
    const rows = diagnostic.assets[id];
    assert.equal(rows.length, 72);
    assert.equal(new Set(rows.map((r) => r.vertex)).size, 72);
    for (const entry of rows)
      assert.equal(
        bytes
          .subarray(
            normal.offset + entry.vertex * normal.stride,
            normal.offset + entry.vertex * normal.stride + 12,
          )
          .toString('hex'),
        entry.actualHex,
        'Diagnostic actual normals are not this immutable asset',
      );
    let rejection = null;
    try {
      await validateBand(id, bytes, {
        before,
        patchReport,
        rootY: manifest.contactCorrections[id].rootY,
      });
    } catch (error) {
      rejection = error.message;
    }
    assert.match(
      rejection ?? '',
      /Normal proof rejected: 24 nonzero Float32 word mismatches/,
      'Expected normal-proof rejection, not an alternate failure or pass',
    );
    results.push({
      id,
      status: 'rejected-normal-proof-not-promoted',
      sha256: sha(bytes),
      beforeSha256: sha(before),
      rawDualSkin: 'pass-body50-band2',
      rawNamedNativeBodyWeights: 'pass-26939',
      bodyBytePreservation: 'pass-all-inactive-and-nonbody-bytes-exact',
      bodyByteProof: byteProof,
      restoredVertices: patchReport.restoredVertices,
      tinyInfluencesPreserved: patchReport.tinyInfluencesPreserved,
      allowedByteCount: patchReport.allowedByteCount,
      beforeNormalGate:
        'raw dual skins, raw named body weights, exact neutral topology/geometry/morph targets passed',
      normalReplay: audit.byAsset[id],
      actualRejection: rejection,
      actual121FrameBodyAndContactGates: 'not-reached',
      actualEndpointAnchorAndTubePhysicalGates: 'not-reached',
      humanApproval: false,
      anatomicalValidation: false,
      physicalDeviceApproval: false,
    });
  }
  const sourcePaths = [
    'scripts/character-v2-bands-diagnostic.mjs',
    'scripts/character-v2-band-normal-audit.mjs',
    'scripts/character-v2-band-normal-codec.mjs',
    'scripts/character-v2-bands-actual-qa.mjs',
    'scripts/character-v2-band-raw-qa.mjs',
  ];
  const sources = {};
  for (const path of sourcePaths) sources[path] = sha(await readFile(path));
  return {
    schema: 'kimorel.bands-rejected-diagnostic/v1',
    status: 'rejected-normal-proof-not-engineering-validated',
    engineeringCandidateCountUnchanged: 52,
    pendingCountUnchanged: 48,
    pendingBreakdown: { basic: 14, support: 6, loaded: 14, band: 13, wheel: 1 },
    nativeManifestSha256: sha(manifestBytes),
    frozenNativeSources: manifest.sources,
    nativeFilesVerified: Object.keys(manifest.files).length,
    firstAttempt: {
      snapshotSha256: sha(firstBytes),
      sourceSnapshotsVerified: Object.keys(first.sources).length,
      outputFilesVerified: Object.keys(first.outputs).length,
    },
    replayFailures,
    normalDiagnostic: {
      path: diagnosticPath,
      sha256: sha(diagnosticBytes),
      status: diagnostic.status,
      matmulDtype: diagnostic.matmulDtype,
      disprovenEarlierClaim:
        'Earlier float64 assertion is disproven by observed float32 diagnostic dtype; nonzero terminal-ring discrepancy remains unresolved.',
      audit,
    },
    normalCodecEvidence,
    sources,
    results,
    visualEvidence: {
      sampledFrame: 61,
      views: ['front', 'side', 'quarter'],
      sheetsInspected: 6,
      scope:
        'Visible independent band/post and unilateral/paired hand poses only; no temporal/back/hand-close-up/anatomy/device acceptance',
    },
    unmeasuredActualGates: [
      '121-frame full-body source trajectory/digit matrices',
      'posed morph envelope and rep loop closure',
      'all-edge posed/rest ratios and whole-skin/contact floor bounds',
      'actual fixed endpoint/palm and anchor transforms',
      'actual full tube/body physical clearance',
    ],
    nextStep:
      'Codec investigation frozen; no further native replay, output fitting, zero-sign-only bypass, threshold changes or promotion. Resolve normal representation in a separately authorized investigation; seven additional cuff/handle/support band cases and existing basic/support/load/wheel failures remain pending.',
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const report = await diagnoseBands();
  if (process.argv.includes('--check')) {
    const recorded = JSON.parse(
      await readFile(bandsFolder + 'qa-report.json', 'utf8'),
    );
    assert.deepEqual(report, recorded, 'Recorded rejected diagnostic drifted');
    console.log(
      'REJECTED_BAND_DIAGNOSTIC_REPRODUCED',
      report.results.length,
      'not promoted',
    );
  } else {
    await writeFile(
      bandsFolder + 'qa-report.json',
      JSON.stringify(report, null, 2) + '\n',
      { flag: 'wx' },
    );
    console.log(
      'REJECTED_BAND_DIAGNOSTIC_RECORDED',
      report.results.length,
      'not promoted',
    );
  }
}
