import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  buildReport,
  reportFile,
  reachEnvelope,
  certificate,
  verifyCertificate,
} from './character-v2-hip-abduction-feasibility.mjs';

const saved = JSON.parse(await readFile(reportFile));

test('complete original121/raw fixed patch reproduces the bounded rejection', async () => {
  const actual = await buildReport();
  assert.deepEqual(actual, saved);
  verifyCertificate(actual);
  assert.equal(actual.original.phases.length, 121);
  assert.equal(actual.original.eligibleEdges, 78222);
  assert(actual.original.maximumEdgeRatio < 6);
  assert(actual.original.maximumBulkReplayError < 1e-10);
  assert(actual.original.phases.every((p) => p.minimum.y >= -0.008));
  assert.equal(actual.proof.rows.length, 172);
  assert.equal(actual.proof.limiting.vertex, 14296);
  assert(actual.proof.limiting.lower > 0.0138);
  assert(actual.proof.reach.maximumRoot < 0.00584);
  assert.deepEqual(actual.exportedIds, []);
  assert.equal(actual.nativeExecuted, false);
});

test('reach sphere analytically includes exact endpoints and rejects an invented21mm drop', () => {
  const r = reachEnvelope(saved.inputs.chain);
  const { hip, foot } = saved.inputs.chain;
  for (const shift of r.rootInterval) {
    const distance = Math.hypot(
      foot[0] - hip[0],
      foot[1] - hip[1] - shift,
      foot[2] - hip[2],
    );
    assert(Math.abs(distance - r.upper - r.lower) < 1e-12);
  }
  for (const shift of [-0.021, 0.021]) {
    const distance = Math.hypot(
      foot[0] - hip[0],
      foot[1] - hip[1] - shift,
      foot[2] - hip[2],
    );
    assert(distance > r.upper + r.lower);
  }
  const simple = reachEnvelope({
    hip: [0, 0, 0],
    knee: [0.5, 0.1, 0],
    foot: [1, 0, 0],
  });
  assert(Math.abs(simple.maximumRoot - 0.2) < 1e-14);
});

test('a contact/interval/row/identity forgery cannot become an accepted certificate', () => {
  const changes = [
    (r) => {
      r.proof.contactMaximum = 0.02;
    },
    (r) => {
      r.proof.reach.maximumRoot = 0.08;
    },
    (r) => {
      r.proof.rows[0].lower += 0.001;
    },
    (r) => {
      r.inputs.patch.pop();
    },
    (r) => {
      r.inputs.patch[0].vertex = r.inputs.patch[1].vertex;
    },
    (r) => {
      r.inputs.patch[0].parts[0].bone = 'left_upper_arm';
    },
    (r) => {
      r.inputs.patch[0].parts[0].weight = -0.1;
    },
    (r) => {
      r.inputs.chain.hip[0] = NaN;
    },
    (r) => {
      r.id = 'side-lying-clamshell';
    },
    (r) => {
      r.frame = 60;
    },
  ];
  for (const change of changes) {
    const corrupted = globalThis.structuredClone(saved);
    change(corrupted);
    assert.throws(() => verifyCertificate(corrupted));
  }
});

test('the bound is conservative under endpoint-preserving geometric extremal cases', () => {
  const result = certificate(saved.inputs);
  // Every original pose is inside the family. Its real LBS patch coordinates
  // must be above the necessary lower bound, including torso-weighted vertices.
  for (const [index, row] of saved.inputs.patch.entries()) {
    const original = row.parts.reduce((n, p) => n + p.weight * p.originalY, 0);
    assert(original >= result.rows[index].lower);
  }
  const copy = globalThis.structuredClone(saved.inputs);
  // A deliberately over-broad torso sphere can destroy rejection. This guards
  // against hard-coded rejection and does NOT describe a permitted source edit.
  copy.torso.length += 2;
  assert.equal(certificate(copy).rejected, false);
});
