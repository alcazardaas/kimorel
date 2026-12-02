import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import {
  supportedLoadsFolder,
  validateSupportedLoad,
  validateSupportedBinding,
} from './character-v2-supported-loads-actual-qa.mjs';
const id = 'lying-triceps-extension';
const fixture = () => readFile(supportedLoadsFolder + id + '.glb');
function doc(bytes) {
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
}
function editDocument(bytes, edit) {
  const d = doc(bytes);
  edit(d);
  const raw = Buffer.from(JSON.stringify(d)),
    json = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)]),
    binary = bytes.subarray(28 + bytes.readUInt32LE(12)),
    out = Buffer.alloc(28 + json.length + binary.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  json.copy(out, 20);
  out.writeUInt32LE(binary.length, 20 + json.length);
  out.writeUInt32LE(0x004e4942, 24 + json.length);
  binary.copy(out, 28 + json.length);
  return out;
}
function layout(bytes, d, index, width) {
  const a = d.accessors[index],
    v = d.bufferViews[a.bufferView];
  return {
    ...a,
    start:
      28 + bytes.readUInt32LE(12) + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride: v.byteStride ?? width * 4,
  };
}
function animate(bytes, name, path, change) {
  const b = Buffer.from(bytes),
    d = doc(b),
    c = d.animations[0].channels.find(
      (c) => d.nodes[c.target.node].name === name && c.target.path === path,
    );
  assert(c);
  const a = layout(
    b,
    d,
    d.animations[0].samplers[c.sampler].output,
    path === 'rotation' ? 4 : 3,
  );
  for (let i = 0; i < a.count; i++) change(b, a.start + i * a.stride);
  return b;
}
test('one actual supported load passes complete source/raw/closed grip/physical bench proof', async () => {
  const m = await validateSupportedBinding();
  assert.deepEqual(
    m.selection.map((r) => r.id),
    [id],
  );
  const r = await validateSupportedLoad(id, await fixture());
  assert.equal(r.samples, 121);
  assert.equal(r.edges, 78222);
  assert.equal(r.core.samples, 121);
  assert.equal(r.core.testedEdges, 78222);
  assert.equal(r.status, 'actual-engineering-pass');
});
test('actual animated load displacement cannot pass source or physical contact', async () => {
  const b = animate(
    await fixture(),
    'right_hand_dumbbell',
    'translation',
    (b, o) => b.writeFloatLE(b.readFloatLE(o) + 0.1, o),
  );
  await assert.rejects(
    validateSupportedLoad(id, b),
    /Actual load rejected|Independent load detached/,
  );
});
test('actual small digit drift fails the unchanged thirty-matrix declaration', async () => {
  const delta = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.001),
    b = animate(await fixture(), 'right_index_1', 'rotation', (b, o) => {
      const q = new Quaternion(
        ...[0, 1, 2, 3].map((k) => b.readFloatLE(o + k * 4)),
      )
        .multiply(delta)
        .normalize();
      q.toArray().forEach((v, k) => b.writeFloatLE(v, o + k * 4));
    });
  await assert.rejects(validateSupportedLoad(id, b), /Pilot closed grip/);
});
test('real support geometry, head pad, visibility, metadata and hierarchy cannot be substituted', async () => {
  for (const [label, edit] of [
    [
      'pad geometry',
      (d) => {
        const n = d.nodes.find((n) => n.name === 'equipment_flat-bench');
        n.scale = [1, 1, 0.5];
      },
    ],
    [
      'invisibility',
      (d) => {
        const n = d.nodes.find((n) => n.name === 'equipment_flat-bench'),
          p = d.meshes[n.mesh].primitives[0];
        d.materials ??= [];
        p.material = d.materials.length;
        d.materials.push({
          alphaMode: 'BLEND',
          pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0] },
        });
      },
    ],
    [
      'metadata',
      (d) => {
        delete d.nodes.find((n) => n.name === 'equipment_flat-bench').extras
          .kimorelRigidEquipment;
      },
    ],
    [
      'hierarchy',
      (d) => {
        const n = d.nodes.findIndex((n) => n.name === 'equipment_flat-bench');
        d.scenes[0].nodes = d.scenes[0].nodes.filter((i) => i !== n);
        const hand = d.nodes.find((n) => n.name === 'right_hand');
        (hand.children ??= []).push(n);
      },
    ],
  ])
    await assert.rejects(
      validateSupportedLoad(id, editDocument(await fixture(), edit)),
      undefined,
      label,
    );
});
test('actual load handedness, opacity and raw NaN skin are rejected', async () => {
  await assert.rejects(
    validateSupportedLoad(
      id,
      editDocument(await fixture(), (d) => {
        d.nodes.find(
          (n) => n.name === 'right_hand_dumbbell',
        ).extras.kimorelLoadSide = 'left';
      }),
    ),
  );
  await assert.rejects(
    validateSupportedLoad(
      id,
      editDocument(await fixture(), (d) => {
        const n = d.nodes.find((n) => n.name === 'right_hand_dumbbell'),
          p = d.meshes[n.mesh].primitives[0],
          m = d.materials[p.material];
        m.alphaMode = 'BLEND';
        m.pbrMetallicRoughness.baseColorFactor[3] = 0;
      }),
    ),
    /Invisible physical load/,
  );
  const b = Buffer.from(await fixture()),
    d = doc(b),
    n = d.nodes.find((n) => n.skin !== undefined),
    a = layout(b, d, d.meshes[n.mesh].primitives[0].attributes.WEIGHTS_0, 4);
  b.writeFloatLE(NaN, a.start);
  await assert.rejects(validateSupportedLoad(id, b));
});

