/** Actual exports only: source/raw skin, real rigid props and phase support. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { measureSupport } from './character-v2-support-preflight.mjs';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
export const supportFolder =
  'pipeline/character-v2/catalog-v2-support-mobility-1/';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function validateSupportExercise(id, bytes) {
  const profile = profiles[id],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: profile.clip ?? 'rep',
    kind: profile.kind ?? 'repetition',
    profile: {},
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
      validateRigidProps(g.scene, profile);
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
  const report = await measureSupport(id, v);
  assert.deepEqual(
    report.failures,
    [],
    'Actual physical support rejection: ' + JSON.stringify(report),
  );
  if (profile.kind === 'hold') assert(core.movementMeters < 2e-5, 'Hold moved');
  return { ...report, status: 'actual-engineering-pass', core };
}
export async function validateSupportBinding() {
  const m = JSON.parse(await readFile(supportFolder + 'manifest.json', 'utf8'));
  assert.equal(m.schema, 'kimorel.support-mobility/v1');
  const planBytes = await readFile(
      'pipeline/character-v2/support-mobility-plan.json',
    ),
    plan = JSON.parse(planBytes);
  assert.equal(sha(planBytes), m.planSha256);
  assert.deepEqual(
    m.selection.map((r) => r.id).sort(),
    plan.results
      .filter((r) => r.status === 'virtual-preflight-pass-not-exported')
      .map((r) => r.id)
      .sort(),
  );
  for (const [path, hash] of Object.entries(plan.sources))
    assert.equal(sha(await readFile(path)), hash);
  for (const [file, key] of [
    ['build_support_mobility.py', 'sourceSha256'],
    ['support_mobility.py', 'surfaceSha256'],
    ['rigid_support_props.py', 'propsSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
    ['catalog_motion.py', 'adapterSha256'],
  ])
    assert.equal(sha(await readFile('pipeline/character-v2/' + file)), m[key]);
  assert.equal(
    sha(await readFile('scripts/character-v2-support-mobility-qa.mjs')),
    m.qaSourceSha256,
  );
  for (const [file, hash] of Object.entries(m.inputBody))
    assert.equal(sha(await readFile(supportFolder + file)), hash);
  for (const row of m.selection) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
  }
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const bytes = await readFile(supportFolder + file);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.equal(m.humanApproval, false);
  assert.equal(m.anatomicalValidation, false);
  assert.equal(m.physicalDeviceApproval, false);
  return m;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const m = await validateSupportBinding();
  for (const r of m.selection)
    console.log(
      JSON.stringify(
        await validateSupportExercise(
          r.id,
          await readFile(supportFolder + r.id + '.glb'),
        ),
      ),
    );
}
