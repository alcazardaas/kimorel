import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, BufferGeometry, Float32BufferAttribute } from 'three';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  supportIds,
  supportContract,
} from './character-v2-support-contracts.mjs';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
import profiles from '../pipeline/character/motion-profiles.json' with { type: 'json' };
async function fixture(id = 'bench') {
  const scene = new Scene(),
    instance = { id, translation: [0, 0, -0.16] };
  const bytes = await readFile('assets/equipment/' + id + '.glb');
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const mesh = g.scene.getObjectsByProperty('isMesh', true)[0];
  mesh.name = 'equipment_' + id;
  mesh.position.fromArray(instance.translation);
  mesh.userData.kimorelRigidEquipment = id;
  scene.add(mesh);
  return { scene, mesh, profile: { props: [instance] } };
}
test('fourteen support identities keep physical prop planes distinct from joint height', () => {
  assert.equal(new Set(supportIds).size, 14);
  const c = supportContract(
    'bulgarian-split-squat',
    profiles['bulgarian-split-squat'],
  );
  assert.equal(c.rules.find((r) => r.prop).plane, 0.45);
  assert.equal(
    profiles['bulgarian-split-squat'].supportSurfaces[0].height,
    0.55,
  );
  const step = supportContract('step-up', profiles['step-up']);
  assert.deepEqual(
    step.rules.map((r) => [r.patch, r.from, r.to, r.plane]),
    [
      ['sole:right_foot', 0, 1 / 6, 0],
      ['sole:right_foot', 5 / 6, 1, 0],
      ['sole:left_foot', 1 / 6, 5 / 6, 0.25],
      ['sole:right_foot', 0.5, 0.5, 0.25],
    ],
  );
  const seat = supportContract('sit-to-stand', profiles['sit-to-stand']);
  assert.deepEqual(
    seat.rules.filter((r) => r.prop).map((r) => [r.from, r.to]),
    [
      [0, 0],
      [1, 1],
    ],
  );
});
test('rigid support rejects missing, moved, rotated and falsely skinned props', async () => {
  const { scene, mesh, profile } = await fixture();
  assert.equal(validateRigidProps(scene, profile).rigidProps, 1);
  mesh.position.y = 0.01;
  assert.throws(() => validateRigidProps(scene, profile), /transform/);
  mesh.position.y = 0;
  mesh.rotation.y = 0.1;
  assert.throws(() => validateRigidProps(scene, profile), /rotation/);
  mesh.rotation.y = 0;
  mesh.isSkinnedMesh = true;
  assert.throws(() => validateRigidProps(scene, profile), /Missing/);
  mesh.isSkinnedMesh = false;
  scene.remove(mesh);
  assert.throws(() => validateRigidProps(scene, profile), /Missing/);
});
test('rigid support rejects missing metadata and changed physical topology', async () => {
  const { scene, mesh, profile } = await fixture();
  delete mesh.userData.kimorelRigidEquipment;
  assert.throws(() => validateRigidProps(scene, profile), /metadata/);
  mesh.userData.kimorelRigidEquipment = 'bench';
  mesh.geometry = new BufferGeometry();
  mesh.geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0], 3),
  );
  assert.throws(() => validateRigidProps(scene, profile), /topology/);
});
test('v1 human selector boxes cannot change fixed v2 contact identities or phases', () => {
  for (const id of supportIds) {
    const p = globalThis.structuredClone(profiles[id]),
      before = supportContract(id, p);
    for (const r of p.surfaceContacts ?? [])
      r.skinBounds = [99, 100, 99, 100, 99, 100];
    assert.deepEqual(supportContract(id, p), before);
  }
});

test('wrong step or seat contact phases fail closed rather than becoming ground aliases', () => {
  const step = globalThis.structuredClone(profiles['step-up']);
  step.contactPhases[1].from = 0;
  assert.throws(() => supportContract('step-up', step), /phases changed/);
  const seat = globalThis.structuredClone(profiles['sit-to-stand']);
  seat.surfaceContacts[0].to = 1;
  assert.throws(() => supportContract('sit-to-stand', seat), /phases changed/);
});
