/** Actual-only shared stationary-back proof; no native jobs or report writes. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { assertPikeByteBoundary as assertByteBoundary } from './character-v2-pike-byte-proof.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
import { ids, adjustSource, measure } from './character-v2-stationary-back.mjs';
export const folder = 'pipeline/character-v2/catalog-v2-stationary-back-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function declaration(row) {
  return {
    rootY: row.rootY,
    spineX: row.spineX,
    construction: row.construction,
    morphReference: row.morphReference,
  };
}
export function assertManifestIdentity(m, plan) {
  assert.equal(m.schema, 'kimorel.stationary-back/v1');
  assert.equal(plan.schema, 'kimorel.stationary-back-plan/v1');
  assert.deepEqual(plan.selection, ids);
  assert.deepEqual(
    plan.results.map((r) => r.id),
    ids,
  );
  assert.deepEqual(
    m.selection.map((r) => r.id),
    ids,
  );
  assert.deepEqual(m.inventory, m.selection);
  assert.deepEqual(Object.keys(m.exercises), ids);
  for (const row of m.selection) {
    assert.equal(row.clip, 'rep');
    assert.equal(row.kind, 'repetition');
    assert.equal(row.v1File, 'assets/exercises/' + row.id + '.glb');
    assert.equal(row.v1Sha256, plan.sources[row.v1File]);
    assert.equal(
      row.source,
      row.id === 'straight-leg-raise'
        ? 'pipeline/character/motion_mobility.py'
        : 'pipeline/character/motion_floor.py',
    );
    assert.equal(row.sourceSha256, plan.sources[row.source]);
  }
  assert.deepEqual(
    Object.keys(m.sources).sort(),
    [
      ...Object.keys(plan.sources),
      'pipeline/character-v2/build_stationary_back.py',
      'pipeline/character-v2/stationary_back.py',
      'pipeline/character-v2/stationary-back-plan.json',
      'scripts/character-v2-stationary-back-qa.mjs',
    ].sort(),
  );
  assert.deepEqual(
    m.contactCorrections,
    Object.fromEntries(plan.results.map((r) => [r.id, declaration(r)])),
  );
  assert.equal(m.inputBody['character.glb'], plan.bodySha256);
  assert.deepEqual(m.toolchain, {
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
  });
}
export async function validateBinding() {
  const m = JSON.parse(await readFile(folder + 'manifest.json')),
    pb = await readFile('pipeline/character-v2/stationary-back-plan.json'),
    plan = JSON.parse(pb);
  assertManifestIdentity(m, plan);
  assert.equal(m.planSha256, sha(pb));
  for (const [path, key] of [
    ['pipeline/character-v2/build_stationary_back.py', 'sourceSha256'],
    ['pipeline/character-v2/stationary_back.py', 'surfaceSha256'],
    ['scripts/character-v2-stationary-back-qa.mjs', 'qaSourceSha256'],
  ])
    assert.equal(m[key], sha(await readFile(path)));
  for (const [path, h] of Object.entries(m.sources))
    assert.equal(sha(await readFile(path)), h, 'Source ' + path);
  assert.equal(Object.keys(m.files).length, 23);
  for (const [path, r] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(path));
    const b = await readFile(folder + path);
    assert.equal(sha(b), r.sha256);
    assert.equal(b.length, r.bytes);
  }
  for (const [path, h] of Object.entries(m.inputBody)) {
    assert.equal(sha(await readFile(folder + path)), h);
    assert.equal(
      sha(
        await readFile(
          'pipeline/character-v2/catalog-v2-basic-repair-1/' + path,
        ),
      ),
      h,
    );
  }
  for (const id of ids) {
    assert.equal(m.exercises[id].sha256, m.files[id + '.glb'].sha256);
    assert.equal(m.exercises[id].bytes, m.files[id + '.glb'].bytes);
  }
  for (const key of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(m[key], false);
  return m;
}
export function sourceAdjustment(row) {
  let frame = 0;
  return {
    adjust: (g) => adjustSource(g, row, frame++),
    assertComplete: () => assert.equal(frame, 121),
  };
}
export async function validateActual(id, bytes) {
  assert(ids.includes(id), 'Unsupported stationary-back actual ID');
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/stationary-back-plan.json'),
    ),
    row = plan.results.find((r) => r.id === id);
  assert.deepEqual(row.physical.failures, []);
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert(
    [...doc.buffers, ...(doc.images ?? [])].every((r) => !('uri' in r)),
    'External GLB resources',
  );
  const referenceBytes = await readFile(
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
  );
  assertRawNamedSkin(bytes, referenceBytes);
  const bodyByteProof = await assertByteBoundary(
      await readFile(folder + id + '-prepatch.glb'),
      bytes,
    ),
    source = sourceAdjustment(row);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: 'rep',
    kind: 'repetition',
    profile: {},
    sourceAdjust: source.adjust,
  });
  source.assertComplete();
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  assert.equal(g.animations.length, 1);
  assert.equal(g.animations[0].name, 'rep');
  assert.equal(g.animations[0].duration, 4);
  assert.equal(g.scene.getObjectsByProperty('isMesh', true).length, 1);
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  const physical = await measure(id, {
    actual: g,
    mesh,
    sample(time) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(time);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    },
  });
  assert.deepEqual(physical.failures, [], 'Actual support rejection');
  return { ...physical, core, bodyByteProof };
}
