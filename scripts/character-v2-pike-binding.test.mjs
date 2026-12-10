import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validatePikeBinding as originalBinding } from './character-v2-pike-qa.mjs';
import { validatePikeBinding, pikeFolder } from './character-v2-pike-qa-v2.mjs';
test('native-bound copied selection failure preserved; successor changes exactly one ID literal', async () => {
  const old = await readFile('scripts/character-v2-pike-qa.mjs', 'utf8');
  const current = await readFile('scripts/character-v2-pike-qa-v2.mjs', 'utf8');
  assert.equal(current, old.replace("['childs-pose']", "['pike-push-up']"));
  assert.equal(
    await readFile('scripts/character-v2-pike-report-v2.mjs', 'utf8'),
    (await readFile('scripts/character-v2-pike-report.mjs', 'utf8'))
      .replaceAll('character-v2-pike-qa.mjs', 'character-v2-pike-qa-v2.mjs')
      .replaceAll(
        'character-v2-pike-report.mjs',
        'character-v2-pike-report-v2.mjs',
      ),
  );
  await assert.rejects(
    originalBinding(),
    (e) =>
      e.code === 'ERR_ASSERTION' &&
      e.actual?.[0] === 'pike-push-up' &&
      e.expected?.[0] === 'childs-pose',
  );
});
test('real native binding consumer executes exact pike ID, schema, output folder and all hashes', async () => {
  assert.equal(pikeFolder, 'pipeline/character-v2/catalog-v2-pike-1/');
  const m = await validatePikeBinding();
  assert.equal(m.schema, 'kimorel.pike/v1');
  assert.deepEqual(
    m.selection.map((r) => r.id),
    ['pike-push-up'],
  );
  assert.equal(m.selection[0].clip, 'rep');
  assert.equal(m.selection[0].kind, 'repetition');
  assert.equal(Object.keys(m.sources).length, 50);
  assert.equal(Object.keys(m.files).length, 13);
  for (const p of [
    'scripts/character-v2-pike.test.mjs',
    'scripts/character-v2-pike-actual.test.mjs',
  ])
    assert(!(p in m.sources), 'Active test was frozen-bound');
});
