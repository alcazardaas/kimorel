import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import {
  finalSupportFolder,
  validateFinalSupportBinding,
} from './character-v2-final-supports-qa.mjs';
import { validateActualFinalSupport } from './character-v2-final-supports-actual-qa.mjs';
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

const binding = await validateFinalSupportBinding();
const fixture = (id) => readFile(finalSupportFolder + id + '.glb');
const check = (id, b) =>
  validateActualFinalSupport(
    id,
    b,
    binding.manifest.contactCorrections[id].rootY,
  );
test('four actual hanging exports preserve fixed grips, real frames and canonical hold versus rep', async () => {
  assert.equal(binding.manifest.selection.length, 4);
  for (const row of binding.manifest.selection) {
    const r = await check(row.id, await fixture(row.id));
    assert.equal(r.status, 'actual-engineering-pass');
    assert.equal(r.core.samples, 121);
    assert.equal(r.core.testedEdges, 78222);
    assert(r.maximumGripDrift <= 0.002);
    assert(r.maximumPalmGap <= 0.035);
    if (row.id === 'dead-hang') assert(r.core.movementMeters < 1e-6);
  }
});
test('canonical hold metadata omission is the only successor physical checker change', async () => {
  const old = await readFile(
      'scripts/character-v2-final-supports-qa.mjs',
      'utf8',
    ),
    next = await readFile(
      'scripts/character-v2-final-supports-actual-qa.mjs',
      'utf8',
    );
  const compact = (s) => s.replace(/\s/g, '');
  const a = compact(
    old.slice(
      old.indexOf('export async function validateFinalSupport('),
      old.indexOf('export async function validateFinalSupportBinding'),
    ),
  )
    .replace('validateFinalSupport(', 'validateActualFinalSupport(')
    .replace(
      'profile:{},',
      "profile:{},clip:profiles[id].clip??'rep',kind:profiles[id].kind??'repetition',",
    );
  const b = compact(
    next.slice(
      next.indexOf('export async function validateActualFinalSupport('),
      next.indexOf('if (\n  process.argv[1]'),
    ),
  );
  assert.equal(b, a);
});
test('dead-hang cannot be silently exported as a rep', async () => {
  const id = 'dead-hang',
    b = editDocument(await fixture(id), (d) => {
      d.animations[0].name = 'rep';
    });
  await assert.rejects(check(id, b), /Expected declared exercise clip/);
});
test('pull-up cannot masquerade as a static hold', async () => {
  const id = 'pull-up',
    b = editDocument(await fixture(id), (d) => {
      d.animations[0].name = 'hold';
    });
  await assert.rejects(check(id, b), /Expected declared exercise clip/);
});
test('actual physical frame cannot move with the body', async () => {
  const id = 'inverted-row',
    b = editDocument(await fixture(id), (d) => {
      const n = d.nodes.find((n) => n.name === 'equipment_low-frame');
      n.translation ??= [0, 0, 0];
      n.translation[1] += 0.01;
    });
  await assert.rejects(check(id, b), /Fixed physical frame moved/);
});
test('actual hanging support cannot be missing', async () => {
  const id = 'dead-hang',
    b = editDocument(await fixture(id), (d) => {
      d.nodes.find((n) => n.name === 'equipment_hanging-frame').name =
        'missing-frame';
    });
  await assert.rejects(check(id, b), /Missing physical frame/);
});
test('support marker must have the true anatomical hand parent', async () => {
  const id = 'dead-hang',
    b = editDocument(await fixture(id), (d) => {
      const index = d.nodes.findIndex(
          (n) => n.name === 'left_hand_support_grip',
        ),
        left = d.nodes.find((n) => n.name === 'left_hand'),
        right = d.nodes.find((n) => n.name === 'right_hand');
      left.children = left.children.filter((i) => i !== index);
      (right.children ??= []).push(index);
    });
  await assert.rejects(check(id, b), /Missing real bone-parent support marker/);
});
test('animated support palm local frame cannot drift', async () => {
  const id = 'pull-up',
    b = shiftTrack(await fixture(id), 'left_hand_support_grip', 1, 0.003);
  await assert.rejects(check(id, b), /Support palm rest-basis offset changed/);
});
test('physical frame cannot be made invisible', async () => {
  const id = 'dead-hang',
    b = editDocument(await fixture(id), (d) => {
      const n = d.nodes.find((n) => n.name === 'equipment_hanging-frame'),
        primitive = d.meshes[n.mesh].primitives[0];
      d.materials ??= [];
      primitive.material = d.materials.length;
      d.materials.push({
        alphaMode: 'BLEND',
        pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 0] },
      });
    });
  await assert.rejects(check(id, b), /Invisible physical frame/);
});
test('raw NaN body weights reject before loader normalization', async () => {
  const id = 'dead-hang',
    b = Buffer.from(await fixture(id)),
    size = b.readUInt32LE(12),
    d = JSON.parse(b.subarray(20, 20 + size)),
    n = d.nodes.find((n) => n.skin !== undefined),
    a = d.accessors[d.meshes[n.mesh].primitives[0].attributes.WEIGHTS_0],
    v = d.bufferViews[a.bufferView];
  b.writeFloatLE(NaN, 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0));
  await assert.rejects(check(id, b));
});

test('physical frame provenance metadata cannot be dropped', async () => {
  const id = 'dead-hang',
    b = editDocument(await fixture(id), (d) => {
      delete d.nodes.find((n) => n.name === 'equipment_hanging-frame').extras
        .kimorelRigidEquipment;
    });
  await assert.rejects(check(id, b));
});
test('actual physical frame cannot reverse canonical triangle winding', async () => {
  const id = 'inverted-row',
    b = Buffer.from(await fixture(id)),
    size = b.readUInt32LE(12),
    d = JSON.parse(b.subarray(20, 20 + size)),
    n = d.nodes.find((n) => n.name === 'equipment_low-frame'),
    a = d.accessors[d.meshes[n.mesh].primitives[0].indices],
    v = d.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    width = a.componentType === 5125 ? 4 : 2,
    read = (o) => (width === 4 ? b.readUInt32LE(o) : b.readUInt16LE(o)),
    write = (x, o) =>
      width === 4 ? b.writeUInt32LE(x, o) : b.writeUInt16LE(x, o),
    one = read(start),
    two = read(start + width);
  write(two, start);
  write(one, start + width);
  await assert.rejects(check(id, b), /Physical frame oriented geometry/);
});
