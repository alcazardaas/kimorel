/** Read-only Float32 word classification. No rounding, epsilon, or zero-sign bypass. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
export function auditNormalReplay(diagnostic) {
  const result = {
    vertices: 0,
    words: 0,
    mismatchingVertices: 0,
    differingWords: 0,
    zeroSignOnlyWords: 0,
    nonzeroWords: 0,
    nonFiniteWords: 0,
    byAsset: {},
    nonzeroDifferences: [],
  };
  for (const [id, rows] of Object.entries(diagnostic.assets)) {
    const count = {
      vertices: rows.length,
      mismatchingVertices: 0,
      differingWords: 0,
      zeroSignOnlyWords: 0,
      nonzeroWords: 0,
    };
    for (const row of rows) {
      assert(
        /^[0-9a-f]{24}$/.test(row.expectedHex) &&
          /^[0-9a-f]{24}$/.test(row.actualHex),
        'Invalid diagnostic Float32 words',
      );
      const expected = Buffer.from(row.expectedHex, 'hex'),
        actual = Buffer.from(row.actualHex, 'hex');
      let mismatch = false;
      result.vertices++;
      result.words += 3;
      for (let component = 0; component < 3; component++) {
        const a = expected.readUInt32LE(component * 4),
          b = actual.readUInt32LE(component * 4);
        if (
          !Number.isFinite(expected.readFloatLE(component * 4)) ||
          !Number.isFinite(actual.readFloatLE(component * 4))
        )
          result.nonFiniteWords++;
        if (a === b) continue;
        mismatch = true;
        result.differingWords++;
        count.differingWords++;
        if (
          (a & 0x7fffffff) === 0 &&
          (b & 0x7fffffff) === 0 &&
          (a ^ b) >>> 0 === 0x80000000
        ) {
          result.zeroSignOnlyWords++;
          count.zeroSignOnlyWords++;
        } else {
          result.nonzeroWords++;
          count.nonzeroWords++;
          result.nonzeroDifferences.push({
            id,
            vertex: row.vertex,
            sourceVertex: row.sourceVertex,
            component,
            expectedWord: '0x' + a.toString(16).padStart(8, '0'),
            actualWord: '0x' + b.toString(16).padStart(8, '0'),
            expectedValue: expected.readFloatLE(component * 4),
            actualValue: actual.readFloatLE(component * 4),
          });
        }
      }
      if (mismatch) {
        result.mismatchingVertices++;
        count.mismatchingVertices++;
      }
    }
    result.byAsset[id] = count;
  }
  return result;
}
export function assertExactNormalReplay(diagnostic) {
  const audit = auditNormalReplay(diagnostic);
  assert.equal(audit.nonFiniteWords, 0, 'Non-finite Float32 normal proof');
  assert.equal(
    audit.nonzeroWords,
    0,
    `Normal proof rejected: ${audit.nonzeroWords} nonzero Float32 word mismatches`,
  );
  assert.equal(
    audit.differingWords,
    0,
    'Exact normal proof also rejects signed-zero byte differences',
  );
  assert.equal(
    diagnostic.status,
    'exact-pass',
    'Native normal diagnostic is not exact-pass',
  );
  return audit;
}