test('supplemental validator changes only the proxy boundary and preserves frozen source bindings', async () => {
  const frozen = await readFile(
      'scripts/character-v2-supported-loads-qa.mjs',
      'utf8',
    ),
    supplemental = await readFile(
      'scripts/character-v2-supported-loads-actual-qa.mjs',
      'utf8',
    );
  const baseline = frozen.replace(
    /validateRigidProps\(\s*\{\s*getObjectsByProperty:[\s\S]*?\n\s*profile,\n\s*\)/g,
    'validateSupportedProps(g.scene, profile)',
  );
  const reduced = supplemental.replace(
    /\/\*\* Validate exact inventory[\s\S]*?(?=export const supportedLoadsFolder)/,
    '',
  );
  assert.equal(reduced.replace(/\s/g, ''), baseline.replace(/\s/g, ''));
  await validateSupportedBinding();
});
test('real parent and extra unknown mesh are rejected without cyclic object diagnostics; enumeration is restored', async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'),
    { Mesh, BoxGeometry, MeshBasicMaterial } = await import('three'),
    { validateSupportedProps } =
      await import('./character-v2-supported-loads-actual-qa.mjs'),
    { profiles } = await import('./character-v2-loaded-contracts.mjs');
  const b = await fixture(),
    g = await new GLTFLoader().parseAsync(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      '',
    );
  const original = g.scene.getObjectsByProperty;
  validateSupportedProps(g.scene, profiles[id]);
  assert.equal(g.scene.getObjectsByProperty, original);
  assert(!Object.hasOwn(g.scene, 'getObjectsByProperty'));
  const extra = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  extra.name = 'unknownphysical';
  g.scene.add(extra);
  assert.throws(
    () => validateSupportedProps(g.scene, profiles[id]),
    /Undeclared physical mesh/,
  );
  g.scene.remove(extra);
  const bench = g.scene.getObjectByName('equipment_flat-bench'),
    hand = g.scene.getObjectByName('right_hand');
  hand.add(bench);
  assert.throws(
    () => validateSupportedProps(g.scene, profiles[id]),
    /not scene-root/,
  );
  g.scene.add(bench);
  bench.scale.x = 0.5;
  assert.throws(
    () => validateSupportedProps(g.scene, profiles[id]),
    /Rigid prop scale/,
  );
  assert.equal(g.scene.getObjectsByProperty, original);
  assert(!Object.hasOwn(g.scene, 'getObjectsByProperty'));
});
