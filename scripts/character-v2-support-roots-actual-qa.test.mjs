import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  supportRootFolder,
  validateSupportRootExercise,
  validateSupportRootBinding,
} from './character-v2-support-root-qa.mjs';
import { validateSupportRootTrajectories } from './character-v2-support-roots-actual-qa.mjs';
const ids = ['seated-knee-extension', 'step-up'],
  fixture = (id) => readFile(supportRootFolder + id + '.glb'),
  parse = (b) => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
function editDocument(bytes, edit) {
  const d = parse(bytes);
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
function changeTrack(bytes, name, path, change) {
  const b = Buffer.from(bytes),
    d = parse(b),
    c = d.animations[0].channels.find(
      (c) => d.nodes[c.target.node].name === name && c.target.path === path,
    );
  assert(c);
  const a = d.accessors[d.animations[0].samplers[c.sampler].output],
    v = d.bufferViews[a.bufferView],
    width = path === 'weights' ? 1 : path === 'rotation' ? 4 : 3,
    start = 28 + b.readUInt32LE(12) + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? width * 4;
  for (let i = 0; i < a.count; i++) change(b, start + i * stride, i);
  return b;
}
test('both actual support corrections retain complete physical/source proof and original morph/IK trajectories', async () => {
  const m = await validateSupportRootBinding();
  assert.deepEqual(m.selection.map((r) => r.id).sort(), ids);
  for (const id of ids) {
    const b = await fixture(id),
      r = await validateSupportRootExercise(id, b),
      s = await validateSupportRootTrajectories(id, b);
    assert.equal(r.samples, 121);
    assert.equal(r.edges, 78222);
    assert.equal(r.core.samples, 121);
    assert.equal(r.core.testedEdges, 78222);
    assert(r.maximumPropPenetration <= 0.015);
    assert.equal(s.samples, 121);
  }
});
test('actual missing root lift and moved fixed right foot are independently rejected', async () => {
  const b = await fixture(ids[0]);
  await assert.rejects(
    validateSupportRootTrajectories(
      ids[0],
      changeTrack(b, 'pelvis', 'translation', (b, o) =>
        b.writeFloatLE(b.readFloatLE(o + 4) - 0.010905474857233378, o + 4),
      ),
    ),
    /Declared source/,
  );
  await assert.rejects(
    validateSupportRootTrajectories(
      ids[0],
      changeTrack(b, 'right_foot', 'translation', (b, o) =>
        b.writeFloatLE(b.readFloatLE(o + 4) + 0.02, o + 4),
      ),
    ),
    /Declared source|Stationary/,
  );
});
test('dynamic step-up left/right source trajectories cannot be exchanged', async () => {
  const b = editDocument(await fixture(ids[1]), (d) => {
    const left = d.nodes.findIndex((n) => n.name === 'left_thigh'),
      right = d.nodes.findIndex((n) => n.name === 'right_thigh');
    for (const c of d.animations[0].channels)
      if (c.target.node === left) c.target.node = right;
      else if (c.target.node === right) c.target.node = left;
  });
  await assert.rejects(
    validateSupportRootTrajectories(ids[1], b),
    /Declared source/,
  );
});
test('original morph envelopes cannot be silently frozen despite a declared IK transform', async () => {
  const b = await fixture(ids[1]),
    d = parse(b),
    node = d.nodes.find((n) => n.skin !== undefined);
  assert(node);
  const changed = changeTrack(b, node.name, 'weights', (b, o) =>
    b.writeFloatLE(0, o),
  );
  await assert.rejects(
    validateSupportRootTrajectories(ids[1], changed),
    /Original source morph/,
  );
});
test('actual finite support translation, opacity and unknown mesh are rejected', async () => {
  for (const id of ids) {
    const b = await fixture(id);
    await assert.rejects(
      validateSupportRootExercise(
        id,
        editDocument(b, (d) => {
          const n = d.nodes.find((n) => n.extras?.kimorelRigidEquipment);
          n.translation[1] += 0.02;
        }),
      ),
      /Rigid prop transform/,
    );
    await assert.rejects(
      validateSupportRootExercise(
        id,
        editDocument(b, (d) => {
          const n = d.nodes.find((n) => n.extras?.kimorelRigidEquipment),
            p = d.meshes[n.mesh].primitives[0];
          d.materials ??= [];
          p.material = d.materials.length;
          d.materials.push({
            alphaMode: 'BLEND',
            pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0] },
          });
        }),
      ),
      /Invisible physical support/,
    );
    await assert.rejects(
      validateSupportRootExercise(
        id,
        editDocument(b, (d) => {
          const n = d.nodes.find((n) => n.extras?.kimorelRigidEquipment);
          d.nodes.push({ ...n, name: 'unknown-support', extras: {} });
          d.scenes[0].nodes.push(d.nodes.length - 1);
        }),
      ),
      /Undeclared physical mesh/,
    );
  }
});
