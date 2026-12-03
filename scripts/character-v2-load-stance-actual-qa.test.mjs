import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { Quaternion, Vector3 } from 'three';
import {
  standingLoadsFolder,
  validateStandingLoad,
  validateStandingLoadsBinding,
} from './character-v2-load-stance-qa.mjs';
import { validateActualLoadVolumes } from './character-v2-standing-loads-physical-qa.mjs';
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
const fixture = () =>
  readFile(standingLoadsFolder + 'dumbbell-front-raise.glb');
test('four corrected actual standing loads preserve pilot grip, true handedness and physical skin clearance', async () => {
  const m = await validateStandingLoadsBinding();
  assert.equal(m.selection.length, 4);
  for (const row of m.selection) {
    const b = await readFile(standingLoadsFolder + row.id + '.glb'),
      r = await validateStandingLoad(row.id, b),
      p = await validateActualLoadVolumes(row.id, b);
    assert.equal(r.core.samples, 121);
    assert.equal(r.core.testedEdges, 78222);
    assert.equal(p.samples, 121);
    assert(p.maximumActualHandGap < 0.008);
    assert.deepEqual(p.actualLoadNames, [
      'left_hand_dumbbell',
      'right_hand_dumbbell',
    ]);
  }
});
test('actual physical handle measurement rejects a displaced mesh, not just joint marker drift', async () => {
  const b = Buffer.from(await fixture()),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size));
  const channel = doc.animations[0].channels.find(
    (c) =>
      doc.nodes[c.target.node].name === 'right_hand_dumbbell' &&
      c.target.path === 'translation',
  );
  assert(channel);
  const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
    v = doc.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 12;
  for (let i = 0; i < a.count; i++) {
    const o = start + i * stride + 4;
    b.writeFloatLE(b.readFloatLE(o) + 0.1, o);
  }
  await assert.rejects(
    validateActualLoadVolumes('dumbbell-front-raise', b),
    /Actual physical hand\/handle/,
  );
});
test('single-sided exercise cannot substitute the opposite load identity', async () => {
  const b = editDocument(await fixture(), (doc) => {
    doc.nodes.find((n) => n.name === 'right_hand_dumbbell').name =
      'left_hand_dumbbell';
  });
  await assert.rejects(validateStandingLoad('dumbbell-front-raise', b));
});
test('actual loaded fingers cannot be silently opened instead of the declared pilot grip', async () => {
  const bytes = Buffer.from(await fixture()),
    size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size)),
    neutral = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    n = JSON.parse(neutral.subarray(20, 20 + neutral.readUInt32LE(12))),
    q = n.nodes.find((n) => n.name === 'right_index_1').rotation ?? [
      0, 0, 0, 1,
    ];
  const channel = doc.animations[0].channels.find(
    (c) =>
      doc.nodes[c.target.node].name === 'right_index_1' &&
      c.target.path === 'rotation',
  );
  assert(channel);
  const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
    v = doc.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 16;
  for (let i = 0; i < a.count; i++)
    q.forEach((value, k) =>
      bytes.writeFloatLE(value, start + i * stride + k * 4),
    );
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', bytes),
    /Pilot closed grip|whole-mesh 6x deformation/,
  );
});
test('physical load topology rejects reversed triangle winding', async () => {
  const b = Buffer.from(await fixture()),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size)),
    node = doc.nodes.find((n) => n.name === 'right_hand_dumbbell'),
    a = doc.accessors[doc.meshes[node.mesh].primitives[0].indices],
    v = doc.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const width = a.componentType === 5125 ? 4 : 2,
    read = (o) => (width === 4 ? b.readUInt32LE(o) : b.readUInt16LE(o)),
    write = (x, o) =>
      width === 4 ? b.writeUInt32LE(x, o) : b.writeUInt16LE(x, o),
    one = read(start),
    two = read(start + width);
  write(two, start);
  write(one, start + width);
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /Physical dumbbell geometry/,
  );
});
test('canonical source equipment cannot be replaced with a static load', async () => {
  const b = editDocument(await fixture(), (doc) => {
    doc.animations[0].channels = doc.animations[0].channels.filter(
      (c) => doc.nodes[c.target.node].name !== 'right_hand_dumbbell',
    );
  });
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /Independent load detached/,
  );
});
test('standing load rejects raw NaN skin before loader normalization', async () => {
  const b = Buffer.from(await fixture()),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size)),
    node = doc.nodes.find((n) => n.skin !== undefined),
    a = doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.WEIGHTS_0],
    v = doc.bufferViews[a.bufferView];
  b.writeFloatLE(NaN, 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0));
  await assert.rejects(validateStandingLoad('dumbbell-front-raise', b));
});

