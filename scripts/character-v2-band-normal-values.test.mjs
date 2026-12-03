import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  equalFiniteNormalWord,
  assertNormalValueHex,
  normalValueInputs,
  compileNormalValues,
  auditActualNormalValues,
  makeNormalValueCertificate,
  valueCertificatePath,
} from './character-v2-band-normal-values.mjs';
test('numeric predicate accepts opposite-sign zero only; every nonzero bit remains exact', () => {
  assert(equalFiniteNormalWord(0, 0x80000000));
  assert(equalFiniteNormalWord(0x80000000, 0));
  assert(equalFiniteNormalWord(0x3f800000, 0x3f800000));
  for (const [a, b] of [
    [0x3f800000, 0x3f800001],
    [0, 1],
    [0x80000000, 0x80000001],
    [1, 2],
    [1, 0x80000001],
  ])
    assert.equal(equalFiniteNormalWord(a, b), false);
  for (const word of [0x7f800000, 0xff800000, 0x7fc00000, 0x7f800001])
    assert.throws(() => equalFiniteNormalWord(word, word), /Non-finite/);
  assert.throws(
    () =>
      assertNormalValueHex(
        '000000000000000000000000',
        '000000000000000000000000',
      ),
    /unit/,
  );
});
test('reviewed source records produce explicitly numeric certificate and retained byte proof remains failed', async () => {
  const generated = await makeNormalValueCertificate(),
    saved = JSON.parse(await readFile(valueCertificatePath, 'utf8'));
  assert.deepEqual(generated, saved);
  assert.equal(saved.normalVertices, 432);
  assert.equal(saved.signedZeroEquivalences, 96);
  assert.equal(saved.nonzeroValueDifferences, 0);
  assert.equal(saved.byteIdentityClaim, false);
});
test('misbound source diagnostic manifest and actual normal asset fail closed', async () => {
  const inputs = await normalValueInputs();
  for (const name of ['source', 'diagnostic', 'manifest'])
    await assert.rejects(
      compileNormalValues({
        ...inputs,
        [name]: Buffer.concat([inputs[name], Buffer.from(' ')]),
      }),
      /Pinned/,
    );
  const compiled = await compileNormalValues(),
    id = compiled.manifest.selection[0].id,
    bytes = await readFile(
      'pipeline/character-v2/catalog-v2-bands-2/' + id + '.glb',
    );
  bytes[bytes.length - 1] ^= 1;
  assert.throws(
    () => auditActualNormalValues(id, bytes, compiled),
    /asset changed/,
  );
});

test('all retained v3 nonzero Float32 failures stay rejected by exact numeric contract', async () => {
  const diagnostic = JSON.parse(
    await readFile(
      'pipeline/character-v2/band-normal-codec-replay-2-diagnostic.json',
      'utf8',
    ),
  );
  let rejected = 0,
    nonzeroWords = 0;
  for (const rows of Object.values(diagnostic.assets))
    for (const row of rows) {
      const a = Buffer.from(row.expectedHex, 'hex'),
        b = Buffer.from(row.actualHex, 'hex');
      if (
        [0, 4, 8].some(
          (i) =>
            a.readUInt32LE(i) !== b.readUInt32LE(i) &&
            ((a.readUInt32LE(i) & 0x7fffffff) !== 0 ||
              (b.readUInt32LE(i) & 0x7fffffff) !== 0),
        )
      ) {
        assert.throws(
          () => assertNormalValueHex(row.expectedHex, row.actualHex),
          /Nonzero/,
        );
        rejected++;
        nonzeroWords += [0, 4, 8].filter(
          (i) =>
            a.readUInt32LE(i) !== b.readUInt32LE(i) &&
            ((a.readUInt32LE(i) & 0x7fffffff) !== 0 ||
              (b.readUInt32LE(i) & 0x7fffffff) !== 0),
        ).length;
      }
    }
  assert.equal(rejected, 12);
  assert.equal(nonzeroWords, 24);
});
