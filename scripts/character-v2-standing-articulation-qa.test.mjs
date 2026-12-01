import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  standingFolder,
  standingIds,
  validateArticulationBinding,
  validateStandingArticulation,
} from './character-v2-standing-articulation-qa.mjs';

function freezePosition(bytes, joint, path = 'translation') {
  const result = Buffer.from(bytes),
    size = result.readUInt32LE(12);
  const doc = JSON.parse(result.subarray(20, 20 + size));
  let changed = 0;
  for (const channel of doc.animations[0].channels) {
    if (
      doc.nodes[channel.target.node].name !== joint ||
      channel.target.path !== path
    )
      continue;
    const sampler = doc.animations[0].samplers[channel.sampler],
      accessor = doc.accessors[sampler.output],
      view = doc.bufferViews[accessor.bufferView];
    assert.equal(accessor.componentType, 5126);
    assert.equal(accessor.type, path === 'rotation' ? 'VEC4' : 'VEC3');
    const start =
        28 + size + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
      width = path === 'rotation' ? 16 : 12,
      stride = view.byteStride ?? width;
    const first = Buffer.from(result.subarray(start, start + width));
    for (let i = 1; i < accessor.count; i++)
      first.copy(result, start + i * stride);
    changed++;
  }
  assert.equal(changed, 1, 'Expected authored translation channel');
  return result;
}

test('five actual standing articulations retain authored nonzero goals and fixed split-stance support', async () => {
  const manifest = await validateArticulationBinding();
  assert.equal(manifest.selection.length, 5);
  for (const id of standingIds) {
    const result = await validateStandingArticulation(
      id,
      await readFile(standingFolder + id + '.glb'),
    );
    assert.equal(result.samples, 121);
    assert.equal(result.testedEdges, 78222);
    assert(result.minimumSkinY >= -0.008);
    assert(result.authoredGoals.length > 0);
    if (id === 'cervical-rotation') {
      assert(result.movementMeters < 0.000001);
      assert(result.angularMovementRadians >= 0.4);
    }
    for (const g of result.authoredGoals) assert(g.maximum > 0);
    if (id === 'chin-tuck')
      assert(
        result.authoredGoals.some(
          (g) =>
            g.mode === 'translation' && g.bone === 'neck' && g.maximum >= 0.03,
        ),
      );
    if (id === 'scapular-retraction')
      assert(
        result.authoredGoals.some(
          (g) =>
            g.mode === 'translation' &&
            g.bone === 'left_clavicle' &&
            g.maximum >= 0.04,
        ),
      );
  }
});
for (const [id, joint] of [
  ['chin-tuck', 'neck'],
  ['scapular-retraction', 'left_clavicle'],
])
  test('reject frozen authored translation: ' + id, async () => {
    const corrupted = freezePosition(
      await readFile(standingFolder + id + '.glb'),
      joint,
    );
    await assert.rejects(
      validateStandingArticulation(id, corrupted),
      /canonical trajectory\/rest basis/,
    );
  });
test('neck rotation cannot masquerade as neck lateral flexion', async () => {
  await assert.rejects(
    validateStandingArticulation(
      'cervical-lateral-flexion',
      await readFile(standingFolder + 'cervical-rotation.glb'),
    ),
    /canonical trajectory\/rest basis/,
  );
});

test('reject frozen pure neck rotation despite stationary joint centers', async () => {
  const bytes = freezePosition(
    await readFile(standingFolder + 'cervical-rotation.glb'),
    'neck',
    'rotation',
  );
  await assert.rejects(
    validateStandingArticulation('cervical-rotation', bytes),
    /canonical trajectory\/rest basis/,
  );
});
