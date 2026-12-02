/** Actual independent root loads, rest-correct palm markers and physical new-body surfaces. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { dumbbellShape as orientedShape } from './character-v2-standing-loads-qa.mjs';
import { sharedIds } from './character-v2-shared-load-physics.mjs';
import { measureShared, bodyDatum } from './character-v2-shared-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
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
export const sharedFolder = 'pipeline/character-v2/catalog-v2-shared-loads-1/';
export function sourceRootAdjustment(rootY) {
  return (source, bones) => {
    const pelvis = bones.get('pelvis'),
      before = pelvis.position.clone();
    pelvis.position.add(
      new Vector3(0, rootY, 0).applyQuaternion(
        pelvis.parent.getWorldQuaternion(new Quaternion()).invert(),
      ),
    );
    source.scene.updateMatrixWorld(true);
    return () => {
      pelvis.position.copy(before);
      source.scene.updateMatrixWorld(true);
    };
  };
}
export function actualPropBoxes(scene, profile) {
  return (profile.props ?? []).flatMap((instance) =>
    definitions[instance.id].boxes.map(([x, y, z, sx, sy, sz], index) => {
      const object = scene.getObjectByName('equipment_' + instance.id),
        corners = [];
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          for (const c of [-1, 1])
            corners.push(
              new Vector3(
                x + (a * sx) / 2,
                y + (b * sy) / 2,
                z + (c * sz) / 2,
              ).applyMatrix4(object.matrixWorld),
            );
      return {
        id: instance.id,
        index,
        bounds: [0, 1, 2].flatMap((a) => [
          Math.min(...corners.map((p) => p.getComponent(a))),
          Math.max(...corners.map((p) => p.getComponent(a))),
        ]),
      };
    }),
  );
}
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
export async function validateSharedLoad(id, bytes, rootY = 0) {
  assert(sharedIds.includes(id), 'Unsupported shared load');
  const p = profiles[id],
    kind = p.landminePivot ? 'landmine' : 'barbell',
    hands = p.landminePivot ? ['right'] : ['left', 'right'],
    referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    profile: {},
    sourceAdjust: sourceRootAdjustment(rootY),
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
      if (!p.landminePivot) expected.elements[13] += bodyDatum + rootY;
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
  const report = await measureShared(id, v, { rootY });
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
  };
}
export async function validateSharedBinding() {
  const m = JSON.parse(await readFile(sharedFolder + 'manifest.json', 'utf8')),
    planBytes = await readFile('pipeline/character-v2/shared-load-plan.json'),
    plan = JSON.parse(planBytes);
  assert.equal(m.schema, 'kimorel.shared-loads/v1');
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
    ['build_shared_loads.py', 'sourceSha256'],
    ['shared_loads.py', 'surfaceSha256'],
    ['shared_load_action.py', 'propsSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
    ['catalog_motion.py', 'adapterSha256'],
  ])
    assert.equal(sha(await readFile('pipeline/character-v2/' + file)), m[key]);
  assert.equal(
    sha(await readFile('scripts/character-v2-shared-loads-qa.mjs')),
    m.qaSourceSha256,
  );
  for (const [file, hash] of Object.entries(m.inputBody))
    assert.equal(sha(await readFile(sharedFolder + file)), hash);
  for (const row of m.selection) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
    const proof = plan.results.find((r) => r.id === row.id);
    assert.equal(m.contactCorrections[row.id].rootY, proof.rootY);
  }
  for (const [file, info] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(file));
    const bytes = await readFile(sharedFolder + file);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.equal(m.humanApproval, false);
  assert.equal(m.anatomicalValidation, false);
  assert.equal(m.physicalDeviceApproval, false);
  return { manifest: m, plan };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { manifest: m } = await validateSharedBinding();
  for (const r of m.selection)
    console.log(
      JSON.stringify(
        await validateSharedLoad(
          r.id,
          await readFile(sharedFolder + r.id + '.glb'),
          m.contactCorrections[r.id].rootY,
        ),
      ),
    );
}
