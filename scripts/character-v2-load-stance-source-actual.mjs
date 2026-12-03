/** Independent Python-canonical declaration versus actual exported samplers; no asset edits. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const folder = 'pipeline/character-v2/catalog-v2-load-stance-1/';
const load = (bytes) =>
  new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
const offset = new Vector3(0, -0.008360867388546467, 0);
const hash = (b) => createHash('sha256').update(b).digest('hex');
export async function proveActualStanceSource(overrides = {}) {
  const script = `import importlib.util,json\ns=importlib.util.spec_from_file_location('stance','pipeline/character-v2/load_stance.py')\nh=importlib.util.module_from_spec(s);s.loader.exec_module(h)\nprint(json.dumps({row['id']: {'original':h.CANONICAL_FRAMES(row['id']),'corrected':h.frames(row['id'])} for row in h.plan()['results']}))`;
  const result = spawnSync('python3', ['-c', script], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    maxBuffer: 24 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stderr);
  const declarations = JSON.parse(result.stdout),
    neutralBytes = await readFile(folder + 'character.glb'),
    neutral = await load(neutralBytes);
  neutral.scene.updateMatrixWorld(true);
  const rest = new Map(
    neutral.scene
      .getObjectsByProperty('isBone', true)
      .map((b) => [b.name, b.getWorldQuaternion(new Quaternion()).normalize()]),
  );
  const reports = [];
  for (const [id, frames] of Object.entries(declarations)) {
    const bytes = overrides[id] ?? (await readFile(folder + id + '.glb')),
      g = await load(bytes),
      mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
    const mixer = new AnimationMixer(g.scene),
      a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    const report = {
      id,
      sha256: hash(bytes),
      samples: 121,
      maximumDeclaredJointErrorMeters: 0,
      maximumOriginalHandQuaternionError: 0,
      maximumDeclaredQuaternionError: 0,
      maximumOriginalSegmentLengthErrorMeters: 0,
      maximumOriginalElbowChordErrorMeters: 0,
      maximumOriginalMorphError: 0,
      maximumEquipmentCenterErrorMeters: 0,
      maximumEquipmentOrientationError: 0,
      maximumUnchangedJointErrorMeters: 0,
      maximumAngularAmountDotError: 0,
    };
    const first = new Map();
    try {
      for (let f = 0; f <= 120; f++) {
        a.paused = false;
        a.enabled = true;
        mixer.setTime(f / 30);
        g.scene.updateMatrixWorld(true);
        const old = frames.original[f],
          wanted = frames.corrected[f];
        for (const [name, joint] of Object.entries(wanted.joints)) {
          const bone = g.scene.getObjectByName(name);
          assert(bone, name);
          const p = bone.getWorldPosition(new Vector3()),
            expected = new Vector3().fromArray(joint.position).add(offset);
          report.maximumDeclaredJointErrorMeters = Math.max(
            report.maximumDeclaredJointErrorMeters,
            p.distanceTo(expected),
          );
          const q = bone
            .getWorldQuaternion(new Quaternion())
            .multiply(rest.get(name).clone().invert())
            .normalize();
          const expectedQ = new Quaternion()
            .fromArray(joint.rotation)
            .normalize();
          report.maximumDeclaredQuaternionError = Math.max(
            report.maximumDeclaredQuaternionError,
            1 - Math.abs(q.dot(expectedQ)),
          );
          if (!/^(left|right)_(upper_arm|forearm|hand)$/.test(name))
            report.maximumUnchangedJointErrorMeters = Math.max(
              report.maximumUnchangedJointErrorMeters,
              p.distanceTo(
                new Vector3().fromArray(old.joints[name].position).add(offset),
              ),
            );
          if (/^(left|right)_(upper_arm|forearm)$/.test(name)) {
            const originalQ = new Quaternion()
              .fromArray(old.joints[name].rotation)
              .normalize();
            if (f === 0)
              first.set(name, {
                actual: q.clone(),
                original: originalQ.clone(),
              });
            const initial = first.get(name);
            report.maximumAngularAmountDotError = Math.max(
              report.maximumAngularAmountDotError,
              Math.abs(
                Math.abs(q.dot(initial.actual)) -
                  Math.abs(originalQ.dot(initial.original)),
              ),
            );
          }
        }
        for (const side of ['left', 'right']) {
          const names = ['upper_arm', 'forearm', 'hand'].map(
              (n) => side + '_' + n,
            ),
            positions = names.map((n) =>
              g.scene.getObjectByName(n).getWorldPosition(new Vector3()),
            );
          for (const [i, j] of [
            [0, 1],
            [1, 2],
            [0, 2],
          ]) {
            const error = Math.abs(
              positions[i].distanceTo(positions[j]) -
                new Vector3()
                  .fromArray(old.joints[names[i]].position)
                  .distanceTo(
                    new Vector3().fromArray(old.joints[names[j]].position),
                  ),
            );
            const key =
              i === 0 && j === 2
                ? 'maximumOriginalElbowChordErrorMeters'
                : 'maximumOriginalSegmentLengthErrorMeters';
            report[key] = Math.max(report[key], error);
          }
          const hand = g.scene.getObjectByName(names[2]),
            originalQ = new Quaternion()
              .fromArray(old.joints[names[2]].rotation)
              .normalize();
          const q = hand
            .getWorldQuaternion(new Quaternion())
            .multiply(rest.get(names[2]).clone().invert())
            .normalize();
          report.maximumOriginalHandQuaternionError = Math.max(
            report.maximumOriginalHandQuaternionError,
            1 - Math.abs(q.dot(originalQ)),
          );
          const equipment = g.scene.getObjectByName(side + '_hand_dumbbell');
          assert(equipment?.parent === g.scene);
          const center = new Vector3(
            side === 'left' ? 0.02 : -0.02,
            -0.055,
            0.005,
          )
            .applyQuaternion(originalQ)
            .add(new Vector3().fromArray(wanted.joints[names[2]].position))
            .add(offset);
          report.maximumEquipmentCenterErrorMeters = Math.max(
            report.maximumEquipmentCenterErrorMeters,
            equipment.getWorldPosition(new Vector3()).distanceTo(center),
          );
          report.maximumEquipmentOrientationError = Math.max(
            report.maximumEquipmentOrientationError,
            1 -
              Math.abs(
                equipment
                  .getWorldQuaternion(new Quaternion())
                  .normalize()
                  .dot(originalQ),
              ),
          );
        }
        for (const [name, value] of Object.entries(old.morphWeights))
          report.maximumOriginalMorphError = Math.max(
            report.maximumOriginalMorphError,
            Math.abs(
              mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]] -
                value,
            ),
          );
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    }
    for (const [name, value] of Object.entries(report))
      if (name.endsWith('Meters') || name.endsWith('MorphError'))
        assert(value < 2e-5, JSON.stringify({ id, name, value }));
    for (const [name, value] of Object.entries(report))
      if (
        name.endsWith('QuaternionError') ||
        name.endsWith('OrientationError') ||
        name.endsWith('DotError')
      )
        assert(value < 2e-5, JSON.stringify({ id, name, value }));
    reports.push(report);
  }
  return {
    schema: 'kimorel.load-stance-actual-source/v1',
    status: 'actual-canonical-source-pass',
    referenceBodySha256: hash(neutralBytes),
    proofSourceSha256: hash(
      await readFile('scripts/character-v2-load-stance-source-actual.mjs'),
    ),
    reports,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await proveActualStanceSource(), null, 2));
