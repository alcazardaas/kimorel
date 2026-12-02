import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { Vector3 } from 'three';
import {
  bandIds,
  palmFamily,
  bandHands,
  intervalForGrip,
} from './character-v2-band-preflight.mjs';
import {
  bandRaw,
  bodyProjection,
  assertBodyOnlyBytePatch,
} from './character-v2-band-raw-qa.mjs';
const hash = (b) => createHash('sha256').update(b).digest('hex');
async function fixture() {
  const body = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    size = body.readUInt32LE(12),
    doc = JSON.parse(body.subarray(20, 20 + size));
  const binary = body.subarray(28 + size),
    extension = Buffer.alloc(64),
    joint = doc.nodes.length;
  doc.nodes.push({ name: 'band_endpoint_0' }, { name: 'band_endpoint_1' });
  const add = (offset, length, componentType, type, count) => {
    const bufferView = doc.bufferViews.length;
    doc.bufferViews.push({
      buffer: 0,
      byteOffset: binary.length + offset,
      byteLength: length,
    });
    const index = doc.accessors.length;
    doc.accessors.push({ bufferView, componentType, type, count });
    return index;
  };
  const attributes = {
    POSITION: add(0, 24, 5126, 'VEC3', 2),
    JOINTS_0: add(24, 8, 5121, 'VEC4', 2),
    WEIGHTS_0: add(32, 32, 5126, 'VEC4', 2),
  };
  extension.writeFloatLE(1, 12);
  extension.writeUInt8(1, 25);
  extension.writeUInt8(1, 29);
  extension.writeFloatLE(1, 32);
  extension.writeFloatLE(1, 52);
  const mesh = doc.meshes.length,
    skin = doc.skins.length;
  doc.meshes.push({ primitives: [{ attributes }] });
  doc.skins.push({ joints: [joint, joint + 1] });
  doc.nodes.push({ name: 'elastic_band', mesh, skin });
  doc.buffers[0].byteLength = binary.length + extension.length;
  return { doc, binary: Buffer.concat([binary, extension]) };
}
function encode(doc, binary) {
  let raw = Buffer.from(JSON.stringify(doc));
  raw = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)]);
  const bytes = Buffer.alloc(28 + raw.length + binary.length);
  bytes.writeUInt32LE(0x46546c67, 0);
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(raw.length, 12);
  bytes.writeUInt32LE(0x4e4f534a, 16);
  raw.copy(bytes, 20);
  bytes.writeUInt32LE(binary.length, 20 + raw.length);
  bytes.writeUInt32LE(0x004e4942, 24 + raw.length);
  binary.copy(bytes, 28 + raw.length);
  return bytes;
}
test('13 IDs retain distinct six-palm and seven pending attachment contracts', () => {
  assert.equal(bandIds.length, 13);
  assert.equal(palmFamily.length, 6);
  assert.deepEqual(bandHands('band-row'), ['right']);
  assert.deepEqual(bandHands('band-pull-apart'), ['left', 'right']);
  assert.deepEqual(bandHands('band-pallof-press'), ['left', 'right']);
  assert.deepEqual(bandHands('band-ankle-dorsiflexion'), []);
});
test('fixed 2mm sphere interval does not move original endpoints', () => {
  const bound = intervalForGrip(new Vector3(0, -0.008360867388546467, 0));
  assert(Math.abs(bound.lower - 0.006360867388546467) < 1e-15);
  assert(Math.abs(bound.upper - 0.010360867388546467) < 1e-15);
  assert.equal(intervalForGrip(new Vector3(0.003, 0, 0)).lower, Infinity);
});
test('raw dual skin gate and readonly body projection preserve native binary', async () => {
  const { doc, binary } = await fixture(),
    bytes = encode(doc, binary),
    raw = bandRaw(bytes),
    projected = bodyProjection(bytes),
    size = projected.readUInt32LE(12);
  assert.equal(raw.doc.skins[raw.body.skin].joints.length, 50);
  assert.equal(raw.doc.skins[raw.band.skin].joints.length, 2);
  assert.deepEqual(projected.subarray(28 + size), binary);
  assert.equal(JSON.parse(projected.subarray(20, 20 + size)).skins.length, 1);
  const after = Buffer.from(bytes),
    layout = raw.layout(raw.body, 'WEIGHTS_0');
  after.writeFloatLE(0.5, layout.offset);
  const mask = new Uint8Array(bytes.length);
  for (const key of ['JOINTS_0', 'WEIGHTS_0']) {
    const a = raw.layout(raw.body, key);
    mask.fill(1, a.offset, a.offset + a.width * a.scalar);
  }
  const report = {
    beforeSha256: hash(bytes),
    afterSha256: hash(after),
    restoredVertexIndices: [0],
    restoredVertices: 1,
    allowedByteCount: mask.reduce((a, b) => a + b, 0),
    nonTargetBytesSha256: hash(bytes.filter((_, i) => !mask[i])),
  };
  assertBodyOnlyBytePatch(bytes, after, report);
  const wrong = Buffer.from(bytes);
  wrong[wrong.length - 1] ^= 1;
  assert.throws(
    () =>
      assertBodyOnlyBytePatch(bytes, wrong, {
        ...report,
        afterSha256: hash(wrong),
      }),
    /Non-body byte/,
  );
});
test('raw corruption and wrong endpoint identity fail before loader normalization', async () => {
  const { doc, binary } = await fixture();
  const wrong = Buffer.from(binary);
  wrong.writeFloatLE(NaN, wrong.length - 32);
  assert.throws(() => bandRaw(encode(doc, wrong)), /raw independent band skin/);
  doc.nodes.find((n) => n.name === 'band_endpoint_1').name = 'wrong_endpoint';
  assert.throws(() => bandRaw(encode(doc, binary)), /band_endpoint_1/);
});

