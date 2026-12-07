/** Exact export-time source snapshots and separately checked active checker identity. */
import assert from 'node:assert/strict';
import { readFile, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export const frozenManifestFile =
  'pipeline/character-v2/catalog-v2-shoulder-loads-1/manifest.json';
export const frozenManifestSha =
  '3e812c70041abbd2868c4baab09fa107e3461497c68b3135237564dddc795832';
export const checkerProofFile =
  'pipeline/character-v2/shoulder-load-checker-fix-1/active-source-proof.json';
export const historicalSources = Object.freeze({
  'scripts/character-v2-shoulder-loads-reference.mjs': {
    sha256: '1352280650695c8a02a44dc33d50673f360875a38337079d920509be1c8c73f4',
    snapshot:
      'pipeline/character-v2/shoulder-load-checker-fix-1/sources/1-character-v2-shoulder-loads-reference.mjs.txt',
  },
  'scripts/character-v2-shoulder-loads-actual.test.mjs': {
    sha256: '3d1601cc4b22e0bf0197c08c9ba8ecf075781eb90abd454334dc104b2c85495b',
    snapshot:
      'pipeline/character-v2/shoulder-load-checker-fix-1/sources/2-character-v2-shoulder-loads-actual.test.mjs.txt',
  },
  'pipeline/character-v2/shoulder_loads.py': {
    sha256: 'ea6d7459a7d961b1d2a2babbc0e9f55f9f81f2b15cbce3aff0f798f7b3ff1e23',
    snapshot:
      'pipeline/character-v2/shoulder-load-checker-fix-1/sources/3-shoulder_loads.py.txt',
  },
  'pipeline/tests/test_shoulder_loads.py': {
    sha256: '58d6b29917ce770186fdcc5a175fdb0e40805cb2d242ced0321ae497f5b1c530',
    snapshot:
      'pipeline/character-v2/shoulder-load-checker-fix-1/sources/4-test_shoulder_loads.py.txt',
  },
});
for (const info of Object.values(historicalSources)) Object.freeze(info);
export const currentSourceFiles = Object.freeze([
  'scripts/character-v2-shoulder-loads-reference.mjs',
  'scripts/character-v2-shoulder-loads-actual.test.mjs',
  'pipeline/character-v2/shoulder_loads.py',
  'pipeline/tests/test_shoulder_loads.py',
  'scripts/character-v2-shoulder-loads-source-history.mjs',
  'scripts/character-v2-shoulder-loads-source-history.test.mjs',
  'pipeline/character-v2/shoulder_load_source_history.py',
  'pipeline/tests/test_shoulder_load_source_history.py',
  'scripts/character-v2-shoulder-loads-report-v2.mjs',
  'scripts/character-v2-shoulder-loads-rigid-v2.mjs',
  'scripts/character-v2-shoulder-loads-supported-v2.mjs',
  'scripts/character-v2-shoulder-loads-successor.test.mjs',
]);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function readChecked(file) {
  assert(
    typeof file === 'string' &&
      !file.startsWith('/') &&
      file.split('/').every((p) => p && p !== '.' && p !== '..'),
    'Unsafe checker source path',
  );
  const parts = file.split('/');
  for (let i = 1; i <= parts.length; i++)
    assert(
      !(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink(),
      'Symlink checker source',
    );
  return readFile(file);
}
export async function verifyActiveCheckerSources(read = readChecked) {
  const manifestBytes = await read(frozenManifestFile);
  assert.equal(
    sha(manifestBytes),
    frozenManifestSha,
    'Frozen native manifest changed',
  );
  const manifest = JSON.parse(manifestBytes);
  const proof = JSON.parse(await read(checkerProofFile));
  assert.equal(proof.schema, 'kimorel.shoulder-load-checker-sources/v1');
  assert.equal(proof.manifestSha256, frozenManifestSha);
  assert.deepEqual(
    proof.historicalSources,
    historicalSources,
    'Unapproved historical source map',
  );
  assert.deepEqual(
    Object.keys(proof.activeSources).sort(),
    [...currentSourceFiles].sort(),
    'Unapproved active checker source scope',
  );
  for (const [file, info] of Object.entries(historicalSources)) {
    assert.equal(
      manifest.sources[file],
      info.sha256,
      'Snapshot not bound to native export',
    );
    assert.equal(
      sha(await read(info.snapshot)),
      info.sha256,
      'Historical source snapshot changed',
    );
  }
  for (const [file, hash] of Object.entries(proof.activeSources))
    assert.equal(
      sha(await read(file)),
      hash,
      'Active checker source changed: ' + file,
    );
  return { manifest, proof };
}
export async function verifyHistoricalShoulderSources(
  sources,
  read = readChecked,
) {
  const { manifest } = await verifyActiveCheckerSources(read);
  assert.deepEqual(
    sources,
    manifest.sources,
    'Original source inventory changed',
  );
  for (const [file, expected] of Object.entries(sources)) {
    const historical = historicalSources[file];
    if (historical)
      assert.equal(
        expected,
        historical.sha256,
        'Unapproved historical source hash',
      );
    const bytes = await read(historical ? historical.snapshot : file);
    assert.equal(sha(bytes), expected, 'Source binding ' + file);
  }
  return {
    originalSourceBindings: Object.keys(sources).length,
    historicalSnapshots: Object.keys(historicalSources).length,
  };
}
