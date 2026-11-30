import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import {
  standingFolder,
  standingIds,
  validateStandingBinding,
  validateStandingSurface,
} from './character-v2-basic-surfaces-qa.mjs';

function corruptWeight(bytes, value) {
  const result = Buffer.from(bytes),
    size = result.readUInt32LE(12),
    doc = JSON.parse(result.subarray(20, 20 + size)),
    primitive = doc.meshes
      .flatMap((m) => m.primitives)
      .find((p) => p.attributes.WEIGHTS_0 !== undefined),
    a = doc.accessors[primitive.attributes.WEIGHTS_0],
    v = doc.bufferViews[a.bufferView];
  result.writeFloatLE(
    value,
    28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
  );
  return result;
}

test('six actual standing clips preserve canonical motion, raw native skin and physical soles', async () => {
  await validateStandingBinding();
  for (const id of standingIds) {
    const result = await validateStandingSurface(
      id,
      await readFile(standingFolder + id + '.glb'),
    );
    assert.equal(result.samples, 121);
    assert.equal(result.testedEdges, 78222);
    assert(result.edgeRatio <= 6);
    assert(result.minimumSkinY >= -0.008);
    assert(result.maximumSolePlanarDriftMeters < 0.008);
    assert.equal(result.anatomicalValidation, false);
    if (id === 'standing-hamstring-stretch')
      assert.equal(result.movementMeters, 0);
  }
});
test('raw NaN and unnormalized weights fail before loader normalization can hide them', async () => {
  const bytes = await readFile(standingFolder + 'split-squat.glb');
  for (const value of [NaN, 1.0001])
    await assert.rejects(
      validateStandingSurface('split-squat', corruptWeight(bytes, value)),
      /Invalid raw native weight|Unnormalized raw native weights|Raw named native weights changed/,
    );
});
test('repetition cannot substitute for actual declared hold and unsupported floor families stay pending', async () => {
  const bytes = await readFile(standingFolder + 'split-squat.glb');
  await assert.rejects(
    validateStandingSurface('standing-hamstring-stretch', bytes),
    /Expected declared exercise clip/,
  );
  await assert.rejects(
    validateStandingSurface('side-plank', bytes),
    /Unsupported standing surface contract/,
  );
});
