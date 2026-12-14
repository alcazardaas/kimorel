import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  validateReport,
  reportFile,
  cover,
} from './character-v2-hip-uniform-diagnostic.mjs';
import {
  validateContext,
  parseBuiltin,
  directory,
} from './hip-uniform-context.mjs';
import {
  inverse,
  rotation,
  identity,
  sqrtNormal,
  evaluateActualAlgorithm,
  expression,
} from './hip-uniform-three-intervals.mjs';
import * as A from './hip-uniform-affine.mjs';
const report = JSON.parse(await readFile(reportFile, 'utf8'));
const clone = () => globalThis.structuredClone(report);
test('partial report cannot be promoted to either runtime certificate', () => {
  validateReport(report);
  for (const key of [
    'requestedRuntimeProofCompleted',
    'restrictedContextCertified',
  ]) {
    const value = clone();
    value[key] = true;
    assert.throws(() => validateReport(value));
  }
  assert(report.points.every((p) => p.actualInside));
});
test('exact diagnostic flags and context identities fail closed', () => {
  const { pins, current } = report.runtime;
  validateContext(pins, current);
  for (const flags of [
    [],
    ['--no-opt', '--no-maglev'],
    [...current.flags, '--opt'],
    [...current.flags, '--require=hook'],
  ])
    assert.throws(() => validateContext(pins, { ...current, flags }));
  for (const key of [
    'node',
    'v8',
    'platform',
    'arch',
    'nodeBinarySha256',
    'nodeOptions',
  ])
    assert.throws(() => validateContext(pins, { ...current, [key]: 'forged' }));
});
test('raw opcode transcript binds FSQRT and allocation preservation', async () => {
  const text = await readFile(
    directory + 'math-sqrt-builtin-ignition.txt',
    'utf8',
  );
  assert.deepEqual(parseBuiltin(text), report.runtime.pins.mathSqrtBuiltin);
  assert.throws(() =>
    parseBuiltin(text.replace('fsqrt d0, d0', 'fadd d0, d0, d0')),
  );
  assert.throws(() =>
    validateContext(report.runtime.pins, {
      ...report.runtime.current,
      builtin: parseBuiltin(text.replace('fd4003e0', '00000000')),
    }),
  );
});
test('coverage gap overlap wrong domain NaN and missing branches refuse', () => {
  for (const mutate of [
    (r) => {
      r.cover.rows[0].x[0] += 1e-8;
    },
    (r) => {
      r.cover.rows[1].x[0] -= 1e-8;
    },
    (r) => {
      r.cover.domain[0] -= 1;
    },
    (r) => {
      r.cover.rows[0].runtimeY[1] = NaN;
    },
    (r) => {
      r.cover.rows[0].runtimeY[1] = 0;
    },
    (r) => {
      r.cover.rows[0].branches.pop();
    },
  ]) {
    const value = clone();
    mutate(value);
    assert.throws(() => validateReport(value));
  }
});
test('actual algorithm row replay rejects forged candidate bound', () => {
  const row = report.cover.rows[80],
    replay = evaluateActualAlgorithm(report.inputs, row.x);
  assert.deepEqual(replay.runtimeY, row.runtimeY);
  const forged = [...row.runtimeY];
  forged[1] -= 0.001;
  assert.notDeepEqual(replay.runtimeY, forged);
  assert.equal(cover(report.inputs, report.reach, 1).unresolved, 1);
});
test('singular unresolved quaternion nonfinite and subnormal sqrt refuse', () => {
  assert.throws(() => inverse(Array.from({ length: 16 }, () => A.C(0))));
  const m = identity();
  m[0] = [-1, 1];
  m[5] = A.C(0);
  m[10] = A.C(0);
  assert.throws(() => rotation(m, { branches: [] }, 'unresolved'));
  for (const value of [
    [NaN, NaN],
    [0, 0],
    [Number.MIN_VALUE, Number.MIN_VALUE],
  ])
    assert.throws(() => sqrtNormal(value, {}, 'fixture'));
  assert.throws(() => expression('process.exit()', {}));
  assert.throws(() => A.div(A.C(1), A.C(-0)));
  assert.deepEqual(A.neg(A.C(-0)), [0, 0]);
});
