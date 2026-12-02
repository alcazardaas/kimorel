/** Actual standing loads: immutable native skin, exact closed pilot grip and real equipment. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { dumbbellTransform } from './character-v2-loaded-virtual.mjs';
import { measureSupportedLoad } from './character-v2-supported-loads-preflight.mjs';
import { supportedLoadIds } from './character-v2-supported-loads-contracts.mjs';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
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

/** Validate exact inventory and real parent identity before the frozen cuboid gate. */
export function validateSupportedProps(scene, profile) {
  const body = scene.getObjectsByProperty('isSkinnedMesh', true);
  assert.equal(body.length, 1, 'Expected one actual body');
  const loads = (profile.equipmentHands ?? ['left', 'right']).map((side) =>
    scene.getObjectByName(side + '_hand_dumbbell'),
  );
  const props = (profile.props ?? []).map((prop) =>
    scene.getObjectByName('equipment_' + prop.id),
  );
  const expected = new Set([...body, ...loads, ...props]);
  assert(!expected.has(undefined), 'Missing declared physical mesh');
  const actual = scene.getObjectsByProperty('isMesh', true);
  assert(
    actual.length === expected.size && actual.every((m) => expected.has(m)),
    'Undeclared physical mesh',
  );
  for (const object of [...loads, ...props])
    assert(object.parent === scene, 'Physical object is not scene-root');
  const knownLoads = new Set(loads);
  const descriptor = Object.getOwnPropertyDescriptor(
    scene,
    'getObjectsByProperty',
  );
  const original = scene.getObjectsByProperty;
  scene.getObjectsByProperty = function (...args) {
    return original.apply(this, args).filter((m) => !knownLoads.has(m));
  };
  try {
    return validateRigidProps(scene, profile);
  } finally {
    if (descriptor)
      Object.defineProperty(scene, 'getObjectsByProperty', descriptor);
    else delete scene.getObjectsByProperty;
  }
}

export const supportedLoadsFolder =
  'pipeline/character-v2/catalog-v2-supported-loads-1/';
export async function validateSupportedLoad(id, bytes) {
  assert(supportedLoadIds.includes(id), 'Unsupported standing load contract');
  const profile = profiles[id],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    profile: {},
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
    .filter(
      (m) => !m.isSkinnedMesh && m.userData.kimorelLoadKind === 'dumbbell',
    );
  const rigid = validateSupportedProps(g.scene, profile);
  assert.equal(
    g.scene.getObjectsByProperty('isMesh', true).length,
    1 + hands.length + rigid.rigidProps,
    'Undeclared physical mesh',
  );
  assert.equal(loads.length, hands.length, 'Missing or undeclared load side');
  for (const side of hands) {
    const object = g.scene.getObjectByName(side + '_hand_dumbbell');
    assert(object?.isMesh && !object.isSkinnedMesh);
    assert.equal(object.parent, g.scene, 'Load is not an independent root');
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
  for (const prop of profile.props ?? []) {
    const object = g.scene.getObjectByName('equipment_' + prop.id);
    assert(
      object.visible && object.material.opacity > 0.99,
      'Invisible support prop',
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
  let maximumDigitMatrixError = 0,
    maximumEquipmentSourceError = 0;
  const v = {
    actual: g,
    actualExport: true,
    source,
    mesh,
    sample(time) {
      targetPlay.sample(time);
      sourcePlay.sample(time);
      validateSupportedProps(g.scene, profile);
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
      targetPlay.close();
      sourcePlay.close();
    },
  };
  const report = await measureSupportedLoad(id, v);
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
  };
}
export async function validateSupportedBinding() {
  const m = JSON.parse(
    await readFile(supportedLoadsFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(m.schema, 'kimorel.supported-loads/v1');
  for (const [file, hash] of Object.entries(m.sources))
    assert.equal(sha(await readFile(file)), hash, 'Source binding ' + file);
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const bytes = await readFile(supportedLoadsFolder + file);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.deepEqual(
    m.selection.map((r) => r.id),
    ['lying-triceps-extension'],
  );
  assert.equal(m.humanApproval, false);
  assert.equal(m.anatomicalValidation, false);
  assert.equal(m.physicalDeviceApproval, false);
  return m;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const m = await validateSupportedBinding();
  for (const row of m.selection)
    console.log(
      JSON.stringify(
        await validateSupportedLoad(
          row.id,
          await readFile(supportedLoadsFolder + row.id + '.glb'),
        ),
      ),
    );
}
