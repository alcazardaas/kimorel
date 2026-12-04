import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import {
  assertCoupledByteBoundary,
  skinLayout,
} from './character-v2-support-coupled-byte-proof.mjs';
import {
  supportCoupledFolder,
  validateSupportCoupledBinding,
  validateSupportCoupledExercise,
} from './character-v2-support-coupled-qa-v2.mjs';
let exists = true;
try {
  await access(supportCoupledFolder + 'manifest.json');
} catch {
  exists = false;
}
const id = 'half-kneeling-hip-flexor-stretch';
test(
  'actual coupled support source/native/raw/full121 physical report',
  { skip: !exists },
  async () => {
    const manifest = await validateSupportCoupledBinding();
    assert.deepEqual(
      manifest.selection.map((r) => r.id),
      [id],
    );
    const report = await validateSupportCoupledExercise(
      id,
      await readFile(supportCoupledFolder + id + '.glb'),
    );
    assert.deepEqual(report.failures, []);
    assert.equal(report.samples, 121);
    assert.equal(report.edges, 78222);
    assert.equal(report.bodyByteProof.restoredVertices, 13308);
    assert.equal(report.bodyByteProof.allowedBytes, 266160);
  },
);
test(
  'actual native-byte boundary independently rejects JSON and POSITION changes',
  { skip: !exists },
  async () => {
    const before = await readFile(supportCoupledFolder + id + '-prepatch.glb'),
      after = await readFile(supportCoupledFolder + id + '.glb');
    const proof = await assertCoupledByteBoundary(before, after);
    assert.equal(proof.positions, 26939);
    const corrupted = Buffer.from(after);
    corrupted[20] ^= 1;
    await assert.rejects(
      assertCoupledByteBoundary(before, corrupted),
      /Non-target/,
    );
    const layout = skinLayout(before);
    const inactive = Buffer.from(after);
    inactive[layout.positions.offset] ^= 1;
    await assert.rejects(
      assertCoupledByteBoundary(before, inactive),
      /Non-target/,
    );
  },
);

test(
  'actual animated rear-foot WORLD rotation mutation reaches unchanged physical support rejection',
  { skip: !exists },
  async () => {
    const { AnimationMixer, LoopOnce, Matrix4, Quaternion, Vector3 } =
      await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { measureSupportRoot } =
      await import('./character-v2-support-root-preflight.mjs');
    const bytes = await readFile(supportCoupledFolder + id + '.glb');
    const g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
      bones = mesh.skeleton.bones;
    const mixer = new AnimationMixer(g.scene),
      action = mixer
        .clipAction(g.animations.find((c) => c.name === 'hold'))
        .setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    let prior = null;
    const v = {
      actual: g,
      mesh,
      sample(time) {
        if (prior)
          for (let i = 0; i < bones.length; i++) {
            bones[i].position.copy(prior[i][0]);
            bones[i].quaternion.copy(prior[i][1]);
            bones[i].scale.copy(prior[i][2]);
          }
        action.paused = false;
        action.enabled = true;
        mixer.setTime(time);
        g.scene.updateMatrixWorld(true);
        prior = bones.map((b) => [
          b.position.clone(),
          b.quaternion.clone(),
          b.scale.clone(),
        ]);
        const foot = g.scene.getObjectByName('right_foot');
        const world = new Matrix4().compose(
          foot.getWorldPosition(new Vector3()),
          foot
            .getWorldQuaternion(new Quaternion())
            .premultiply(
              new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.5),
            ),
          foot.getWorldScale(new Vector3()),
        );
        foot.parent.matrixWorld
          .clone()
          .invert()
          .multiply(world)
          .decompose(foot.position, foot.quaternion, foot.scale);
        g.scene.updateMatrixWorld(true);
        mesh.skeleton.update();
        return Array.from({ length: 26939 }, (_, i) =>
          mesh
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(mesh.matrixWorld),
        );
      },
      close() {
        mixer.stopAllAction();
        mixer.uncacheRoot(g.scene);
      },
    };
    const report = await measureSupportRoot(id, v);
    assert(
      report.failures.some(
        (f) =>
          f.includes('Physical support') || f.includes('floor penetration'),
      ),
      JSON.stringify(report),
    );
  },
);
