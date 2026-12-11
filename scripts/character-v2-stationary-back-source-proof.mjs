/** Independent actual reimport vs original/corrected canonical Python frames. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { folder, validateBinding } from './character-v2-stationary-back-qa.mjs';
import { ids, datum } from './character-v2-stationary-back.mjs';
await validateBinding();
const source = JSON.parse(
  execFileSync(
    'python3',
    [
      '-c',
      "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/stationary_back.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({id:{'old':m.CANONICAL_FRAMES(id),'new':m.frames(id)} for id in m.IDS}))",
    ],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  ),
);
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const neutral = await load(await readFile(folder + 'character.glb'));
neutral.scene.updateMatrixWorld(true);
const rest = new Map(
    neutral.scene
      .getObjectsByProperty('isBone', true)
      .map((b) => [b.name, b.getWorldQuaternion(new Quaternion())]),
  ),
  results = [];
for (const id of ids) {
  const bytes = await readFile(folder + id + '.glb'),
    g = await load(bytes);
  assert.equal(g.animations.length, 1);
  assert.equal(g.animations[0].name, 'rep');
  assert.equal(g.animations[0].duration, 4);
  const mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1),
    mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
  a.clampWhenFinished = true;
  a.play();
  let maximumJointErrorMeters = 0,
    maximumRotationDeficit = 0,
    maximumSegmentErrorMeters = 0,
    maximumOriginalMorphError = 0,
    maximumPinnedAnkleErrorMeters = 0;
  try {
    for (let f = 0; f <= 120; f++) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(f / 30);
      g.scene.updateMatrixWorld(true);
      for (const [name, j] of Object.entries(source[id].new[f].joints)) {
        const b = g.scene.getObjectByName(name);
        assert(b);
        maximumJointErrorMeters = Math.max(
          maximumJointErrorMeters,
          b
            .getWorldPosition(new Vector3())
            .distanceTo(new Vector3(...j.position).add(datum)),
        );
        const q = b
          .getWorldQuaternion(new Quaternion())
          .multiply(rest.get(name).clone().invert())
          .normalize();
        maximumRotationDeficit = Math.max(
          maximumRotationDeficit,
          1 - Math.abs(q.dot(new Quaternion(...j.rotation).normalize())),
        );
        if (
          b.parent?.isBone &&
          name !== 'pelvis' &&
          source[id].old[f].joints[b.parent.name]
        ) {
          const original = source[id].old[f].joints;
          maximumSegmentErrorMeters = Math.max(
            maximumSegmentErrorMeters,
            Math.abs(
              b
                .getWorldPosition(new Vector3())
                .distanceTo(b.parent.getWorldPosition(new Vector3())) -
                new Vector3(...original[name].position).distanceTo(
                  new Vector3(...original[b.parent.name].position),
                ),
            ),
          );
        }
        if (
          id === 'supine-heel-slide' &&
          ['left_foot', 'right_foot'].includes(name)
        )
          maximumPinnedAnkleErrorMeters = Math.max(
            maximumPinnedAnkleErrorMeters,
            b
              .getWorldPosition(new Vector3())
              .distanceTo(
                new Vector3(...source[id].old[f].joints[name].position).add(
                  datum,
                ),
              ),
          );
      }
      for (const [name, weight] of Object.entries(
        source[id].old[f].morphWeights,
      )) {
        assert.equal(source[id].new[f].morphWeights[name], weight);
        maximumOriginalMorphError = Math.max(
          maximumOriginalMorphError,
          Math.abs(
            mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]] -
              weight,
          ),
        );
      }
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(g.scene);
  }
  for (const value of [
    maximumJointErrorMeters,
    maximumRotationDeficit,
    maximumSegmentErrorMeters,
    maximumOriginalMorphError,
    maximumPinnedAnkleErrorMeters,
  ])
    assert(value < 2e-5);
  results.push({
    id,
    samples: 121,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    maximumJointErrorMeters,
    maximumRotationDeficit,
    maximumSegmentErrorMeters,
    maximumOriginalMorphError,
    maximumPinnedAnkleErrorMeters,
  });
}
const report = {
    schema: 'kimorel.stationary-back-source-proof/v1',
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  },
  file = folder + 'source-proof.json';
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(await readFile(file)), report);
else
  await writeFile(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log('STATIONARY_BACK_SOURCE_PROOF', report);
