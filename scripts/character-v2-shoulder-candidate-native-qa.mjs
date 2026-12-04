/** Independent future neutral-native proof. No exercise promotion or native execution. */
import assert from 'node:assert/strict';
import { readFile, lstat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  candidateReference,
  sha,
  candidateFolder,
} from './character-v2-shoulder-candidate.mjs';
import { bodyRaw } from './character-v2-shoulder-regions-feasibility.mjs';
export const nativeFolder =
  'pipeline/character-v2/shoulder-candidate-native-1/';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
async function safe(file) {
  assert(
    !file.startsWith('/') &&
      !file.split('/').some((s) => s === '..' || s === '.' || !s),
  );
  const parts = file.split('/');
  for (let i = 1; i <= parts.length; i++)
    assert(!(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink());
  return readFile(file);
}
export function nativeByteBoundary(before, after, records) {
  assert.equal(before.length, after.length);
  const size = before.readUInt32LE(12),
    doc = JSON.parse(before.subarray(20, 20 + size)),
    start = 28 + size;
  const node = doc.nodes.find(
      (n) => n.skin !== undefined && doc.skins[n.skin].joints.length === 50,
    ),
    p = doc.meshes[node.mesh].primitives[0],
    raw = bodyRaw(before),
    lookup = new Map(records.map((r) => [r.position.join(','), r]));
  assert.equal(lookup.size, 26545);
  const allowed = new Uint8Array(before.length);
  for (const [name, width, types] of [
    ['JOINTS_0', 4, [5121, 5123]],
    ['WEIGHTS_0', 4, [5126]],
  ]) {
    const index = p.attributes[name],
      a = doc.accessors[index],
      v = doc.bufferViews[a.bufferView];
    assert(types.includes(a.componentType) && !a.sparse && !a.normalized);
    const scalar =
        a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1,
      stride = v.byteStride ?? scalar * width,
      offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    assert(
      offset + (a.count - 1) * stride + width * scalar <=
        start + (v.byteOffset ?? 0) + v.byteLength,
    );
    for (const [j, other] of doc.accessors.entries())
      if (j !== index)
        for (const vi of [
          other.bufferView,
          other.sparse?.indices?.bufferView,
          other.sparse?.values?.bufferView,
        ])
          if (vi !== undefined) {
            const ov = doc.bufferViews[vi];
            assert(vi !== a.bufferView, 'Native target aliases accessor');
            const lo = ov.byteOffset ?? 0,
              hi = lo + ov.byteLength,
              ourlo = v.byteOffset ?? 0;
            assert(
              ourlo + v.byteLength <= lo || hi <= ourlo,
              'Native target overlaps another view',
            );
          }
    for (let i = 0; i < 26939; i++) {
      const record = lookup.get(raw.positions[i].join(','));
      assert(record);
      if (record.active)
        for (let k = 0; k < width * scalar; k++)
          allowed[offset + i * stride + k] = 1;
    }
  }
  let eligible = 0;
  for (let i = 0; i < before.length; i++) {
    eligible += allowed[i];
    assert(
      before[i] === after[i] || allowed[i],
      'Inactive/non-skin byte changed',
    );
  }
  return {
    eligibleBytes: eligible,
    beforeSha256: sha(before),
    afterSha256: sha(after),
  };
}
export async function validateNativeCandidate() {
  const ref = await candidateReference(),
    bindingBytes = await safe(candidateFolder + 'native-bindings.json'),
    binding = JSON.parse(bindingBytes),
    manifest = JSON.parse(await safe(nativeFolder + 'manifest.json'));
  assert.equal(manifest.schema, 'kimorel.shoulder-candidate-native/v1');
  assert.equal(manifest.bindingsSha256, sha(bindingBytes));
  assert.equal(
    manifest.sourceSha256,
    binding.sources['pipeline/character-v2/build_shoulder_candidate.py'],
  );
  assert.deepEqual(manifest.sources, binding.sources);
  assert.deepEqual(manifest.exercises, {});
  assert.equal(manifest.candidateCount, 1);
  assert.deepEqual(manifest.toolchain, {
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
  });
  for (const flag of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(manifest[flag], false);
  for (const [file, digest] of Object.entries(binding.sources))
    assert.equal(
      sha(await safe(file)),
      digest,
      'Native source binding changed ' + file,
    );
  assert.deepEqual(Object.keys(manifest.files).sort(), [
    'character.glb',
    'native-weight-proof.json',
    'neutral-prepatch.glb',
    'source.blend',
  ]);
  for (const [file, info] of Object.entries(manifest.files)) {
    const bytes = await safe(nativeFolder + file);
    assert.equal(bytes.length, info.bytes);
    assert.equal(sha(bytes), info.sha256);
  }
  const proof = JSON.parse(
    await safe(nativeFolder + 'native-weight-proof.json'),
  );
  assert.equal(proof.sourceBlendSha256, manifest.files['source.blend'].sha256);
  assert.equal(
    proof.selectionSha256,
    sha(await safe(candidateFolder + 'selection.json')),
  );
  assert.equal(proof.records.length, 26545);
  assert.equal(proof.beforeNativeRecords.length, 26545);
  const beforeNative = new Map(
    proof.beforeNativeRecords.map((r) => [r.position.join(','), r.weights]),
  );
  assert.equal(beforeNative.size, 26545);
  const expectedNative = new Map(
    ref.records.map((r) => [r.position.join(','), r.native]),
  );
  const original = JSON.parse(
      await safe(
        'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
      ),
    ),
    originalByPosition = new Map(
      original.records.map((r) => [r.position.join(','), r]),
    );
  const groin = new Set(
    JSON.parse(
      await safe(
        'pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json',
      ),
    ).records.map((r) => r.position.join(',')),
  );
  const beforeRecords = new Map(
    proof.beforeNativeRecords.map((r) => [r.position.join(','), r]),
  );
  const changed = [];
  for (const [i, r] of proof.records.entries()) {
    const key = r.position.join(','),
      old = beforeNative.get(key);
    assert(old);
    assert.equal(
      beforeRecords.get(key).active,
      originalByPosition.get(key).active,
    );
    assert.equal(
      r.active,
      originalByPosition.get(key).active ||
        groin.has(key) ||
        expectedNative.has(key),
    );
    assert.deepEqual(Object.keys(r.weights).sort(), Object.keys(old).sort());
    assert(Object.values(r.weights).every((w) => Number.isFinite(w) && w > 0));
    const expected = expectedNative.get(r.position.join(','));
    assert.deepEqual(
      r.weights,
      expected ?? old,
      'Native tiny/semantic/exterior weight changed',
    );
    if (expected) changed.push(i);
  }
  assert.deepEqual(proof.changedNativeVertices, changed);
  const actualBytes = await safe(nativeFolder + 'character.glb'),
    prepatch = await safe(nativeFolder + 'neutral-prepatch.glb'),
    raw = bodyRaw(actualBytes);
  assert.deepEqual(
    raw,
    bodyRaw(ref.bytes),
    'Native body does not equal sole predicted quantized candidate',
  );
  const boundary = nativeByteBoundary(prepatch, actualBytes, proof.records);
  const actual = await load(actualBytes),
    base = await load(
      await safe(
        'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
      ),
    );
  assert.equal(actual.animations.length, 0);
  const m = actual.scene.getObjectsByProperty('isSkinnedMesh', true),
    n = base.scene.getObjectsByProperty('isSkinnedMesh', true);
  assert.equal(m.length, 1);
  assert.equal(n.length, 1);
  assert.deepEqual(m[0].geometry.index.array, n[0].geometry.index.array);
  for (const name of ['position', 'normal'])
    assert.deepEqual(
      m[0].geometry.attributes[name].array,
      n[0].geometry.attributes[name].array,
    );
  assert.deepEqual(m[0].morphTargetDictionary, n[0].morphTargetDictionary);
  for (const key of ['position', 'normal']) {
    const a = m[0].geometry.morphAttributes[key] ?? [],
      b = n[0].geometry.morphAttributes[key] ?? [];
    assert.equal(a.length, b.length);
    for (let i = 0; i < a.length; i++) assert.deepEqual(a[i].array, b[i].array);
  }
  return {
    schema: 'kimorel.shoulder-candidate-native-qa/v1',
    status: 'neutral-native-body-proof-only',
    nativeVertexRecords: 26545,
    activeSplitVertices: 1114,
    changedNativeVertices: changed.length,
    rawSplitVertices: 26939,
    byteBoundary: boundary,
    exerciseCount: 0,
    scopedEngineeringCount: 72,
    physicalTrajectoryProof: 'in-memory-prediction-only-no-new-exercise-export',
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.deepEqual(process.argv.slice(2), ['--check']);
  console.log(JSON.stringify(await validateNativeCandidate()));
}
