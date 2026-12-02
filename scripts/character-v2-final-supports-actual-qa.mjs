/** Actual QA successor: preserve canonical hold/rep metadata omitted by frozen native-bound checker. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { sourceRootAdjustment } from './character-v2-shared-loads-qa.mjs';
import { dumbbellShape as orientedShape } from './character-v2-standing-loads-qa.mjs';
import {
  finalSupportIds,
  measureFinalSupport,
} from './character-v2-final-support-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { validateWheelGeometry } from './final-motion-qa.mjs';
import {
  finalSupportFolder,
  validateFinalSupportBinding,
} from './character-v2-final-supports-qa.mjs';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const shapes = Object.fromEntries(
  await Promise.all(
    ['hanging-frame', 'low-frame'].map(async (id) => [
      id,
      orientedShape(
        (
          await load(await readFile('assets/equipment/' + id + '.glb'))
        ).scene.getObjectsByProperty('isMesh', true)[0].geometry,
      ),
    ]),
  ),
);
function player(g) {
  const mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  return {
    sample(t) {
      a.enabled = true;
      a.paused = false;
      mixer.setTime(t);
      g.scene.updateMatrixWorld(true);
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    },
  };
}
export async function validateActualFinalSupport(id, bytes, rootY = 0) {
  assert(finalSupportIds.includes(id));
  const referenceBytes = await readFile(bodyFile);
  assertRawNamedSkin(bytes, referenceBytes);
  const core = await validateRetargetExercise(id, bytes, {
      referenceBytes,
      profile: {},
      clip: profiles[id].clip ?? 'rep',
      kind: profiles[id].kind ?? 'repetition',
      sourceAdjust: sourceRootAdjustment(rootY),
    }),
    p = profiles[id],
    catalog = JSON.parse(
      await readFile('packages/data/src/exercises.json', 'utf8'),
    );
  const actual = await load(bytes),
    source = await load(
      await readFile(
        'assets/' + catalog.find((r) => r.id === id).animation.file,
      ),
    ),
    neutral = await load(referenceBytes),
    declaration = JSON.parse(
      await readFile('pipeline/character-v2/loaded-grip.json', 'utf8'),
    );
  actual.scene.updateMatrixWorld(true);
  neutral.scene.updateMatrixWorld(true);
  const mesh = actual.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    props = (p.props ?? []).map((instance) => {
      const o = actual.scene.getObjectByName('equipment_' + instance.id);
      assert(o?.isMesh && !o.isSkinnedMesh, 'Missing physical frame');
      assert.ok(o.parent === actual.scene, 'Frame must be independent root');
      assert(
        o.visible && o.material.opacity > 0.99,
        'Invisible physical frame',
      );
      assert.deepEqual(
        orientedShape(o.geometry),
        shapes[instance.id],
        'Physical frame oriented geometry',
      );
      assert.equal(o.userData.kimorelRigidEquipment, instance.id);
      return { o, instance };
    });
  const wheel = p.wheelSupport
    ? actual.scene.getObjectByName('ab_wheel')
    : null;
  if (wheel) {
    validateWheelGeometry(wheel);
    assert.ok(wheel.parent === actual.scene, 'Wheel must be independent root');
    assert(wheel.visible && wheel.material.opacity > 0.99, 'Invisible wheel');
  }
  assert.equal(
    actual.scene
      .getObjectsByProperty('isMesh', true)
      .filter((m) => !m.isSkinnedMesh).length,
    props.length + (wheel ? 1 : 0),
    'Undeclared physical equipment',
  );
  const markers = ['left', 'right'].map((side) => {
    const hand = actual.scene.getObjectByName(side + '_hand'),
      marker = actual.scene.getObjectByName(side + '_hand_support_grip'),
      rest = neutral.scene
        .getObjectByName(side + '_hand')
        .getWorldQuaternion(new Quaternion())
        .normalize()
        .invert();
    assert.ok(
      marker?.parent === hand,
      'Missing real bone-parent support marker',
    );
    const own = wheel
      ? actual.scene.getObjectByName(side + '_wheel_grip')
      : null;
    if (wheel)
      assert.ok(own?.parent === wheel, 'Missing real wheel axle marker');
    return {
      side,
      marker,
      rest,
      local: new Vector3(
        side === 'left' ? 0.02 : -0.02,
        -0.055,
        0.005,
      ).applyQuaternion(rest),
      own,
    };
  });
  const digits = neutral.scene
    .getObjectsByProperty('isBone', true)
    .filter((b) => /_(1|2|3)$/.test(b.name))
    .map((b) => {
      b.updateMatrix();
      return {
        name: b.name,
        matrix: b.matrix
          .clone()
          .multiply(new Matrix4().fromArray(declaration.basis[b.name])),
      };
    });
  const a = player(actual),
    s = player(source);
  let maximumDigitMatrixError = 0,
    maximumEquipmentSourceError = 0;
  const v = {
    actual,
    source,
    mesh,
    actualExport: true,
    sample(t) {
      a.sample(t);
      s.sample(t);
      mesh.skeleton.update();
      for (const { o, instance } of props) {
        assert(
          o.position.distanceTo(new Vector3(...instance.translation)) < 1e-6 &&
            o.quaternion.angleTo(new Quaternion()) < 1e-6 &&
            o.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
          'Fixed physical frame moved',
        );
      }
      for (const m of markers) {
        assert(
          m.marker.position.distanceTo(m.local) < 1e-6,
          'Support palm rest-basis offset changed',
        );
        assert(
          1 - Math.abs(m.marker.quaternion.clone().normalize().dot(m.rest)) <
            2e-5,
          'Support palm canonical rotation changed',
        );
        assert(
          m.marker.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
          'Support marker scale changed',
        );
        if (m.own)
          assert(
            m.own.position.distanceTo(
              new Vector3(m.side === 'left' ? 0.18 : -0.18, 0, 0),
            ) < 1e-6 && m.own.quaternion.angleTo(new Quaternion()) < 1e-6,
            'Wheel grip local transform changed',
          );
      }
      for (const d of digits) {
        const b = actual.scene.getObjectByName(d.name);
        b.updateMatrix();
        for (let i = 0; i < 16; i++)
          maximumDigitMatrixError = Math.max(
            maximumDigitMatrixError,
            Math.abs(b.matrix.elements[i] - d.matrix.elements[i]),
          );
      }
      if (wheel) {
        const original = source.scene.getObjectByName('ab_wheel');
        for (let i = 0; i < 16; i++)
          maximumEquipmentSourceError = Math.max(
            maximumEquipmentSourceError,
            Math.abs(
              wheel.matrixWorld.elements[i] - original.matrixWorld.elements[i],
            ),
          );
      }
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    close() {
      a.close();
      s.close();
    },
  };
  const report = await measureFinalSupport(id, v, { rootY });
  assert(maximumDigitMatrixError < 2e-5, 'Pilot support grip changed');
  assert(maximumEquipmentSourceError < 2e-5, 'Wheel source path changed');
  assert.deepEqual(
    report.failures,
    [],
    'Actual support rejected: ' + JSON.stringify(report),
  );
  return {
    ...report,
    status: 'actual-engineering-pass',
    maximumDigitMatrixError,
    maximumEquipmentSourceError,
    core,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { manifest: m } = await validateFinalSupportBinding();
  for (const row of m.selection)
    console.log(
      JSON.stringify(
        await validateActualFinalSupport(
          row.id,
          await readFile(finalSupportFolder + row.id + '.glb'),
          m.contactCorrections[row.id].rootY,
        ),
      ),
    );
}
