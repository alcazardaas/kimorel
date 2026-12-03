/** Actual standing loads: immutable native skin, exact closed pilot grip and real equipment. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { dumbbellTransform } from './character-v2-loaded-virtual.mjs';
import { validateActualLoadVolumes } from './character-v2-standing-loads-physical-qa.mjs';
import { rotateArm, stanceIds } from './character-v2-load-stance.mjs';
import { measureLoaded } from './character-v2-loaded-preflight.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
export function dumbbellShape(g) {
  const p = g.attributes.position,
    index = g.index,
    result = [];
  for (let i = 0; i < index.count; i += 3) {
    const keys = [0, 1, 2].map((k) =>
      new Vector3()
        .fromBufferAttribute(p, index.getX(i + k))
        .toArray()
        .map((x) => Math.round(x * 1e6))
        .join(','),
    );
    result.push(
      [0, 1, 2]
        .map((k) => [...keys.slice(k), ...keys.slice(0, k)].join('|'))
        .sort()[0],
    );
  }
  return result.sort();
}
const originalLoad = await load(
  await readFile('assets/equipment/dumbbell.glb'),
);
const originalShape = dumbbellShape(
  originalLoad.scene.getObjectsByProperty('isMesh', true)[0].geometry,
);
export function adjustStanceSource(g, angle) {
  const previous = g.scene
    .getObjectsByProperty('isBone', true)
    .map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  for (const side of ['left', 'right']) rotateArm(g.scene, side, angle);
  return () => {
    for (const [b, p, q, s] of previous) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
export const standingLoadsFolder =
  'pipeline/character-v2/catalog-v2-load-stance-1/';
export async function validateStandingLoad(id, bytes) {
  assert(stanceIds.includes(id), 'Unsupported standing load contract');
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/load-stance-plan-3.json', 'utf8'),
  );
  const correction = plan.results.find((r) => r.id === id);
  assert(
    correction &&
      !correction.failures.length &&
      Number.isFinite(correction.angle),
    'Missing verified angular stance',
  );
  const profile = profiles[id],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    profile: {},
    sourceAdjust: (g) => adjustStanceSource(g, correction.angle),
  });
  const catalog = JSON.parse(
      await readFile('packages/data/src/exercises.json', 'utf8'),
    ),
    g = await load(bytes),
    source = await load(
      await readFile(
        'assets/' + catalog.find((r) => r.id === id).animation.file,
      ),
    ),
    neutral = await load(referenceBytes),
    declaration = JSON.parse(
      await readFile('pipeline/character-v2/loaded-grip.json', 'utf8'),
    );
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    hands = profile.equipmentHands ?? ['left', 'right'];
  const expectedDigits = new Map(
    neutral.scene
      .getObjectsByProperty('isBone', true)
      .filter((b) => /_(1|2|3)$/.test(b.name))
      .map((b) => {
        b.updateMatrix();
        const matrix = b.matrix.clone();
        if (hands.includes(b.name.split('_')[0]))
          matrix.multiply(new Matrix4().fromArray(declaration.basis[b.name]));
        return [b.name, matrix];
      }),
  );
  const loads = g.scene
    .getObjectsByProperty('isMesh', true)
    .filter((m) => !m.isSkinnedMesh);
  assert.equal(
    g.scene.getObjectsByProperty('isMesh', true).length,
    3,
    'Undeclared physical mesh',
  );
  assert.equal(loads.length, hands.length, 'Missing or undeclared load side');
  for (const side of hands) {
    const object = g.scene.getObjectByName(side + '_hand_dumbbell');
    assert(object?.isMesh && !object.isSkinnedMesh);
    assert(object.parent === g.scene, 'Load is not an independent root');
    assert.equal(object.userData.kimorelLoadKind, 'dumbbell');
    assert.equal(object.userData.kimorelLoadSide, side);
    assert(
      object.visible && object.material.opacity > 0.99,
      'Invisible physical load',
    );
    assert.deepEqual(
      dumbbellShape(object.geometry),
      originalShape,
      'Physical dumbbell geometry changed',
    );
  }
  function playback(scene, clip) {
    const mixer = new AnimationMixer(scene),
      action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    return {
      sample(t) {
        action.paused = false;
        action.enabled = true;
        mixer.setTime(t);
        scene.updateMatrixWorld(true);
      },
      close() {
        mixer.stopAllAction();
        mixer.uncacheRoot(scene);
      },
    };
  }
  const targetPlay = playback(g.scene, g.animations[0]),
    sourcePlay = playback(source.scene, source.animations[0]);
  let restoreSource = null;
  let maximumDigitMatrixError = 0,
    maximumEquipmentSourceError = 0;
  const v = {
    actual: g,
    source,
    mesh,
    sample(time) {
      targetPlay.sample(time);
      restoreSource?.();
      sourcePlay.sample(time);
      restoreSource = adjustStanceSource(source, correction.angle);
      mesh.skeleton.update();
      for (const [name, expected] of expectedDigits) {
        const bone = g.scene.getObjectByName(name);
        bone.updateMatrix();
        for (let i = 0; i < 16; i++)
          maximumDigitMatrixError = Math.max(
            maximumDigitMatrixError,
            Math.abs(bone.matrix.elements[i] - expected.elements[i]),
          );
      }
      for (const side of hands) {
        const object = g.scene.getObjectByName(side + '_hand_dumbbell'),
          expected = dumbbellTransform(source.scene, side);
        for (let i = 0; i < 16; i++)
          maximumEquipmentSourceError = Math.max(
            maximumEquipmentSourceError,
            Math.abs(object.matrixWorld.elements[i] - expected.elements[i]),
          );
        assert(
          object.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
          'Load scale changed',
        );
      }
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    close() {
      restoreSource?.();
      targetPlay.close();
      sourcePlay.close();
    },
  };
  const report = await measureLoaded(id, v);
  assert(
    maximumDigitMatrixError < 2e-5,
    'Pilot closed grip or unloaded digits changed: ' + maximumDigitMatrixError,
  );
  assert(
    maximumEquipmentSourceError < 2e-5,
    'Independent load detached from canonical palm: ' +
      maximumEquipmentSourceError,
  );
  assert.deepEqual(
    report.failures,
    [],
    'Actual load rejected: ' + JSON.stringify(report),
  );
  return {
    ...report,
    status: 'actual-engineering-pass',
    maximumDigitMatrixError,
    maximumEquipmentSourceError,
    core,
    actualPhysicalVolumes: await validateActualLoadVolumes(id, bytes),
  };
}
export async function validateStandingLoadsBinding() {
  const m = JSON.parse(
    await readFile(standingLoadsFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(m.schema, 'kimorel.load-stance/v1');
  for (const [path, hash] of Object.entries(m.sources))
    assert.equal(sha(await readFile(path)), hash, 'Source binding ' + path);
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const bytes = await readFile(standingLoadsFolder + file);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.deepEqual(m.selection.map((r) => r.id).sort(), [...stanceIds].sort());
  for (const row of m.selection) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
  }
  for (const [file, hash] of Object.entries(m.inputBody))
    assert.equal(sha(await readFile(standingLoadsFolder + file)), hash);
  assert.equal(m.humanApproval, false);
  assert.equal(m.anatomicalValidation, false);
  assert.equal(m.physicalDeviceApproval, false);
  return m;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const m = await validateStandingLoadsBinding();
  for (const r of m.selection)
    console.log(
      JSON.stringify(
        await validateStandingLoad(
          r.id,
          await readFile(standingLoadsFolder + r.id + '.glb'),
        ),
      ),
    );
}
