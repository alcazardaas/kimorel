import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import {
  auditNormalReplay,
  assertExactNormalReplay,
} from './character-v2-band-normal-audit.mjs';
const diagnostic = JSON.parse(
  await readFile(
    'pipeline/character-v2/band-normal-codec-replay-2-diagnostic.json',
    'utf8',
  ),
);
test('complete retained diagnostic rejects24 nonzero words, not only96 signed zeros', () => {
  const audit = auditNormalReplay(diagnostic);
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
  assert.equal(Object.keys(audit.byAsset).length, 6);
  for (const x of Object.values(audit.byAsset))
    assert.deepEqual(x, {
      vertices: 72,
      mismatchingVertices: 18,
      differingWords: 20,
      zeroSignOnlyWords: 16,
      nonzeroWords: 4,
    });
  assert.throws(
    () => assertExactNormalReplay(diagnostic),
    /24 nonzero Float32/,
  );
});
test('canonicalizing only zero sign CANNOT admit the current nonzero mismatches', () => {
  const copy = globalThis.structuredClone(diagnostic);
  for (const rows of Object.values(copy.assets))
    for (const row of rows) {
      const a = Buffer.from(row.expectedHex, 'hex'),
        b = Buffer.from(row.actualHex, 'hex');
      for (let k = 0; k < 3; k++) {
        if ((a.readUInt32LE(k * 4) & 0x7fffffff) === 0)
          a.writeUInt32LE(0, k * 4);
        if ((b.readUInt32LE(k * 4) & 0x7fffffff) === 0)
          b.writeUInt32LE(0, k * 4);
      }
      row.expectedHex = a.toString('hex');
      row.actualHex = b.toString('hex');
    }
  const audit = auditNormalReplay(copy);
  assert.equal(audit.zeroSignOnlyWords, 0);
  assert.equal(audit.nonzeroWords, 24);
  assert.throws(() => assertExactNormalReplay(copy), /24 nonzero Float32/);
});
test('one magnitude bit, signed-zero bit, and nonfinite fixtures all fail strict exact proof', () => {
  const fixture = {
    status: 'exact-pass',
    assets: {
      fixture: [
        {
          vertex: 0,
          sourceVertex: 0,
          expectedHex: '0000803f0000000000000000',
          actualHex: '0000803f0000000000000000',
        },
      ],
    },
  };
  assert.equal(assertExactNormalReplay(fixture).differingWords, 0);
  fixture.assets.fixture[0].actualHex = '0100803f0000000000000000';
  assert.throws(() => assertExactNormalReplay(fixture), /nonzero Float32/);
  fixture.assets.fixture[0].actualHex = '0000803f0000008000000000';
  assert.throws(() => assertExactNormalReplay(fixture), /signed-zero/);
  fixture.assets.fixture[0].actualHex = '0000807f0000000000000000';
  assert.throws(() => assertExactNormalReplay(fixture), /Non-finite/);
});
