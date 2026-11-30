import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { Vector3, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  floorFolder,
  measureFloor,
  validateFloorBinding,
  validateFloorExercise,
} from './character-v2-floor-surfaces-qa.mjs';
async function removeDeclaredRoot(bytes, rootY) {
  const result = Buffer.from(bytes),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  g.scene.updateMatrixWorld(true);
  const delta = new Vector3(0, -rootY, 0).applyQuaternion(
    g.scene
      .getObjectByName('pelvis')
      .parent.getWorldQuaternion(new Quaternion())
      .invert(),
  );
  const size = result.readUInt32LE(12),
    doc = JSON.parse(result.subarray(20, 20 + size));
  let changed = 0;
  for (const channel of doc.animations[0].channels)
    if (
      doc.nodes[channel.target.node].name === 'pelvis' &&
      channel.target.path === 'translation'
    ) {
      const sampler = doc.animations[0].samplers[channel.sampler],
        a = doc.accessors[sampler.output],
        v = doc.bufferViews[a.bufferView];
      assert.equal(a.componentType, 5126);
      assert.equal(a.type, 'VEC3');
      const start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
        stride = v.byteStride ?? 12;
      for (let i = 0; i < a.count; i++)
        for (let axis = 0; axis < 3; axis++) {
          const offset = start + i * stride + axis * 4;
          result.writeFloatLE(
            result.readFloatLE(offset) + delta.getComponent(axis),
            offset,
          );
        }
      changed++;
    }
  assert.equal(changed, 1, 'Expected one actual pelvis translation track');
  return result;
}

test('nine actual floor exports preserve source motion and declared phase-aware surfaces', async () => {
  const { selected } = await validateFloorBinding();
  assert.equal(selected.length, 9);
  for (const row of selected) {
    const result = await validateFloorExercise(
      row.id,
      await readFile(floorFolder + row.id + '.glb'),
      row.rootInterval.rootY,
    );
    assert.equal(result.core.samples, 121);
    assert.equal(result.core.testedEdges, 78222);
    assert(result.core.edgeRatio <= 6);
    assert(result.minimumSkinY >= -0.008);
    assert(
      result.supports.every((s) => s.minimumY >= -0.008 && s.maximumY <= 0.008),
    );
    if (['side-plank', 'hollow-body-hold'].includes(row.id))
      assert.equal(result.core.movementMeters, 0);
    if (row.id === 'bird-dog')
      assert.deepEqual(
        result.supports.map((s) => [s.bone, s.from, s.to, s.samples]),
        [
          ['right_hand', 0, 0.5, 61],
          ['left_shin', 0, 0.5, 61],
          ['left_hand', 0.5, 1, 61],
          ['right_shin', 0.5, 1, 61],
        ],
      );
  }
});
test('removing the declared root from an actual export exposes its floating palms', async () => {
  const { selected } = await validateFloorBinding(),
    row = selected.find((r) => r.id === 'bird-dog');
  const bytes = await removeDeclaredRoot(
    await readFile(floorFolder + 'bird-dog.glb'),
    row.rootInterval.rootY,
  );
  const measurement = await measureFloor('bird-dog', bytes);
  assert(
    measurement.supports
      .filter((s) => s.bone.endsWith('_hand'))
      .every((s) => s.maximumY > 0.008),
  );
  await assert.rejects(validateFloorExercise('bird-dog', bytes, 0));
});
test('declared root offset cannot be omitted from independent source evidence', async () => {
  await assert.rejects(
    validateFloorExercise(
      'bird-dog',
      await readFile(floorFolder + 'bird-dog.glb'),
      0,
    ),
    /canonical trajectory\/rest basis/,
  );
});
test('another grounded quadruped cannot masquerade as bird-dog phase choreography', async () => {
  const { selected } = await validateFloorBinding(),
    row = selected.find((r) => r.id === 'bird-dog');
  await assert.rejects(
    validateFloorExercise(
      'bird-dog',
      await readFile(floorFolder + 'cat-cow.glb'),
      row.rootInterval.rootY,
    ),
    /canonical trajectory\/rest basis/,
  );
});
