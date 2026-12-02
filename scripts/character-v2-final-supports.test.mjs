import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Scene, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  finalSupportIds,
  elasticIds,
  supportDomains,
  supportTargets,
} from './character-v2-final-support-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
test('last eighteen inventory separates five rigid support contracts from thirteen unproved elastic skins', () => {
  assert.equal(finalSupportIds.length, 5);
  assert.equal(elasticIds.length, 13);
  assert.deepEqual(finalSupportIds, [
    'ab-wheel-rollout',
    'dead-hang',
    'hanging-knee-raise',
    'inverted-row',
    'pull-up',
  ]);
  assert.equal(profiles['dead-hang'].kind, 'hold');
  assert.equal(profiles['dead-hang'].clip, 'hold');
});
test('fixed hanging targets are source frame planes, never a body-relative alias', () => {
  const scene = new Scene();
  scene.position.y = 20;
  scene.updateMatrixWorld(true);
  assert.deepEqual(
    supportTargets(profiles['pull-up'], scene).map((p) => p.toArray()),
    [
      [0.3, 2.3, 0.22],
      [-0.3, 2.3, 0.22],
    ],
  );
  assert(
    supportTargets(profiles['inverted-row'], scene)[0].distanceTo(
      new Vector3(0.3, 1.05, 0.05),
    ) < 1e-12,
  );
});
test('kneeling wheel uses fixed dorsal feet and patella domains, not inverted sole patches', async () => {
  const bytes = await readFile(bodyFile),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    d = supportDomains(mesh, 'ab-wheel-rollout');
  assert.deepEqual(Object.keys(d.patches).sort(), [
    'dorsalFoot:left_foot',
    'dorsalFoot:right_foot',
    'patella:left_shin',
    'patella:right_shin',
  ]);
  for (const ids of Object.values(d.patches)) assert(ids.length > 0);
  assert.equal(d.triangles.length, mesh.geometry.index.count / 3);
});
test('four declared roots are all-frame feasible midpoints; wheel stays rejected and bands unexported', async () => {
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/final-support-plan.json', 'utf8'),
    ),
    ready = plan.results.filter(
      (r) => r.status === 'virtual-preflight-pass-not-exported',
    );
  assert.equal(ready.length, 4);
  assert.equal(plan.elasticInventory.length, 13);
  for (const r of ready) {
    assert.deepEqual(r.failures, []);
    const d = r.rootCorrectionDerivation;
    assert.equal(r.rootY, (d.lower + d.upper) / 2);
    assert(r.maximumGripDrift <= 0.002);
    assert(r.maximumPalmGap <= 0.035);
    assert(r.edgeRatio <= 6);
    assert(r.maximumGroundPatchPlanarDrift <= 0.008);
  }
  const wheel = plan.results.find((r) => r.id === 'ab-wheel-rollout');
  assert(!wheel.rootInterval.feasible);
  assert(wheel.failures.includes('fixed floor patch patella:left_shin'));
  assert(wheel.supports['dorsalFoot:left_foot'].max > 0.05);
});
