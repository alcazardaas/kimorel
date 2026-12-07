/** Exact actual-neutral authority for two new exports; never a legacy assertion bypass. */
import assert from 'node:assert/strict';
import { readFile, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  validateNativeCandidate,
  nativeByteBoundary,
} from './character-v2-shoulder-candidate-native-qa.mjs';
import { verifyHistoricalShoulderSources } from './character-v2-shoulder-loads-source-history.mjs';
import { bodyRaw } from './character-v2-shoulder-regions-feasibility.mjs';
export const shoulderLoadBody =
  'pipeline/character-v2/shoulder-candidate-native-1/character.glb';
export const shoulderLoadsFolder =
  'pipeline/character-v2/catalog-v2-shoulder-loads-1/';
export const shoulderLoadIds = ['barbell-overhead-press', 'dumbbell-pullover'];
export const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function safeRead(file) {
  assert(
    !file.startsWith('/') &&
      file.split('/').every((p) => p && p !== '.' && p !== '..'),
    'Unsafe source path',
  );
  const parts = file.split('/');
  for (let i = 1; i <= parts.length; i++)
    assert(
      !(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink(),
      'Symlink source path',
    );
  return readFile(file);
}
let nativeProof;
export async function reference() {
  nativeProof ??= validateNativeCandidate();
  await nativeProof;
  const bytes = await safeRead(shoulderLoadBody),
    proof = JSON.parse(
      await safeRead(
        'pipeline/character-v2/shoulder-candidate-native-1/native-weight-proof.json',
      ),
    );
  assert.equal(
    sha(bytes),
    '0655f662481ae36a4364ea4db43a3a6b66cf80dc0a3468dea32ffbefc4b46802',
  );
  return { bytes, records: proof.records };
}
export async function assertShoulderLoadReference(
  id,
  bytes,
  suppliedReference,
) {
  assert(shoulderLoadIds.includes(id), 'Unapproved shoulder load');
  const r = await reference();
  assert(
    isDeepStrictEqual(suppliedReference, r.bytes),
    'Wrong independently proved native reference',
  );
  assert(
    isDeepStrictEqual(bodyRaw(bytes), bodyRaw(r.bytes)),
    'Raw native shoulder body changed',
  );
}
export async function shoulderLoadByteProof(id, bytes) {
  assert(shoulderLoadIds.includes(id));
  const r = await reference(),
    before = await safeRead(shoulderLoadsFolder + id + '-prepatch.glb');
  assert(
    isDeepStrictEqual(bodyRaw(bytes), bodyRaw(r.bytes)),
    'Raw native shoulder body changed',
  );
  return nativeByteBoundary(before, bytes, r.records);
}
export async function validateShoulderLoadsBinding() {
  const bindingBytes = await safeRead(
      'pipeline/character-v2/shoulder-load-bindings.json',
    ),
    binding = JSON.parse(bindingBytes),
    m = JSON.parse(await safeRead(shoulderLoadsFolder + 'manifest.json')),
    plan = JSON.parse(
      await safeRead('pipeline/character-v2/shoulder-load-plan.json'),
    );
  assert.equal(binding.schema, 'kimorel.shoulder-load-bindings/v1');
  assert.deepEqual(binding.ids, shoulderLoadIds);
  assert.equal(m.schema, 'kimorel.shoulder-loads/v1');
  assert.equal(m.bindingsSha256, sha(bindingBytes));
  assert.deepEqual(m.sources, binding.sources);
  assert.deepEqual(
    m.selection.map((r) => r.id),
    shoulderLoadIds,
  );
  assert.deepEqual(m.inventory, m.selection);
  assert.deepEqual(Object.keys(m.exercises).sort(), shoulderLoadIds);
  assert.deepEqual(m.toolchain, {
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
  });
  assert.equal(
    m.sourceSha256,
    binding.sources['pipeline/character-v2/build_shoulder_loads.py'],
  );
  assert.deepEqual(plan.ids, shoulderLoadIds);
  assert.equal(plan.rootY, 0);
  assert.equal(plan.results.length, 2);
  for (const row of plan.results) {
    assert(shoulderLoadIds.includes(row.id));
    assert.deepEqual(row.failures, []);
    assert.equal(row.candidate.frames, 121);
  }
  for (const flag of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(m[flag], false);
  await verifyHistoricalShoulderSources(binding.sources);
  assert.deepEqual(m.inputBody, plan.inputBody);
  for (const [name, hash] of Object.entries(m.inputBody))
    assert.equal(sha(await safeRead(shoulderLoadsFolder + name)), hash);
  const expected = [
    'source.blend',
    'character.glb',
    'native-weight-proof.json',
  ];
  for (const row of m.selection) {
    assert.equal(row.kind, 'repetition');
    assert.equal(row.clip, 'rep');
    assert.equal(sha(await safeRead(row.v1File)), row.v1Sha256);
    assert.equal(sha(await safeRead(row.source)), row.sourceSha256);
    assert.deepEqual(m.contactCorrections[row.id], { rootY: 0 });
    expected.push(
      row.id + '.glb',
      row.id + '-prepatch.glb',
      row.id + '-native-weights.json',
    );
    for (const version of ['v1', 'v2'])
      for (const view of ['front', 'side', 'quarter'])
        expected.push(row.id + '-' + version + '-' + view + '.png');
    expected.push(row.id + '-comparison.png');
    assert.deepEqual(m.exercises[row.id], m.files[row.id + '.glb']);
  }
  assert.deepEqual(
    Object.keys(m.files).sort(),
    expected.sort(),
    'Missing or unexpected native output',
  );
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const b = await safeRead(shoulderLoadsFolder + file);
    assert.equal(sha(b), info.sha256);
    assert.equal(b.length, info.bytes);
  }
  await reference();
  return m;
}

/** Fixed pre-correction anatomical selector domains, candidate skin samples only. */
export async function fixedBaselineDomains(v) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'),
    bytes = await safeRead(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
    old = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    mesh = v.mesh,
    actualWeights = mesh.geometry.attributes.skinWeight.array.slice(),
    actualJoints = mesh.geometry.attributes.skinIndex.array.slice(),
    names = mesh.skeleton.bones.map((b) => b.name),
    weights = mesh.geometry.attributes.skinWeight.array,
    joints = mesh.geometry.attributes.skinIndex.array;
  assert(
    isDeepStrictEqual(
      mesh.geometry.attributes.position.array,
      old.geometry.attributes.position.array,
    ),
    'Baseline position order changed',
  );
  assert(
    isDeepStrictEqual(mesh.geometry.index.array, old.geometry.index.array),
    'Baseline topology changed',
  );
  const baselineWeights = old.geometry.attributes.skinWeight.array.slice(),
    baselineJoints = old.geometry.attributes.skinIndex.array.map((i) =>
      names.indexOf(old.skeleton.bones[i].name),
    );
  assert(baselineJoints.every((i) => i >= 0));
  const original = v.sample.bind(v),
    close = v.close.bind(v);
  v.sample = (time) => {
    weights.set(actualWeights);
    joints.set(actualJoints);
    try {
      return original(time);
    } finally {
      weights.set(baselineWeights);
      joints.set(baselineJoints);
    }
  };
  v.close = () => {
    weights.set(actualWeights);
    joints.set(actualJoints);
    close();
  };
  weights.set(baselineWeights);
  joints.set(baselineJoints);
  return v;
}
