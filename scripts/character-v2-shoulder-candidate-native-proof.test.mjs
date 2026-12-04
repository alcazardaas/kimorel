import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { candidateReference } from './character-v2-shoulder-candidate.mjs';
import { nativeFolder } from './character-v2-shoulder-candidate-native-qa.mjs';
import {
  assertNativeRaw,
  assertNativeRecords,
  checkNativeSupplement,
} from './character-v2-shoulder-candidate-native-proof.mjs';
async function inputs() {
  return {
    r: await candidateReference(),
    p: JSON.parse(await readFile(nativeFolder + 'native-weight-proof.json')),
    o: JSON.parse(
      await readFile(
        'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
      ),
    ),
    g: JSON.parse(
      await readFile(
        'pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json',
      ),
    ),
  };
}
test('actual neutral native GLB is byte-exact sole prediction; cache/native groups and exterior prove unchanged', async () => {
  const r = await checkNativeSupplement();
  assert.equal(r.exactExteriorRecords, 25431);
  assert.equal(r.exerciseExports, 0);
  assert.equal(r.scopedEngineeringCount, 72);
});
test('actual position/nonweight normal/tiny raw weight mutations reject without loader normalization hiding them', async () => {
  const { r } = await inputs(),
    bytes = await readFile(nativeFolder + 'character.glb'),
    length = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + length)),
    start = 28 + length;
  const node = doc.nodes.find((n) => n.skin !== undefined),
    primitive = doc.meshes[node.mesh].primitives[0];
  for (const name of ['POSITION', 'NORMAL', 'WEIGHTS_0']) {
    const a = doc.accessors[primitive.attributes[name]],
      v = doc.bufferViews[a.bufferView],
      offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride = v.byteStride ?? (name === 'WEIGHTS_0' ? 16 : 12),
      copy = globalThis.structuredClone(bytes);
    const mutated = Buffer.from(copy);
    if (name === 'WEIGHTS_0') {
      let at = -1;
      for (let i = 0; i < 26939; i++)
        for (let s = 0; s < 4; s++) {
          const x = bytes.readFloatLE(offset + i * stride + s * 4);
          if (x > 0 && x < 1e-10) {
            at = offset + i * stride + s * 4;
            break;
          }
        }
      assert(at >= 0);
      mutated.writeFloatLE(0, at);
    } else mutated.writeFloatLE(bytes.readFloatLE(offset) + 0.001, offset);
    assert.throws(() => assertNativeRaw(mutated, r.bytes));
  }
});
test('native tiny/exterior/activation/duplicate records cannot forge exact source cache evidence', async () => {
  const { r, p, o, g } = await inputs(),
    active = new Set(p.changedNativeVertices),
    outside = p.records.findIndex((_, i) => !active.has(i));
  assertNativeRecords(p, r, o, g);
  for (const mutate of [
    (q) => {
      const i = q.changedNativeVertices[0],
        n = Object.keys(q.records[i].weights)[0];
      q.records[i].weights[n] = 0;
    },
    (q) => {
      const n = Object.keys(q.records[outside].weights)[0];
      q.records[outside].weights[n] += 0.001;
    },
    (q) => {
      q.records[q.changedNativeVertices[0]].active = false;
    },
    (q) => {
      q.records[1].position = q.records[0].position;
    },
  ]) {
    const q = globalThis.structuredClone(p);
    mutate(q);
    assert.throws(() => assertNativeRecords(q, r, o, g));
  }
});
