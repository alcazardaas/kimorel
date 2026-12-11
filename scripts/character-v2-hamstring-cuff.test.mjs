/** Rejected-family certificate, not a migrated exercise or source-ready exporter. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  unionIntervals,
  intersectIntervals,
  excludeOpenIntervals,
  deriveCuff,
  assertCuffCertificate,
  cuffId,
} from './character-v2-hamstring-cuff.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import { attachmentDomains } from './character-v2-band-attachments-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { bodyDatum } from './character-v2-shared-preflight.mjs';
const report = JSON.parse(
  await readFile(
    'pipeline/character-v2/hamstring-cuff-source-diagnostics-1/report.json',
  ),
);
test('closed contact unions and open penetration exclusions retain exact endpoints', () => {
  assert.deepEqual(
    unionIntervals([
      [0, 1],
      [1, 2],
      [4, 5],
    ]),
    [
      [0, 2],
      [4, 5],
    ],
  );
  assert.deepEqual(intersectIntervals([[0, 2]], [[1, 3]]), [[1, 2]]);
  assert.deepEqual(
    excludeOpenIntervals(
      [[0, 2]],
      [
        [0.5, 1],
        [1, 1.5],
      ],
    ),
    [
      [0, 0.5],
      [1, 1],
      [1.5, 2],
    ],
  );
  assert.throws(() => unionIntervals([[0, NaN]]), /Finite/);
});
test('all121 original physical phases reproduce; complete axial family fails without changing gates', async () => {
  const actual = assertCuffCertificate(await deriveCuff());
  assert.deepEqual(actual, report.result);
  assert.equal(actual.domainVertices, 979);
  assert.equal(actual.feasible, false);
  assert.deepEqual(actual.contactOnlyIntervals, []);
  assert(actual.phases[37].bestPossibleGap > 0.026);
  const historical = JSON.parse(
    await readFile('pipeline/character-v2/band-attachments-plan-2.json'),
  ).results.find((r) => r.id === cuffId);
  for (const key of Object.keys(actual.originalPhysical))
    assert.deepEqual(actual.originalPhysical[key], historical[key]);
});
test('independent composed cuff matrices reproduce tight phase37 lower bound inside marker-preserving domain', async () => {
  const row = report.result,
    v = await bandVirtual(cuffId);
  try {
    const points = v
        .sample(37 / 30)
        .map((p) => p.clone().add(new Vector3(0, row.rootY, 0))),
      bone = v.source.scene.getObjectByName('right_shin'),
      q = bone.getWorldQuaternion(new Quaternion()),
      origin = bone
        .getWorldPosition(new Vector3())
        .add(new Vector3(0, bodyDatum + row.rootY, 0)),
      ids = attachmentDomains(
        v.mesh,
        profiles[cuffId].elasticBand.attachments,
      )[0];
    const span = row.phases[37].bestPossibleWitness.axialEligibleInterval;
    const middle = (Math.max(span[0], -0.0225) + Math.min(span[1], 0.0225)) / 2;
    let best = Infinity;
    for (const delta of [-0.0225, 0, 0.0225, middle]) {
      const center = new Vector3(0, -0.32 + delta, 0.016)
          .applyQuaternion(q)
          .add(origin),
        inverse = new Matrix4()
          .compose(center, q, new Vector3(1, 1, 1))
          .invert();
      let gap = Infinity;
      for (const i of ids) {
        const p = points[i].clone().applyMatrix4(inverse);
        if (Math.abs(p.y) <= 0.0325)
          gap = Math.min(
            gap,
            Math.abs(
              Math.min(0.145 / 2 - Math.abs(p.x), 0.205 / 2 - Math.abs(p.z)),
            ),
          );
      }
      assert(gap > 0.025);
      best = Math.min(best, gap);
    }
    assert(Math.abs(best - row.phases[37].bestPossibleGap) < 1e-14);
  } finally {
    v.close();
  }
});
test('malformed or fabricated feasible certificates refuse instead of becoming export authority', () => {
  assertCuffCertificate(report.result);
  for (const mutate of [
    (v) => v.phases.pop(),
    (v) => (v.feasible = true),
    (v) => (v.markerAxialRange = [-0.03, 0.03]),
    (v) => (v.phases[37].cumulative = [[0, 0.001]]),
    (v) => (v.originalPhysical.failures = []),
  ]) {
    const bad = JSON.parse(JSON.stringify(report.result));
    mutate(bad);
    assert.throws(() => assertCuffCertificate(bad));
  }
  assert.equal(report.sourceReady, false);
  assert.equal(report.nativeExported, false);
});
