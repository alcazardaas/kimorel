/** Reproducible bounded attempt, never an unqualified runtime certificate. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Matrix4 } from 'three';
import {
  captureInputs,
  actualPoint,
} from './character-v2-hip-runtime-diagnostic.mjs';
import { inspectContext, directory, sha } from './hip-uniform-context.mjs';
import { actualReachDomain } from './hip-uniform-domain.mjs';
import { evaluateActualAlgorithm } from './hip-uniform-three-intervals.mjs';
import { checkCoverage } from './hip-runtime-intervals.mjs';
export const reportFile = directory + 'report.json';
export function cover(inputs, reach, maximumCalls = 4096) {
  const queue = [{ x: reach.domain, depth: 0 }],
    rows = [];
  let calls = 0;
  while (queue.length) {
    const row = queue.pop();
    calls++;
    let value, failure;
    try {
      value = evaluateActualAlgorithm(inputs, row.x);
    } catch (e) {
      failure = e.message;
    }
    if (value && value.runtimeY[1] < -0.008)
      rows.push({ ...row, ...value, status: 'candidate-bound-only' });
    else if (row.depth >= 16 || calls >= maximumCalls)
      rows.push({
        ...row,
        status: 'unresolved',
        reason: failure ?? 'bound-not-decisive',
      });
    else {
      const middle = row.x[0] + (row.x[1] - row.x[0]) / 2;
      assert(middle > row.x[0] && middle < row.x[1]);
      queue.push(
        { x: [middle, row.x[1]], depth: row.depth + 1 },
        { x: [row.x[0], middle], depth: row.depth + 1 },
      );
    }
  }
  rows.sort((a, b) => a.x[0] - b.x[0]);
  checkCoverage(reach.domain, rows);
  return {
    domain: reach.domain,
    calls,
    rows,
    unresolved: rows.filter((r) => r.status === 'unresolved').length,
  };
}
export function validateReport(report) {
  assert.equal(report.schema, 'kimorel.hip-uniform-attempt/v1');
  assert.equal(report.status, 'partial-independent-runtime-proof-unavailable');
  assert.equal(report.acceptedEngineeringCount, 84);
  assert.equal(report.requestedRuntimeProofCompleted, false);
  assert.equal(report.restrictedContextCertified, false);
  assert.deepEqual(report.exports, []);
  assert.equal(report.nativeExecuted, false);
  assert.deepEqual(report.cover.domain, report.reach.domain);
  checkCoverage(report.reach.domain, report.cover.rows);
  for (const row of report.cover.rows) {
    assert(['candidate-bound-only', 'unresolved'].includes(row.status));
    if (row.status !== 'unresolved') {
      assert(
        row.runtimeY.every(Number.isFinite) &&
          row.runtimeY[0] <= row.runtimeY[1] &&
          row.runtimeY[1] < -0.008,
      );
      assert(row.sqrtMinimum >= 2 ** -1022 && Number.isFinite(row.sqrtMaximum));
      assert.equal(row.branches.length, 10);
    }
  }
  assert.equal(
    report.cover.unresolved,
    report.cover.rows.filter((r) => r.status === 'unresolved').length,
  );
}
export async function buildReport() {
  const runtime = await inspectContext(),
    state = await captureInputs();
  try {
    const root = state.context.bones.find((bone) => bone.name === 'root');
    assert(
      root.parent &&
        !root.parent.isBone &&
        root.parent.matrixWorld.equals(new Matrix4()),
      'External bone parent must be identity',
    );
    const reach = actualReachDomain(state.inputs),
      result = cover(state.inputs, reach);
    const points = [0.25, 0.5, 0.75].map((fraction) => {
      const x =
        reach.domain[0] + fraction * (reach.domain[1] - reach.domain[0]);
      const actual = actualPoint(state.inputs, state.context, x),
        interval = evaluateActualAlgorithm(state.inputs, [x, x]);
      return {
        x,
        actual,
        interval,
        actualInside:
          actual.actualY >= interval.runtimeY[0] &&
          actual.actualY <= interval.runtimeY[1],
      };
    });
    const paths = [
      'scripts/hip-uniform-affine.mjs',
      'scripts/hip-uniform-three-intervals.mjs',
      'scripts/hip-uniform-domain.mjs',
      'scripts/hip-uniform-context.mjs',
      'scripts/character-v2-hip-uniform-diagnostic.mjs',
      'scripts/character-v2-hip-uniform-diagnostic.test.mjs',
      'pipeline/character-v2/hip_uniform_audit.py',
      'pipeline/tests/test_hip_uniform_audit.py',
      'docs/architecture/character-v2-hip-uniform-runtime-attempt.md',
    ];
    const sources = Object.fromEntries(
      await Promise.all(paths.map(async (p) => [p, sha(await readFile(p))])),
    );
    const report = {
      schema: 'kimorel.hip-uniform-attempt/v1',
      status: 'partial-independent-runtime-proof-unavailable',
      requestedRuntimeProofCompleted: false,
      restrictedContextCertified: false,
      acceptedEngineeringCount: 84,
      runtime,
      inputs: state.inputs,
      inputBindings: state.bindings,
      sources,
      reach,
      cover: result,
      points,
      missingObligations: [
        'Independent actual-path affine replay of every reported box and exact arithmetic coefficient/remainder bounds is unavailable.',
        'Rounded reach preimage derivation has not received independent exact replay.',
        'Pinned Ignition dispatch and arithmetic-context contract remain conditional on trusted VM/ABI/ISA; disassembly of one builtin alone does not establish all interpreter arithmetic paths.',
        'Original default optimizing production runtime obligation remains open; diagnostic flags do not replace production context.',
      ],
      exclusions: [
        'native Float32',
        'GPU',
        'all121 actual surfaces',
        'other families',
        'export',
        'anatomy',
      ],
      nativeExecuted: false,
      exports: [],
    };
    validateReport(report);
    return report;
  } finally {
    state.context.v.close();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert(
    ['--write', '--check'].includes(process.argv[2]) &&
      process.argv.length === 3,
  );
  const report = JSON.parse(JSON.stringify(await buildReport()));
  if (process.argv[2] === '--write')
    await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n', {
      flag: 'wx',
    });
  else
    assert.deepEqual(
      JSON.parse(await readFile(reportFile, 'utf8')),
      report,
      'Successor report reproduction differs',
    );
  console.log('HIP_UNIFORM_PARTIAL', {
    boxes: report.cover.rows.length,
    calls: report.cover.calls,
    unresolved: report.cover.unresolved,
    certified: false,
  });
}
