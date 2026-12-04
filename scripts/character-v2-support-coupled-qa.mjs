/** Actual exports only: source/raw skin, real rigid props and phase support. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
import { coupledJoints } from './character-v2-support-coupled-virtual.mjs';
import { Matrix4 } from 'three';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { assertCoupledByteBoundary } from './character-v2-support-coupled-byte-proof.mjs';

export function assertCoupledScene(scene, profile) {
  const props = profile.props ?? [];
  assert.equal(
    scene.getObjectsByProperty('isMesh', true).length,
    1 + props.length,
    'Undeclared physical mesh',
  );
  for (const prop of props) {
    const object = scene.getObjectByName('equipment_' + prop.id);
    assert(object?.parent === scene, 'Support must be scene-root');
    assert(
      object.visible && object.material.opacity > 0.99,
      'Invisible physical support',
    );
  }
  validateRigidProps(scene, profile);
}

export function adjustSource(g, correction) {
  const { joints } = coupledJoints(g.scene, correction.footPitch),
    bones = g.scene.getObjectsByProperty('isBone', true),
    previous = bones.map((b) => [
      b,
      b.position.clone(),
      b.quaternion.clone(),
      b.scale.clone(),
    ]);
  for (const b of bones) {
    const j = joints.get(b.name);
    assert(j);
    const world = new Matrix4().compose(
      j.position,
      j.rotation,
      b.scale.clone(),
    );
    b.parent.matrixWorld
      .clone()
      .invert()
      .multiply(world)
      .decompose(b.position, b.quaternion, b.scale);
    b.updateMatrix();
    b.updateMatrixWorld(true);
  }
  g.scene.updateMatrixWorld(true);
  return () => {
    for (const [b, p, q, s] of previous) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}

export const supportCoupledFolder =
  'pipeline/character-v2/catalog-v2-support-coupleds-1/';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function validateSupportCoupledExercise(id, bytes) {
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/support-coupled-plan.json', 'utf8'),
    ),
    correction = plan.results.find((r) => r.id === id);
  assert(
    correction && !correction.failures.length,
    'Missing verified support correction',
  );
  const profile = profiles[id],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const bodyByteProof = await assertCoupledByteBoundary(
    await readFile(supportCoupledFolder + id + '-prepatch.glb'),
    bytes,
  );
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: profile.clip ?? 'rep',
    kind: profile.kind ?? 'repetition',
    profile: {},
    sourceAdjust: (g) => adjustSource(g, correction),
  });
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  const catalog = JSON.parse(
    await readFile('packages/data/src/exercises.json', 'utf8'),
  );
  const sourceBytes = await readFile(
    'assets/' + catalog.find((r) => r.id === id).animation.file,
  );
  const source = await new GLTFLoader().parseAsync(
    sourceBytes.buffer.slice(
      sourceBytes.byteOffset,
      sourceBytes.byteOffset + sourceBytes.byteLength,
    ),
    '',
  );
  const sourceMixer = new AnimationMixer(source.scene),
    sourceAction = sourceMixer
      .clipAction(source.animations[0])
      .setLoop(LoopOnce, 1);
  sourceAction.clampWhenFinished = true;
  sourceAction.play();
  const v = {
    actual: g,
    mesh,
    sample(time) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(time);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      assertCoupledScene(g.scene, profile);
      sourceAction.paused = false;
      sourceAction.enabled = true;
      sourceMixer.setTime(time);
      source.scene.updateMatrixWorld(true);
      for (const name of profile.pivots ?? []) {
        const pivot = g.scene.getObjectByName(name),
          original = source.scene.getObjectByName(name);
        assert(pivot && original, 'Missing source forefoot pivot');
        assert(
          pivot
            .getWorldPosition(new Vector3())
            .distanceTo(
              original
                .getWorldPosition(new Vector3())
                .add(new Vector3(0, -0.008360867388546467, 0)),
            ) < 2e-5,
          'Forefoot pivot diverges from original source',
        );
      }

      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
      sourceMixer.stopAllAction();
      sourceMixer.uncacheRoot(source.scene);
    },
  };
  const report = await measureSupportRoot(id, v);
  assert.deepEqual(
    report.failures,
    [],
    'Actual physical support rejection: ' + JSON.stringify(report),
  );
  if (profile.kind === 'hold') assert(core.movementMeters < 2e-5, 'Hold moved');
  return { ...report, status: 'actual-engineering-pass', core, bodyByteProof };
}
export async function validateSupportCoupledBinding() {
  const m = JSON.parse(
    await readFile(supportCoupledFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(m.schema, 'kimorel.support-coupleds/v1');
  for (const [file, hash] of Object.entries(m.sources))
    assert.equal(sha(await readFile(file)), hash, 'Source binding ' + file);
  assert.equal(m.toolchain.blender, '5.2.4 LTS');
  assert.equal(m.toolchain.buildHash, 'cd5dc428cce1');
  for (const [file, hash] of Object.entries(m.inputBody)) {
    assert.equal(sha(await readFile(supportCoupledFolder + file)), hash);
    assert.equal(
      sha(
        await readFile(
          'pipeline/character-v2/catalog-v2-basic-repair-1/' + file,
        ),
      ),
      hash,
    );
  }
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const bytes = await readFile(supportCoupledFolder + file);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.deepEqual(m.selection.map((r) => r.id).sort(), [
    'half-kneeling-hip-flexor-stretch',
  ]);
  assert.equal(m.humanApproval, false);
  assert.equal(m.anatomicalValidation, false);
  assert.equal(m.physicalDeviceApproval, false);
  return m;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const m = await validateSupportCoupledBinding();
  for (const row of m.selection)
    console.log(
      JSON.stringify(
        await validateSupportCoupledExercise(
          row.id,
          await readFile(supportCoupledFolder + row.id + '.glb'),
        ),
      ),
    );
}
