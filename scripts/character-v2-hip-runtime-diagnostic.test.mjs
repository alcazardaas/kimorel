import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  buildReport,
  reportFile,
  validateReport,
  safeRelative,
  evaluateFormula,
  formulaCover,
} from './character-v2-hip-runtime-diagnostic.mjs';
import { C, sqrtBracket, sqrt, div, align } from './hip-runtime-intervals.mjs';

const saved = JSON.parse(await readFile(reportFile));
const expected = {
  inputs: saved.inputs,
  bindings: saved.bindings,
  actualPoints: saved.actualPoints,
};

test('fresh byte-bound formula and genuine Three inverse/decompose/recompose replay remain PARTIAL', async () => {
  const actual = await buildReport();
  assert.deepEqual(actual, saved);
  assert.equal(actual.formula.rows.length, 263);
  assert.equal(actual.formula.calls, 525);
  assert(actual.formula.rejectedFormulaOnly);
  assert.equal(actual.bridge.uniformRuntimeRejectionProven, false);
  assert(actual.actualPoints.every((p) => !p.actualInsideFormulaPointInterval));
  assert(actual.actualPoints.every((p) => p.branches.length === 5));
  assert(actual.actualPoints.every((p) => p.actualY < -0.008));
});

test('exact dyadic sqrt bracket survives a deliberately wrong or non-finite Math.sqrt guess', () => {
  for (const x of [0, Number.MIN_VALUE, 1, 2, 4, 0.0001, Number.MAX_VALUE]) {
    const expected = sqrtBracket(x);
    for (const guess of [() => 0, () => NaN, () => 123])
      assert.deepEqual(sqrtBracket(x, guess), expected);
  }
  assert.deepEqual(sqrtBracket(4), [2, 2]);
  assert.throws(() => sqrtBracket(-1));
  assert.throws(() => sqrt([-1, 2]));
  assert.throws(() => div(C(1), [-1, 1]));
  assert.throws(() => C(NaN));
});

test('closed coverage cannot contain a gap, overlap, duplicate or wrong domain', () => {
  for (const change of [
    (r) => {
      r.formula.rows[1].x[0] += 0.00001;
    },
    (r) => {
      r.formula.rows[1].x[0] -= 0.00001;
    },
    (r) => {
      r.formula.rows.splice(1, 0, r.formula.rows[0]);
    },
    (r) => {
      r.formula.rows.pop();
    },
    (r) => {
      r.formula.domain[1] += 0.001;
    },
    (r) => {
      r.formula.rows[0].x[0] = NaN;
    },
  ]) {
    const bad = globalThis.structuredClone(saved);
    change(bad);
    assert.throws(() => validateReport(bad, expected));
  }
});

test('identity, path, source and imported runtime method mismatches reject without changing installed files', () => {
  for (const path of [
    '../report.json',
    '/tmp/report.json',
    'a/../report.json',
    'a//b',
    'a\\b',
  ])
    assert.throws(() => safeRelative(path));
  for (const change of [
    (r) => {
      r.schema = 'other';
    },
    (r) => {
      r.id = 'side-lying-clamshell';
    },
    (r) => {
      r.bindings.runtime.methods['Matrix4.decompose'] = '0'.repeat(64);
    },
    (r) => {
      r.bindings.runtime.files['../private'] = '0'.repeat(64);
    },
    (r) => {
      r.bindings.sources['assets/exercises/side-lying-hip-abduction.glb'] =
        '0'.repeat(64);
    },
    (r) => {
      r.inputs.hierarchy[0].restWorld[0] += 0.01;
    },
    (r) => {
      r.inputs.geometry.amounts[0] = 0;
    },
  ]) {
    const bad = globalThis.structuredClone(saved);
    change(bad);
    assert.throws(() => validateReport(bad, expected));
  }
});

test('bounds and branch singularities cannot be hidden behind a rejection flag', () => {
  const forged = globalThis.structuredClone(saved);
  forged.formula.rows[0].formulaY[1] -= 0.001;
  assert.throws(() => validateReport(forged, expected), /Forged interval/);
  const singular = globalThis.structuredClone(saved.inputs);
  singular.source0.left_shin.position = [
    ...singular.source0.left_thigh.position,
  ];
  assert.throws(() => evaluateFormula(singular, C(-0.2)));
  assert.throws(
    () => align([C(1), C(0), C(0)], [C(-1), C(0), C(0)]),
    /Near-opposite/,
  );
  const exhausted = formulaCover(saved.inputs, { maximumCalls: 1 });
  assert.equal(exhausted.rejectedFormulaOnly, false);
  assert(exhausted.rows.some((r) => r.status === 'unresolved'));
});

test('sampled actual path, native or GPU proof cannot be promoted to uniform success', () => {
  for (const change of [
    (r) => {
      r.bridge.uniformRuntimeRejectionProven = true;
    },
    (r) => {
      r.bridge.status = 'proved';
    },
    (r) => {
      r.status = 'runtime-family-rejected';
    },
    (r) => {
      r.actualPoints[0].actualY = r.actualPoints[0].formulaPointY[0];
    },
    (r) => {
      r.nativeExecuted = true;
    },
    (r) => {
      r.floorMinimum = -0.01;
    },
  ]) {
    const bad = globalThis.structuredClone(saved);
    change(bad);
    assert.throws(() => validateReport(bad, expected));
  }
});
