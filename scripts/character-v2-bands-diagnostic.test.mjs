import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { diagnoseBands } from './character-v2-bands-diagnostic.mjs';
test('six retained native bands reproduce a rejected diagnostic, never candidate promotion', async () => {
  const observed = await diagnoseBands(),
    recorded = JSON.parse(
      await readFile(
        'pipeline/character-v2/catalog-v2-bands-2/qa-report.json',
        'utf8',
      ),
    );
  assert.deepEqual(observed, recorded);
  assert.equal(
    observed.status,
    'rejected-normal-proof-not-engineering-validated',
  );
  assert.equal(observed.engineeringCandidateCountUnchanged, 52);
  assert.equal(observed.pendingCountUnchanged, 48);
  assert.equal(observed.results.length, 6);
  for (const row of observed.results) {
    assert.equal(
      row.bodyBytePreservation,
      'pass-all-inactive-and-nonbody-bytes-exact',
    );
    assert.equal(row.actual121FrameBodyAndContactGates, 'not-reached');
    assert.match(row.actualRejection, /24 nonzero/);
  }
});
