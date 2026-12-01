import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  supportFolder,
  validateSupportBinding,
  validateSupportExercise,
} from './character-v2-support-mobility-qa.mjs';
function editDocument(bytes, edit) {
  const size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size));
  edit(doc);
  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const binary = bytes.subarray(28 + size),
    header = Buffer.alloc(28);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + binary.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  header.writeUInt32LE(binary.length, 20);
  header.writeUInt32LE(0x004e4942, 24);
  return Buffer.concat([
    header.subarray(0, 20),
    json,
    header.subarray(20),
    binary,
  ]);
}
const fixture = () => readFile(supportFolder + 'bulgarian-split-squat.glb');
test('eight actual physical-support exports retain real props, source phases and raw skin', async () => {
  const m = await validateSupportBinding();
  assert.equal(m.selection.length, 8);
  for (const row of m.selection) {
    const r = await validateSupportExercise(
      row.id,
      await readFile(supportFolder + row.id + '.glb'),
    );
    assert.equal(r.core.samples, 121);
    assert.equal(r.core.testedEdges, 78222);
    assert.equal(r.failures.length, 0);
    assert(r.maximumPropPenetration <= 0.015);
    assert(r.maximumGroundPlanarDrift <= 0.008);
    if (row.kind === 'hold') assert(r.core.movementMeters < 2e-5);
  }
});
test('actual support rejects translated physical bench', async () => {
  const bytes = editDocument(await fixture(), (doc) => {
    doc.nodes.find((n) => n.name === 'equipment_bench').translation[1] += 0.02;
  });
  await assert.rejects(
    validateSupportExercise('bulgarian-split-squat', bytes),
    /Rigid prop transform/,
  );
});
test('actual support rejects missing physical bench', async () => {
  const bytes = editDocument(await fixture(), (doc) => {
    const i = doc.nodes.findIndex((n) => n.name === 'equipment_bench');
    doc.scenes[doc.scene ?? 0].nodes = doc.scenes[doc.scene ?? 0].nodes.filter(
      (n) => n !== i,
    );
  });
  await assert.rejects(
    validateSupportExercise('bulgarian-split-squat', bytes),
    /Missing/,
  );
});
test('actual support rejects missing rigid identity metadata', async () => {
  const bytes = editDocument(await fixture(), (doc) => {
    delete doc.nodes.find((n) => n.name === 'equipment_bench').extras
      .kimorelRigidEquipment;
  });
  await assert.rejects(
    validateSupportExercise('bulgarian-split-squat', bytes),
    /metadata/,
  );
});
test('actual seat motion rejects shifted endpoint choreography', async () => {
  const bytes = Buffer.from(await readFile(supportFolder + 'sit-to-stand.glb')),
    size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size));
  const channel = doc.animations[0].channels.find(
    (c) =>
      doc.nodes[c.target.node].name === 'pelvis' &&
      c.target.path === 'translation',
  );
  assert(channel);
  const sampler = doc.animations[0].samplers[channel.sampler],
    accessor = doc.accessors[sampler.output],
    view = doc.bufferViews[accessor.bufferView],
    start = 28 + size + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
    stride = view.byteStride ?? 12;
  assert.equal(accessor.type, 'VEC3');
  const original = Buffer.from(bytes);
  for (let f = 0; f < accessor.count; f++)
    original.copy(
      bytes,
      start + f * stride,
      start + ((f + 60) % 120) * stride,
      start + ((f + 60) % 120) * stride + 12,
    );
  await assert.rejects(
    validateSupportExercise('sit-to-stand', bytes),
    /canonical trajectory\/rest basis/,
  );
});
test('actual support rejects raw NaN skin before loader normalization', async () => {
  const bytes = Buffer.from(await fixture()),
    size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size));
  const node = doc.nodes.find((n) => n.skin !== undefined),
    primitive = doc.meshes[node.mesh].primitives[0],
    a = doc.accessors[primitive.attributes.WEIGHTS_0],
    v = doc.bufferViews[a.bufferView];
  bytes.writeFloatLE(
    NaN,
    28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
  );
  await assert.rejects(validateSupportExercise('bulgarian-split-squat', bytes));
});
