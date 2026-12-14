import { measure } from './character-v2-bench-press-native-contact.mjs';
/** Actual-only shared bench-press proof; no native jobs or report writes. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { assertPikeByteBoundary as assertByteBoundary } from './character-v2-pike-byte-proof.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
import { ids, adjustSource, benchJoints } from './character-v2-bench-press.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { bodyDatum } from './character-v2-shared-preflight.mjs';
import { actualPropBoxes } from './character-v2-shared-loads-qa.mjs';
import { assertSharedParentIdentity } from './character-v2-shared-loads-structure.mjs';
import { dumbbellShape as orientedShape } from './character-v2-standing-loads-qa.mjs';
export const folder = 'pipeline/character-v2/catalog-v2-bench-press-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function declaration(row) {
  return {
    spineX: row.construction.spineX,
    neckX: row.construction.neckX,
    morphReference: row.morphReference,
  };
}
export function assertManifestIdentity(m, plan) {
  assert.equal(m.schema, 'kimorel.bench-press/v1');
  assert.equal(plan.schema, 'kimorel.bench-press-plan/v1');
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
    assert.equal(row.source, 'pipeline/character/motion_barbell.py');
    assert.equal(row.sourceSha256, plan.sources[row.source]);
  }
  assert.deepEqual(
    Object.keys(m.sources).sort(),
    [
      ...Object.keys(plan.sources),
      'pipeline/character-v2/build_bench_press.py',
      'pipeline/character-v2/bench_press.py',
      'pipeline/character-v2/bench-press-plan.json',
      'scripts/character-v2-bench-press-qa.mjs',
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
    pb = await readFile('pipeline/character-v2/bench-press-plan.json'),
    plan = JSON.parse(pb);
  assertManifestIdentity(m, plan);
  assert.equal(m.planSha256, sha(pb));
  for (const [path, key] of [
    ['pipeline/character-v2/build_bench_press.py', 'sourceSha256'],
    ['pipeline/character-v2/bench_press.py', 'surfaceSha256'],
    ['scripts/character-v2-bench-press-qa.mjs', 'qaSourceSha256'],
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
const assets = Object.fromEntries(
  await Promise.all(
    [
      'barbell',
      'barbell-pad',
      'landmine-bar',
      'bench',
      'flat-bench',
      'landmine-anchor',
    ].map(async (id) => {
      const g = await load(await readFile('assets/equipment/' + id + '.glb'));
      return [
        id,
        orientedShape(g.scene.getObjectsByProperty('isMesh', true)[0].geometry),
      ];
    }),
  ),
);
function geometry(object, id) {
  assert(object?.isMesh && !object.isSkinnedMesh, 'Missing physical ' + id);
  assert(
    object.visible && object.material.opacity > 0.99,
    'Invisible physical ' + id,
  );
  assert.deepEqual(
    orientedShape(object.geometry),
    assets[id],
    'Physical oriented geometry ' + id,
  );
}
export async function validateActual(id, bytes) {
  assert(ids.includes(id), 'Unsupported bench-press actual');
  assertSharedParentIdentity(bytes);
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/bench-press-plan.json'),
  );
  const row = plan.results.find((r) => r.id === id);
  const bodyByteProof = await assertByteBoundary(
    await readFile(folder + id + '-prepatch.glb'),
    bytes,
  );
  const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert(
    [...doc.buffers, ...(doc.images ?? [])].every((r) => !('uri' in r)),
    'External GLB resources',
  );
  const p = profiles[id],
    kind = p.landminePivot ? 'landmine' : 'barbell',
    hands = p.landminePivot ? ['right'] : ['left', 'right'],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    profile: {},
    sourceAdjust: (g) => adjustSource(g, row.construction),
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
  neutral.scene.updateMatrixWorld(true);
  g.scene.updateMatrixWorld(true);
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    physical = g.scene.getObjectByName(kind),
    sourceLoad = source.scene.getObjectByName(kind),
    expectedCount = 1 + (p.barPad ? 1 : 0) + (p.props?.length ?? 0);
  assert.equal(
    g.scene.getObjectsByProperty('isMesh', true).filter((m) => !m.isSkinnedMesh)
      .length,
    expectedCount,
    'Missing or undeclared physical load/prop',
  );
  geometry(physical, p.landminePivot ? 'landmine-bar' : 'barbell');
  assert.equal(physical.parent, g.scene, 'Shared load is not independent root');
  assert.equal(physical.userData.kimorelLoadKind, kind);
  if (p.barPad) {
    const pad = g.scene.getObjectByName('barbell_pad');
    geometry(pad, 'barbell-pad');
    assert.equal(pad.parent, physical, 'Pad is not attached to shared load');
    assert(
      pad.position.length() < 1e-6 &&
        pad.quaternion.angleTo(new Quaternion()) < 1e-6,
      'Pad local transform',
    );
  }
  for (const instance of p.props ?? []) {
    const o = g.scene.getObjectByName('equipment_' + instance.id);
    geometry(o, instance.id);
    assert.equal(o.parent, g.scene, 'Rigid support is not independent root');
    assert.equal(o.userData.kimorelRigidEquipment, instance.id);
  }
  const digitMatrices = new Map(
    neutral.scene
      .getObjectsByProperty('isBone', true)
      .filter((b) => /_(1|2|3)$/.test(b.name))
      .map((b) => {
        b.updateMatrix();
        const m = b.matrix.clone();
        if (hands.includes(b.name.split('_')[0]))
          m.multiply(new Matrix4().fromArray(declaration.basis[b.name]));
        return [b.name, m];
      }),
  );
  const handMarkers = hands.map((side) => {
    const hand = g.scene.getObjectByName(side + '_hand'),
      own = g.scene.getObjectByName(
        p.landminePivot ? 'landmine_distal_grip' : side + '_bar_grip',
      ),
      marker = g.scene.getObjectByName(
        side + '_hand_' + (p.landminePivot ? 'landmine_grip' : 'bar_grip'),
      ),
      rest = neutral.scene
        .getObjectByName(side + '_hand')
        .getWorldQuaternion(new Quaternion())
        .normalize()
        .invert(),
      canonical = new Vector3(side === 'left' ? 0.02 : -0.02, -0.055, 0.005);
    assert.equal(marker?.parent, hand, 'Missing real bone-parent palm marker');
    assert.equal(own?.parent, physical, 'Missing shared load grip marker');
    return {
      side,
      marker,
      own,
      local: canonical.applyQuaternion(rest),
      rotation: rest,
      loadLocal: new Vector3(
        p.landminePivot
          ? 1.79
          : (side === 'left' ? 1 : -1) * (p.barGripSpan ?? 0.33),
        0,
        0,
      ),
    };
  });
  function playback(scene, clip) {
    const mixer = new AnimationMixer(scene),
      a = mixer.clipAction(clip).setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    return {
      sample(t) {
        a.paused = false;
        a.enabled = true;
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
    maximumLoadSourceError = 0;
  const v = {
    actual: g,
    source,
    mesh,
    actualExport: true,
    sample(t) {
      targetPlay.sample(t);
      sourcePlay.sample(t);
      mesh.skeleton.update();
      const expected = sourceLoad.matrixWorld.clone();
      const { shift } = benchJoints(
        source.scene,
        row.construction.spineX,
        row.construction.neckX,
      );
      expected.elements[12] += shift.x;
      expected.elements[13] += bodyDatum + shift.y;
      expected.elements[14] += shift.z;
      for (let i = 0; i < 16; i++)
        maximumLoadSourceError = Math.max(
          maximumLoadSourceError,
          Math.abs(physical.matrixWorld.elements[i] - expected.elements[i]),
        );
      assert(
        physical.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
        'Load scale changed',
      );
      if (p.landminePivot)
        assert(
          physical.position.distanceTo(new Vector3(...p.landminePivot)) < 1e-6,
          'Fixed landmine pivot moved',
        );
      for (const instance of p.props ?? []) {
        const o = g.scene.getObjectByName('equipment_' + instance.id);
        assert(
          o.position.distanceTo(new Vector3(...instance.translation)) < 1e-6 &&
            o.quaternion.angleTo(new Quaternion()) < 1e-6 &&
            o.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
          'Source rigid support transform changed',
        );
      }
      for (const [name, expected] of digitMatrices) {
        const bone = g.scene.getObjectByName(name);
        bone.updateMatrix();
        for (let i = 0; i < 16; i++)
          maximumDigitMatrixError = Math.max(
            maximumDigitMatrixError,
            Math.abs(bone.matrix.elements[i] - expected.elements[i]),
          );
      }
      for (const m of handMarkers) {
        assert(
          m.marker.position.distanceTo(m.local) < 1e-6,
          'Palm marker rest-basis/local offset changed',
        );
        assert(
          1 -
            Math.abs(m.marker.quaternion.clone().normalize().dot(m.rotation)) <
            2e-5,
          'Palm marker canonical rotation basis changed',
        );
        assert(
          m.own.position.distanceTo(m.loadLocal) < 1e-6 &&
            m.own.quaternion.angleTo(new Quaternion()) < 1e-6,
          'Shared load grip spacing changed',
        );
        assert(
          m.marker.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6 &&
            m.own.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
          'Grip marker scale changed',
        );
      }
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    updateContext(context) {
      context.actualPropBoxes = actualPropBoxes(g.scene, p);
    },
    close() {
      targetPlay.close();
      sourcePlay.close();
    },
  };
  const report = await measure(v);
  assert(
    maximumDigitMatrixError < 2e-5,
    'Pilot grip or unloaded digit changed',
  );
  assert(
    maximumLoadSourceError < 2e-5,
    'Physical source equipment transform changed',
  );
  assert.deepEqual(
    report.failures,
    [],
    'Actual shared load rejected: ' + JSON.stringify(report),
  );
  return {
    ...report,
    status: 'actual-engineering-pass',
    maximumDigitMatrixError,
    maximumLoadSourceError,
    core,
    bodyByteProof,
  };
}