test('retained first native export has two semantic skins and exact independent band deformation', async () => {
  const { AnimationMixer, LoopOnce } = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const load = async (file) => {
    const b = await readFile(file);
    return new GLTFLoader().parseAsync(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      '',
    );
  };
  const actual = await load(
      'pipeline/character-v2/catalog-v2-bands-1/band-chest-press-native-before-patch.glb',
    ),
    source = await load('assets/exercises/band-chest-press.glb');
  const bands = [actual, source].map((g) =>
    g.scene.getObjectByName('elastic_band'),
  );
  assert.equal(
    actual.scene.getObjectsByProperty('isSkinnedMesh', true).length,
    2,
  );
  assert.equal(
    actual.scene.getObjectByName('connected-deformation-draft').skeleton.bones
      .length,
    50,
  );
  assert.deepEqual(
    bands[0].skeleton.bones.map((b) => b.name),
    ['band_endpoint_0', 'band_endpoint_1'],
  );
  const clocks = [actual, source].map((g) => {
    const m = new AnimationMixer(g.scene),
      a = m.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    return { m, a };
  });
  const sourcePositions = bands[1].geometry.attributes.position;
  const map = Array.from({ length: 72 }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(
      bands[0].geometry.attributes.position,
      i,
    );
    const index = Array.from({ length: 72 }, (_, j) => j).find(
      (j) =>
        p.distanceTo(new Vector3().fromBufferAttribute(sourcePositions, j)) <
        1e-6,
    );
    assert(index !== undefined);
    return index;
  });
  let maximum = 0;
  for (let f = 0; f <= 120; f++) {
    for (let i = 0; i < 2; i++) {
      clocks[i].a.enabled = true;
      clocks[i].a.paused = false;
      clocks[i].m.setTime(f / 30);
      [actual, source][i].scene.updateMatrixWorld(true);
      bands[i].skeleton.update();
    }
    for (let i = 0; i < 72; i++)
      maximum = Math.max(
        maximum,
        bands[0]
          .getVertexPosition(i, new Vector3())
          .applyMatrix4(bands[0].matrixWorld)
          .distanceTo(
            bands[1]
              .getVertexPosition(map[i], new Vector3())
              .applyMatrix4(bands[1].matrixWorld),
          ),
      );
  }
  for (let i = 0; i < 2; i++) {
    clocks[i].m.stopAllAction();
    clocks[i].m.uncacheRoot([actual, source][i].scene);
  }
  assert(
    maximum < 0.0001,
    'Native band rest/animated bind must match canonical tube',
  );
});
