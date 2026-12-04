import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  validateNativeCandidate,
  nativeByteBoundary,
  nativeFolder,
} from './character-v2-shoulder-candidate-native-qa.mjs';
const ready = await access(nativeFolder + 'manifest.json').then(
  () => true,
  () => false,
);
test(
  'parent-native neutral actual candidate is exact sole predicted raw/native/geometry reference',
  { skip: !ready },
  async () => {
    const result = await validateNativeCandidate();
    assert.equal(result.exerciseCount, 0);
    assert.equal(result.scopedEngineeringCount, 72);
    assert.equal(result.status, 'neutral-native-body-proof-only');
  },
);
test(
  'native target cells cannot authorize a JSON/position/nonbody mutation',
  { skip: !ready },
  async () => {
    const proof = JSON.parse(
        await readFile(nativeFolder + 'native-weight-proof.json'),
      ),
      before = await readFile(nativeFolder + 'neutral-prepatch.glb'),
      after = await readFile(nativeFolder + 'character.glb');
    nativeByteBoundary(before, after, proof.records);
    const mutated = globalThis.structuredClone(after);
    mutated[20] ^= 1;
    assert.throws(() => nativeByteBoundary(before, mutated, proof.records));
  },
);
