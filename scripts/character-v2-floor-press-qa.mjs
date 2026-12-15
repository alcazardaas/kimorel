/** Actual standing loads: immutable native skin, exact closed pilot grip and real equipment. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { dumbbellTransform } from './character-v2-loaded-virtual.mjs';
import { measureSupportedLoad } from './character-v2-supported-loads-preflight.mjs';
import { ids, adjustSource } from './character-v2-floor-press.mjs';
import { assertPikeByteBoundary as assertByteBoundary } from './character-v2-pike-byte-proof.mjs';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
export const folder = 'pipeline/character-v2/catalog-v2-floor-press-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function declaration(row) {
  return Object.fromEntries(
    ['rootY', 'spineX', 'neckX', 'armPlane', 'morphReference'].map((k) => [
      k,
      row[k],
    ]),
  );
}
export function assertManifestIdentity(m, plan) {
  assert.equal(m.schema, 'kimorel.floor-press/v1');
  assert.equal(plan.schema, 'kimorel.floor-press-plan/v1');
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
    assert.equal(row.source, 'pipeline/character/motion_strength.py');
    assert.equal(row.sourceSha256, plan.sources[row.source]);
  }
  assert.deepEqual(
    Object.keys(m.sources).sort(),
    [
      ...Object.keys(plan.sources),
      'pipeline/character-v2/build_floor_press.py',
      'pipeline/character-v2/floor_press.py',
      'pipeline/character-v2/floor-press-plan.json',
      'scripts/character-v2-floor-press-qa.mjs',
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
    pb = await readFile('pipeline/character-v2/floor-press-plan.json'),
    plan = JSON.parse(pb);
  assertManifestIdentity(m, plan);
  assert.equal(m.planSha256, sha(pb));
  for (const [path, key] of [
    ['pipeline/character-v2/build_floor_press.py', 'sourceSha256'],
    ['pipeline/character-v2/floor_press.py', 'surfaceSha256'],
    ['scripts/character-v2-floor-press-qa.mjs', 'qaSourceSha256'],
  ])
    assert.equal(m[key], sha(await readFile(path)));
  for (const [path, h] of Object.entries(m.sources))
    assert.equal(sha(await readFile(path)), h, 'Source ' + path);
  assert.equal(Object.keys(m.files).length, 13);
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

export async function validateActual(id, bytes) {
  assert(ids.includes(id), 'Unsupported canonical floor-press actual');
  const row = JSON.parse(
    await readFile('pipeline/character-v2/floor-press-plan.json'),
  ).results.find((r) => r.id === id);
  const bodyByteProof = await assertByteBoundary(
    await readFile(folder + id + '-prepatch.glb'),
    bytes,
  );
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert(
    [...doc.buffers, ...(doc.images ?? [])].every((r) => !('uri' in r)),
    'External GLB resources',
  );
  const profile = profiles[id],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    profile: {},
    sourceAdjust: (g) => adjustSource(g, row),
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
  let undo = null;
  let maximumDigitMatrixError = 0,
    maximumEquipmentSourceError = 0;
  const v = {
    actual: g,
    actualExport: true,
    source,
    mesh,
    sample(time) {
      targetPlay.sample(time);
      undo?.();
      sourcePlay.sample(time);
      undo = adjustSource(source, row);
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
      undo?.();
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
    bodyByteProof,
  };
}
