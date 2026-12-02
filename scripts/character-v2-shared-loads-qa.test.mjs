import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  sharedFolder,
  validateSharedBinding,
} from './character-v2-shared-loads-qa.mjs';
import { validateActualSharedLoad as validateSharedLoad } from './character-v2-shared-loads-structure.mjs';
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

const binding = await validateSharedBinding();
const fixture = (id) => readFile(sharedFolder + id + '.glb');
const check = (id, bytes) =>
  validateSharedLoad(id, bytes, binding.manifest.contactCorrections[id].rootY);
function shiftTrack(bytes, name, axis, delta) {
  const b = Buffer.from(bytes),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size));
  const channel = doc.animations[0].channels.find(
    (c) =>
      doc.nodes[c.target.node].name === name && c.target.path === 'translation',
  );
  assert(channel, 'Expected animated translation: ' + name);
  const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
    v = doc.bufferViews[a.bufferView];
  const start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 12;
  for (let i = 0; i < a.count; i++) {
    const o = start + i * stride + axis * 4;
    b.writeFloatLE(b.readFloatLE(o) + delta, o);
  }
  return b;
}
test('five actual shared loads preserve raw skin, full source motion and real physical contacts', async () => {
  assert.equal(binding.manifest.selection.length, 5);
  for (const row of binding.manifest.selection) {
    const r = await check(row.id, await fixture(row.id));
    assert.equal(r.status, 'actual-engineering-pass');
    assert.equal(r.core.samples, 121);
    assert.equal(r.core.testedEdges, 78222);
    assert(r.maximumGripDrift <= 0.005);
    assert(r.maximumHandGap < 0.008);
    assert.deepEqual(r.failures, []);
  }
});
test('shared bar cannot be substituted with a hand-parented load', async () => {
  const id = 'barbell-front-squat',
    b = editDocument(await fixture(id), (d) => {
      const i = d.nodes.findIndex((n) => n.name === 'barbell'),
        hand = d.nodes.find((n) => n.name === 'left_hand');
      d.scenes.forEach((s) => (s.nodes = s.nodes.filter((n) => n !== i)));
      (hand.children ??= []).push(i);
    });
  await assert.rejects(check(id, b), /Shared load is not independent root/);
});
test('front-rack marker cannot silently use default bar spacing', async () => {
  const id = 'barbell-front-squat',
    b = editDocument(await fixture(id), (d) => {
      d.nodes.find((n) => n.name === 'left_bar_grip').translation[0] = 0.33;
    });
  await assert.rejects(check(id, b), /Shared load grip spacing/);
});
test('animated palm marker must preserve the true neutral hand rest basis', async () => {
  const id = 'barbell-bent-over-row',
    b = shiftTrack(await fixture(id), 'left_hand_bar_grip', 0, 0.01);
  await assert.rejects(check(id, b), /Palm marker rest-basis/);
});
test('actual landmine root cannot move away from its fixed world pivot', async () => {
  const id = 'landmine-press',
    b = shiftTrack(await fixture(id), 'landmine', 0, 0.01);
  await assert.rejects(check(id, b), /Fixed landmine pivot/);
});
test('actual landmine anchor must retain the canonical rigid support transform', async () => {
  const id = 'landmine-row',
    b = editDocument(await fixture(id), (d) => {
      d.nodes.find(
        (n) => n.name === 'equipment_landmine-anchor',
      ).translation[1] += 0.01;
    });
  await assert.rejects(check(id, b), /Source rigid support transform/);
});
test('actual corrected deadlift cannot omit its declared source root correction', async () => {
  const id = 'barbell-conventional-deadlift';
  await assert.rejects(validateSharedLoad(id, await fixture(id), 0));
});
test('shared physical bar cannot be hidden behind transparent material', async () => {
  const id = 'barbell-front-squat',
    b = editDocument(await fixture(id), (d) => {
      const n = d.nodes.find((n) => n.name === 'barbell'),
        m = d.materials[d.meshes[n.mesh].primitives[0].material];
      m.alphaMode = 'BLEND';
      m.pbrMetallicRoughness.baseColorFactor[3] = 0;
    });
  await assert.rejects(check(id, b), /Invisible physical/);
});
test('shared load raw NaN skin rejects before loader normalization', async () => {
  const id = 'barbell-bent-over-row',
    b = Buffer.from(await fixture(id)),
    size = b.readUInt32LE(12),
    d = JSON.parse(b.subarray(20, 20 + size));
  const n = d.nodes.find((n) => n.skin !== undefined),
    a = d.accessors[d.meshes[n.mesh].primitives[0].attributes.WEIGHTS_0],
    v = d.bufferViews[a.bufferView];
  b.writeFloatLE(NaN, 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0));
  await assert.rejects(check(id, b));
});

test('shared physical shaft triangles cannot reverse their canonical winding', async () => {
  const id = 'barbell-front-squat',
    bytes = Buffer.from(await fixture(id)),
    size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size)),
    node = doc.nodes.find((n) => n.name === 'barbell'),
    a = doc.accessors[doc.meshes[node.mesh].primitives[0].indices],
    v = doc.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    width = a.componentType === 5125 ? 4 : 2,
    read = (o) => (width === 4 ? bytes.readUInt32LE(o) : bytes.readUInt16LE(o)),
    write = (value, o) =>
      width === 4
        ? bytes.writeUInt32LE(value, o)
        : bytes.writeUInt16LE(value, o),
    first = read(start),
    second = read(start + width);
  write(second, start);
  write(first, start + width);
  await assert.rejects(check(id, bytes), /Physical oriented geometry/);
});
