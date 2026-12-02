import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  supportedLoadIds,
  supportedContract,
  rootInterval,
  pairedSurfaceGap,
} from './character-v2-supported-loads-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';

test('supported load contracts preserve floor versus physical bench/head-pad intent', () => {
  assert.equal(supportedLoadIds.length, 5);
  const bench = supportedContract('lying-triceps-extension');
  assert.deepEqual(
    bench.rules.map((r) => r.patch),
    ['sole:left_foot', 'sole:right_foot', 'sacrum', 'back', 'headBack'],
  );
  assert.equal(bench.rules.at(-1).plane, 0.5);
  assert.equal(bench.rules.at(-1).tolerance, 0.035);
  assert.equal(bench.props[0].boxes.length, 6);
  assert.equal(profiles['lying-triceps-extension'].surfaceContacts[1].box, 5);
  assert.throws(() => supportedContract('dumbbell-biceps-curl'));
});
test('upper paired foot is never ground and actual opposed foot skins are required', () => {
  const c = supportedContract('side-lying-dumbbell-external-rotation');
  assert(!c.rules.some((r) => r.patch.includes('right_foot')));
  assert.equal(c.paired[0].b, 'right_foot');
  assert.equal(
    pairedSurfaceGap([new Vector3(), new Vector3(0, 0.003, 0)], [0], [1]),
    0.003,
  );
  assert.equal(
    pairedSurfaceGap([new Vector3(), new Vector3(0, 0.02, 0)], [0], [1]),
    0.02,
  );
});
test('analytic uniform-root interval preserves floor/support bounds without fitted offsets', () => {
  const good = rootInterval(0, [
    { min: 0.472, max: 0.472, plane: 0.45, tolerance: 0.035 },
  ]);
  assert(good.feasible && good.lower <= 0 && good.upper >= 0);
  const bad = rootInterval(-0.025, [
    { min: 0.029, max: 0.029, plane: 0, tolerance: 0.008 },
  ]);
  assert(!bad.feasible);
});

test('pilot grip bases are the unchanged full thirty-matrix declaration', async () => {
  const { readFile } = await import('node:fs/promises');
  const { pilotGripBasis } = await import('./character-v2-loaded-virtual.mjs');
  const declaration = JSON.parse(
    await readFile('pipeline/character-v2/loaded-grip.json'),
  );
  assert.deepEqual(await pilotGripBasis(), declaration.basis);
});
test('all-five source-bound diagnostics retain four rejections and only the bench triceps readiness', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const p = JSON.parse(
    await readFile('pipeline/character-v2/supported-load-plan.json'),
  );
  assert.deepEqual(
    p.results.map((r) => r.id),
    supportedLoadIds,
  );
  assert.deepEqual(
    p.results.filter((r) => !r.failures.length).map((r) => r.id),
    ['lying-triceps-extension'],
  );
  for (const [file, sha] of Object.entries(p.sources))
    assert.equal(
      createHash('sha256')
        .update(await readFile(file))
        .digest('hex'),
      sha,
      file,
    );
  assert(p.results.every((r) => r.samples === 121 && r.edges === 78222));
  assert(p.results.find((r) => r.id === 'dumbbell-pullover').edgeRatio > 6);
  assert(
    p.results.find((r) => r.id.startsWith('side-')).maximumPairedSurfaceGap <
      0.005,
  );
});
