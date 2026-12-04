/** Mechanical successor proof; old physical body remains immutable and unchanged. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { format, resolveConfig } from 'prettier';
const sha = (b) => createHash('sha256').update(b).digest('hex');
for (const [oldName, newName] of [
  [
    'character-v2-band-attachment-normals.mjs',
    'character-v2-band-attachment-normals-v2.mjs',
  ],
  [
    'character-v2-band-attachments-qa.mjs',
    'character-v2-band-attachments-qa-v2.mjs',
  ],
  [
    'character-v2-band-attachments-report.mjs',
    'character-v2-band-attachments-report-v2.mjs',
  ],
  [
    'character-v2-band-attachments-actual.test.mjs',
    'character-v2-band-attachments-actual-v2.test.mjs',
  ],
])
  test(
    'successor preserves entire frozen source except target bindings: ' +
      oldName,
    async () => {
      const old = await readFile('scripts/' + oldName, 'utf8'),
        actual = await readFile('scripts/' + newName, 'utf8');
      const expected = old
        .replaceAll(
          'catalog-v2-band-attachments-1/',
          'catalog-v2-band-attachments-2/',
        )
        .replaceAll(
          'band-attachments-plan.json',
          'band-attachments-plan-2.json',
        )
        .replaceAll(
          "'./character-v2-band-attachment-normals.mjs'",
          "'./character-v2-band-attachment-normals-v2.mjs'",
        )
        .replaceAll(
          "'./character-v2-band-attachments-qa.mjs'",
          "'./character-v2-band-attachments-qa-v2.mjs'",
        )
        .replaceAll(
          newName === 'character-v2-band-attachments-actual-v2.test.mjs'
            ? "'./character-v2-band-attachments-qa-v2.mjs'"
            : '__NOT_AN_IMPORT__',
          "'./character-v2-band-attachments-qa-v3.mjs'",
        );
      assert.equal(
        actual,
        await format(expected, {
          ...(await resolveConfig('scripts/' + newName)),
          filepath: 'scripts/' + newName,
        }),
        'Physical/numeric predicate drift',
      );
    },
  );
test('seven unchanged diagnostics and all57 incomplete native artifacts hash-bound without acceptance', async () => {
  const original = JSON.parse(
      await readFile(
        'pipeline/character-v2/band-attachments-plan.json',
        'utf8',
      ),
    ),
    successor = JSON.parse(
      await readFile(
        'pipeline/character-v2/band-attachments-plan-2.json',
        'utf8',
      ),
    );
  assert.deepEqual(successor.results, original.results);
  assert.deepEqual(successor.selection, original.selection);
  assert.equal(successor.selection.length, 6);
  assert.equal(successor.results.length, 7);
  for (const [path, hash] of Object.entries(successor.sources))
    assert.equal(sha(await readFile(path)), hash, 'Source changed ' + path);
  const failure = JSON.parse(await readFile(successor.retainedFailure, 'utf8'));
  assert.equal(failure.exitCode, 1);
  assert.equal(failure.manifestPresent, false);
  assert.equal(Object.keys(failure.files).length, 57);
  assert.equal(failure.engineeringCountUnchanged, 65);
});