test('small digit-rest corruption fails the declared grip gate before deformation becomes severe', async () => {
  const b = Buffer.from(await fixture()),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size)),
    channel = doc.animations[0].channels.find(
      (c) =>
        doc.nodes[c.target.node].name === 'right_index_1' &&
        c.target.path === 'rotation',
    );
  const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
    v = doc.bufferViews[a.bufferView],
    start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 16,
    delta = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.001);
  for (let i = 0; i < a.count; i++) {
    const o = start + i * stride,
      q = new Quaternion(...[0, 1, 2, 3].map((k) => b.readFloatLE(o + k * 4)))
        .multiply(delta)
        .normalize();
    q.toArray().forEach((value, k) => b.writeFloatLE(value, o + k * 4));
  }
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /Pilot closed grip/,
  );
});
test('physical load cannot be replaced with invisible material', async () => {
  const b = editDocument(await fixture(), (doc) => {
    const node = doc.nodes.find((n) => n.name === 'right_hand_dumbbell'),
      m = doc.materials[doc.meshes[node.mesh].primitives[0].material];
    m.alphaMode = 'BLEND';
    m.pbrMetallicRoughness.baseColorFactor[3] = 0;
  });
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /Invisible physical load/,
  );
});

test('original source morph envelopes remain mandatory after plane correction', async () => {
  const b = Buffer.from(await fixture()),
    size = b.readUInt32LE(12),
    doc = JSON.parse(b.subarray(20, 20 + size));
  const channel = doc.animations[0].channels.find(
    (c) => c.target.path === 'weights',
  );
  assert(channel);
  const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
    v = doc.bufferViews[a.bufferView];
  const start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 4;
  for (let i = 0; i < a.count; i++) {
    const o = start + i * stride;
    b.writeFloatLE(b.readFloatLE(o) + 0.1, o);
  }
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /pose-derived morph envelope/,
  );
});
test('undeclared extra physical mesh cannot be hidden behind load filtering', async () => {
  const b = editDocument(await fixture(), (doc) => {
    const node = doc.nodes.find((n) => n.name === 'right_hand_dumbbell');
    doc.nodes.push({ ...node, name: 'unexpected_hidden_load' });
    doc.scenes[doc.scene ?? 0].nodes.push(doc.nodes.length - 1);
  });
  await assert.rejects(
    validateStandingLoad('dumbbell-front-raise', b),
    /Undeclared physical mesh/,
  );
});
test('animated shoulder stance and WORLD wrist orientation cannot silently revert', async () => {
  for (const name of ['left_upper_arm', 'left_hand']) {
    const b = Buffer.from(await fixture()),
      size = b.readUInt32LE(12),
      doc = JSON.parse(b.subarray(20, 20 + size));
    const channel = doc.animations[0].channels.find(
      (c) =>
        doc.nodes[c.target.node].name === name && c.target.path === 'rotation',
    );
    assert(channel);
    const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
      v = doc.bufferViews[a.bufferView],
      start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride = v.byteStride ?? 16;
    const delta = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.05);
    for (let i = 0; i < a.count; i++) {
      const o = start + i * stride,
        q = new Quaternion(...[0, 1, 2, 3].map((k) => b.readFloatLE(o + k * 4)))
          .multiply(delta)
          .normalize();
      q.toArray().forEach((value, k) => b.writeFloatLE(value, o + k * 4));
    }
    await assert.rejects(
      validateStandingLoad('dumbbell-front-raise', b),
      /canonical|source|rotation|deformation/,
    );
  }
});
