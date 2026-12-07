import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, symlink, unlink, rmdir, readFile } from 'node:fs/promises';
import {
  verifyHistoricalShoulderSources,
  verifyActiveCheckerSources,
  readChecked,
  checkerProofFile,
  frozenManifestFile,
  historicalSources,
} from './character-v2-shoulder-loads-source-history.mjs';
const manifest = () => readFile(frozenManifestFile).then(JSON.parse);
const override = (file, change) => async (path) => {
  const bytes = await readChecked(path);
  return path === file ? change(bytes) : bytes;
};
const jsonChange = (change) => (bytes) => {
  const data = JSON.parse(bytes);
  change(data);
  return JSON.stringify(data);
};
test('export-time source history is exact and the active checker has its own identity without skips', async () => {
  const m = await manifest();
  assert.deepEqual(await verifyHistoricalShoulderSources(m.sources), {
    originalSourceBindings: 382,
    historicalSnapshots: 4,
  });
  const original = await readChecked(
    historicalSources['scripts/character-v2-shoulder-loads-actual.test.mjs']
      .snapshot,
  );
  const current = await readChecked(
    'scripts/character-v2-shoulder-loads-actual.test.mjs',
  );
  assert.equal(
    current.toString(),
    original
      .toString()
      .replace(
        "'./character-v2-shoulder-loads-report.mjs'",
        "'./character-v2-shoulder-loads-report-v2.mjs'",
      )
      .replace('x.core.edges, 78222', 'x.core.testedEdges, 78222'),
  );
  assert.match(current.toString(), /skip: !exists/);
});
test('source history rejects forged manifests, maps, snapshots and active checker drift', async () => {
  const first = Object.values(historicalSources)[0];
  for (const [file, change] of [
    [frozenManifestFile, (b) => Buffer.concat([b, Buffer.from(' ')])],
    [first.snapshot, (b) => Buffer.concat([b, Buffer.from(' ')])],
    [
      'scripts/character-v2-shoulder-loads-supported-v2.mjs',
      (b) => Buffer.concat([b, Buffer.from(' ')]),
    ],
    [
      checkerProofFile,
      jsonChange((p) => {
        p.historicalSources[
          'scripts/character-v2-shoulder-loads-reference.mjs'
        ].snapshot = '../outside';
      }),
    ],
    [
      checkerProofFile,
      jsonChange((p) => {
        p.historicalSources[
          'scripts/character-v2-shoulder-loads-reference.mjs'
        ].sha256 = '0'.repeat(64);
      }),
    ],
    [
      checkerProofFile,
      jsonChange((p) => {
        p.activeSources['package.json'] = '0'.repeat(64);
      }),
    ],
    [
      checkerProofFile,
      jsonChange((p) => {
        delete p.activeSources[
          'scripts/character-v2-shoulder-loads-actual.test.mjs'
        ];
      }),
    ],
  ])
    await assert.rejects(verifyActiveCheckerSources(override(file, change)));
  const m = await manifest();
  await assert.rejects(
    verifyHistoricalShoulderSources({
      ...m.sources,
      'unapproved/path': '0'.repeat(64),
    }),
  );
  const wrong = {
    ...m.sources,
    'scripts/character-v2-shoulder-loads-actual.test.mjs': '0'.repeat(64),
  };
  await assert.rejects(verifyHistoricalShoulderSources(wrong));
});
test('source snapshot reader rejects traversal, absolute paths and symlink components', async () => {
  await assert.rejects(readChecked('../package.json'));
  await assert.rejects(readChecked('/etc/passwd'));
  const dir = await mkdtemp('.shoulder-source-history-test-');
  const link = dir + '/source';
  try {
    await symlink('../package.json', link);
    await assert.rejects(readChecked(link), /Symlink/);
  } finally {
    await unlink(link);
    await rmdir(dir);
  }
});
