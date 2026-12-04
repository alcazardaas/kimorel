/** Check-only replay of one necessary edge proof, never asset acceptance. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, lstat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import {
  clipPlane,
  maxStrength,
  socNorm,
  tangent,
} from './character-v2-shoulder-regions.mjs';
import {
  bodyRaw,
  contractFile,
  outputFile,
  runFeasibility,
} from './character-v2-shoulder-regions-feasibility.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function verifyCertificate(report, contract, positions) {
  assert.equal(report.schema, 'kimorel.shoulder-regions-edge-feasibility/v1');
  assert.equal(report.status, 'feasible-mathematical-witness');
  assert.equal(report.candidateSelected, false);
  assert.equal(report.bodyWritten, false);
  assert.equal(report.physicalConstraintsTested, false);
  assert.equal(report.actualHashesAndRawBodiesVerified, 72);
  assert.equal(report.framesVisited, 75 * 121);
  assert.equal(report.constraints, 75 * 121 * 3596);
  assert.equal(report.constraints, report.fullExpectedConstraints);
  assert.equal(report.activeVertices, 1114);
  assert.equal(report.affectedEligibleEdges, 3596);
  assert(
    report.maximumBaselineModelErrorMeters <= report.maximumVertexReserveMeters,
  );
  assert.deepEqual(
    report.results.map((r) => r.id),
    [...Object.keys(contract.actualAssets), ...contract.pendingIds],
  );
  for (const result of report.results) {
    assert.equal(result.frames, 121);
    assert.equal(result.constraints, 121 * 3596);
  }
  assert(report.mathematicalWitness.length === 2);
  assert(
    report.mathematicalWitness.every(
      (x) => Number.isFinite(x) && x >= 0 && x <= maxStrength,
    ),
  );
  let poly = [
    [0, 0],
    [maxStrength, 0],
    [maxStrength, maxStrength],
    [0, maxStrength],
  ];
  for (const plane of report.cuts) {
    const q = plane.constraint,
      witness = q.witness;
    assert(
      witness.id in contract.actualAssets ||
        contract.pendingIds.includes(witness.id),
    );
    assert(
      Number.isInteger(witness.frame) &&
        witness.frame >= 0 &&
        witness.frame <= 120,
    );
    assert.equal(witness.time, witness.frame / 30);
    const [a, b] = witness.edge;
    assert(
      Number.isInteger(a) &&
        Number.isInteger(b) &&
        a >= 0 &&
        a < b &&
        b < positions.length,
    );
    const distance = new Vector3(...positions[a]).distanceTo(
      new Vector3(...positions[b]),
    );
    assert.equal(witness.restMeters, distance);
    assert(witness.reserveMeters > 0);
    // The sampler evaluates 6*rest-Ea-Eb, while the certificate stores Ea+Eb.
    // Reassociation differs by at most two rounded subtraction ULP bounds;
    // this is not a physical tolerance and cannot raise the original6x limit.
    const radius = 6 * witness.restMeters - witness.reserveMeters;
    assert(
      Math.abs(q.R - radius) <=
        2 * Number.EPSILON * (6 * witness.restMeters + witness.reserveMeters),
    );
    assert(q.R < 6 * witness.restMeters);
    assert.deepEqual(tangent(q, plane.at), plane, 'Necessary plane changed');
    assert(
      socNorm(q, report.mathematicalWitness) <= q.R,
      'Mathematical witness violates a stored original norm',
    );
    poly = clipPlane(poly, plane.a, plane.b, plane.c);
  }
  assert.deepEqual(poly, report.parameterPolygon);
  assert(poly.length > 0);
  return {
    necessaryPlaneCuts: report.cuts.length,
    frames: report.framesVisited,
    constraints: report.constraints,
    candidateSelected: false,
    physicalConstraintsTested: false,
  };
}

export async function checkProof({ full = false } = {}) {
  const bytes = await readFile(contractFile),
    contract = JSON.parse(bytes);
  for (const [file, digest] of Object.entries({
    ...contract.sources,
    ...contract.inputs,
  })) {
    assert(!file.startsWith('/') && !file.split('/').includes('..'));
    const parts = file.split('/');
    for (let i = 1; i <= parts.length; i++)
      assert(!(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink());
    assert.equal(
      sha(await readFile(file)),
      digest,
      'Frozen binding changed: ' + file,
    );
  }
  const report = JSON.parse(await readFile(outputFile));
  assert.equal(report.contractSha256, sha(bytes));
  const raw = bodyRaw(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
  );
  for (const [id, info] of Object.entries(contract.actualAssets)) {
    const asset = await readFile(info.path);
    assert.equal(sha(asset), info.sha256, id);
    assert.deepEqual(bodyRaw(asset), raw, id + ' raw baseline changed');
  }
  const result = verifyCertificate(report, contract, raw.positions);
  if (full) {
    const actual = await runFeasibility();
    delete actual.elapsedSeconds;
    const expected = { ...report };
    delete expected.elapsedSeconds;
    assert.deepEqual(
      actual,
      expected,
      'Full75-trajectory proof reproduction changed',
    );
  }
  return {
    ...result,
    frozenBindings:
      Object.keys(contract.sources).length +
      Object.keys(contract.inputs).length,
    actualAssets: 72,
    fullReproduction: full,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.deepEqual(
    process.argv.slice(2),
    ['--check'],
    'Check-only full reproduction requires --check',
  );
  console.log(JSON.stringify(await checkProof({ full: true })));
}
