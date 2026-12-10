/** Independent actual reimport vs original Python canonical morph/segment reference. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { pikeFolder, validatePikeBinding } from './character-v2-pike-qa-v2.mjs';
const id = 'pike-push-up',
  sha = (b) => createHash('sha256').update(b).digest('hex');
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const manifest = await validatePikeBinding();
const bytes = await readFile(pikeFolder + id + '.glb'),
  referenceBytes = await readFile(pikeFolder + 'character.glb');
const native = JSON.parse(
  execFileSync(
    'python3',
    [
      '-c',
      "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/pike_contact.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);a=m.CANONICAL_FRAMES(m.IDS[0]);b=m.frames(m.IDS[0]);print(json.dumps({'old':a,'new':b,'recomputed':[m.c.pilot.corrective_weights(f['joints']) for f in b]}))",
    ],
    { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
  ),
);
const actual = await load(bytes),
  neutral = await load(referenceBytes);
actual.scene.updateMatrixWorld(true);
neutral.scene.updateMatrixWorld(true);
const mesh = actual.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
const rest = new Map(
  neutral.scene
    .getObjectsByProperty('isBone', true)
    .map((b) => [b.name, b.getWorldQuaternion(new Quaternion())]),
);
assert.equal(actual.animations.length, 1);
assert.equal(actual.animations[0].name, 'rep');
assert.equal(actual.animations[0].duration, 4);
const mixer = new AnimationMixer(actual.scene),
  action = mixer.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
action.clampWhenFinished = true;
action.play();
const datum = new Vector3(0, -0.008360867388546467, 0),
  firstFeet = new Map();
let maximumJointErrorMeters = 0,
  maximumRotationDeficit = 0,
  maximumSegmentLengthErrorMeters = 0,
  maximumPinnedAnkleErrorMeters = 0,
  maximumActualAnkleDriftMeters = 0,
  maximumOriginalMorphError = 0,
  recomputedMorphDeltaNotUsed = 0;
try {
  for (let f = 0; f <= 120; f++) {
    action.paused = false;
    action.enabled = true;
    mixer.setTime(f / 30);
    actual.scene.updateMatrixWorld(true);
    for (const [name, j] of Object.entries(native.new[f].joints)) {
      const bone = actual.scene.getObjectByName(name);
      assert(bone, 'Missing semantic joint');
      maximumJointErrorMeters = Math.max(
        maximumJointErrorMeters,
        bone
          .getWorldPosition(new Vector3())
          .distanceTo(new Vector3(...j.position).add(datum)),
      );
      const q = bone
        .getWorldQuaternion(new Quaternion())
        .multiply(rest.get(name).clone().invert())
        .normalize();
      maximumRotationDeficit = Math.max(
        maximumRotationDeficit,
        1 - Math.abs(q.dot(new Quaternion(...j.rotation).normalize())),
      );
    }
    for (const side of ['left', 'right']) {
      const position = (n) =>
        actual.scene
          .getObjectByName(side + '_' + n)
          .getWorldPosition(new Vector3());
      const h = position('thigh'),
        k = position('shin'),
        a = position('foot');
      const old = (n) =>
        new Vector3(...native.old[f].joints[side + '_' + n].position);
      maximumSegmentLengthErrorMeters = Math.max(
        maximumSegmentLengthErrorMeters,
        Math.abs(h.distanceTo(k) - old('thigh').distanceTo(old('shin'))),
        Math.abs(k.distanceTo(a) - old('shin').distanceTo(old('foot'))),
      );
      maximumPinnedAnkleErrorMeters = Math.max(
        maximumPinnedAnkleErrorMeters,
        a.distanceTo(old('foot').add(datum)),
      );
      if (!f) firstFeet.set(side, a.clone());
      maximumActualAnkleDriftMeters = Math.max(
        maximumActualAnkleDriftMeters,
        a.distanceTo(firstFeet.get(side)),
      );
    }
    for (const [name, expected] of Object.entries(native.old[f].morphWeights)) {
      assert.equal(
        native.new[f].morphWeights[name],
        expected,
        'Source morph choreography changed',
      );
      maximumOriginalMorphError = Math.max(
        maximumOriginalMorphError,
        Math.abs(
          mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]] -
            expected,
        ),
      );
      recomputedMorphDeltaNotUsed = Math.max(
        recomputedMorphDeltaNotUsed,
        Math.abs(native.recomputed[f][name] - expected),
      );
    }
  }
} finally {
  mixer.stopAllAction();
  mixer.uncacheRoot(actual.scene);
}
assert(maximumJointErrorMeters < 2e-5);
assert(maximumRotationDeficit < 2e-5);
assert(maximumSegmentLengthErrorMeters < 2e-5);
assert(maximumPinnedAnkleErrorMeters < 2e-5);
assert(maximumActualAnkleDriftMeters < 2e-5);
assert(maximumOriginalMorphError < 2e-5);
assert(recomputedMorphDeltaNotUsed > 0.17);
const report = {
  schema: 'kimorel.pike-source-proof/v1',
  id,
  samples: 121,
  sha256: sha(bytes),
  manifestSha256: sha(await readFile(pikeFolder + 'manifest.json')),
  sourceSha256: manifest.selection[0].v1Sha256,
  morphReference: 'original-canonical-before-IK',
  maximumJointErrorMeters,
  maximumRotationDeficit,
  maximumSegmentLengthErrorMeters,
  maximumPinnedAnkleErrorMeters,
  maximumActualAnkleDriftMeters,
  maximumOriginalMorphError,
  recomputedMorphDeltaNotUsed,
  humanApproval: false,
  anatomicalValidation: false,
  physicalDeviceApproval: false,
};
const file = pikeFolder + 'source-proof.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log('PIKE_SOURCE_PROOF', report);
