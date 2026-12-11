/** Actual-only proof; no report writes or native execution. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { assertPikeByteBoundary as assertByteBoundary } from './character-v2-pike-byte-proof.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
import { adjustSource, measure, id } from './character-v2-superman.mjs';
export const folder = 'pipeline/character-v2/catalog-v2-superman-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function assertManifestIdentity(m, plan) {
  assert.equal(m.schema, 'kimorel.superman/v1');
  assert.deepEqual(
    m.selection.map((r) => r.id),
    [id],
  );
  assert.equal(m.selection[0].clip, 'rep');
  assert.equal(m.selection[0].kind, 'repetition');
  assert.deepEqual(m.inventory, m.selection);
  assert.equal(m.selection[0].v1File, 'assets/exercises/superman.glb');
  assert.equal(m.selection[0].v1Sha256, plan.sources[m.selection[0].v1File]);
  assert.equal(m.selection[0].source, 'pipeline/character/motion_mobility.py');
  assert.equal(
    m.selection[0].sourceSha256,
    plan.sources[m.selection[0].source],
  );
  assert.deepEqual(Object.keys(m.exercises), [id]);
  assert.deepEqual(
    Object.keys(m.sources).sort(),
    [
      ...Object.keys(plan.sources),
      'pipeline/character-v2/build_superman_contact.py',
      'pipeline/character-v2/superman_contact.py',
      'pipeline/character-v2/superman-plan.json',
      'scripts/character-v2-superman-qa.mjs',
    ].sort(),
  );
  assert.equal(m.inputBody['character.glb'], plan.bodySha256);
  assert.deepEqual(m.contactCorrections, {
    [id]: {
      rootY: plan.results[0].rootY,
      pitch: plan.results[0].pitch,
      morphReference: 'original-canonical-before-placement',
    },
  });
  assert.equal(m.toolchain.blender, '5.2.4 LTS');
  assert.equal(m.toolchain.buildHash, 'cd5dc428cce1');
}
export async function validateBinding() {
  const m = JSON.parse(await readFile(folder + 'manifest.json'));
  const planBytes = await readFile('pipeline/character-v2/superman-plan.json'),
    plan = JSON.parse(planBytes);
  assertManifestIdentity(m, plan);
  assert.equal(m.planSha256, sha(planBytes));
  for (const [path, key] of [
    ['pipeline/character-v2/build_superman_contact.py', 'sourceSha256'],
    ['pipeline/character-v2/superman_contact.py', 'surfaceSha256'],
    ['scripts/character-v2-superman-qa.mjs', 'qaSourceSha256'],
  ])
    assert.equal(m[key], sha(await readFile(path)));
  for (const [p, h] of Object.entries(m.sources))
    assert.equal(sha(await readFile(p)), h, 'Source ' + p);
  for (const [p, r] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(p));
    const b = await readFile(folder + p);
    assert.equal(sha(b), r.sha256);
    assert.equal(b.length, r.bytes);
  }
  assert.equal(Object.keys(m.files).length, 13);
  for (const [p, h] of Object.entries(m.inputBody)) {
    assert.equal(sha(await readFile(folder + p)), h);
    assert.equal(
      sha(
        await readFile('pipeline/character-v2/catalog-v2-basic-repair-1/' + p),
      ),
      h,
    );
  }
  for (const f of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(m[f], false);
  return m;
}
export async function validateActual(bytes) {
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/superman-plan.json'),
    ),
    correction = plan.results[0];
  const referenceBytes = await readFile(
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
  );
  assertRawNamedSkin(bytes, referenceBytes);
  const bodyByteProof = await assertByteBoundary(
    await readFile(folder + id + '-prepatch.glb'),
    bytes,
  );
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: 'rep',
    kind: 'repetition',
    profile: {},
    sourceAdjust: (g) => adjustSource(g, correction),
  });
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
  const physical = await measure({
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
