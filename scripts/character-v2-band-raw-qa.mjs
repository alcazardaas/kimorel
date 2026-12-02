/** Independent raw multi-skin binding and pre/post byte preservation gate. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
const hash = (b) => createHash('sha256').update(b).digest('hex');
export function bandRaw(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const size = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  const doc = JSON.parse(bytes.subarray(20, 20 + size)),
    start = 28 + size;
  assert.equal(bytes.readUInt32LE(24 + size), 0x004e4942);
  assert.equal(start + bytes.readUInt32LE(20 + size), bytes.length);
  const nodes = doc.nodes.filter(
    (n) => n.name === 'connected-deformation-draft',
  );
  assert.equal(nodes.length, 1);
  const body = nodes[0];
  assert.equal(doc.skins[body.skin].joints.length, 50);
  const skinned = doc.nodes.filter((n) => n.skin !== undefined);
  assert.equal(skinned.length, 2);
  const band = skinned.find((n) => n !== body);
  assert.equal(band.name, 'elastic_band');
  const skin = doc.skins[band.skin];
  assert.equal(skin.joints.length, 2);
  assert.deepEqual(
    skin.joints.map((i) => doc.nodes[i].name),
    ['band_endpoint_0', 'band_endpoint_1'],
  );
  const layout = (node, key) => {
    const primitives = doc.meshes[node.mesh].primitives;
    assert.equal(primitives.length, 1);
    const a = doc.accessors[primitives[0].attributes[key]],
      v = doc.bufferViews[a.bufferView];
    assert(!a.sparse && !a.normalized && v.buffer === 0);
    const scalar = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    assert(scalar);
    const width = { VEC3: 3, VEC4: 4 }[a.type];
    assert(width);
    const stride = v.byteStride ?? scalar * width,
      offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    assert(
      offset + (a.count - 1) * stride + width * scalar <=
        start + (v.byteOffset ?? 0) + v.byteLength,
    );
    return { ...a, stride, offset, scalar, width };
  };
  for (const key of ['JOINTS_0', 'WEIGHTS_0']) {
    const a = layout(band, key);
    assert.equal(a.type, 'VEC4');
    assert(
      key === 'WEIGHTS_0'
        ? a.componentType === 5126
        : [5121, 5123].includes(a.componentType),
    );
    for (let i = 0; i < a.count; i++) {
      let total = 0;
      for (let j = 0; j < 4; j++) {
        const offset = a.offset + i * a.stride + j * a.scalar;
        const value =
          a.componentType === 5126
            ? bytes.readFloatLE(offset)
            : a.scalar === 2
              ? bytes.readUInt16LE(offset)
              : bytes.readUInt8(offset);
        assert(
          Number.isFinite(value) &&
            value >= 0 &&
            (key === 'JOINTS_0' ? value < 2 : value <= 1),
          'Invalid raw independent band skin',
        );
        total += value;
      }
      if (key === 'WEIGHTS_0')
        assert(Math.abs(total - 1) < 2e-7, 'Unnormalized raw band weights');
    }
  }
  return { doc, start, body, band, layout };
}
export function bodyProjection(bytes) {
  const { doc, start, body } = bandRaw(bytes),
    mesh = doc.meshes[body.mesh],
    skin = doc.skins[body.skin];
  for (const node of doc.nodes)
    if (node !== body) {
      delete node.skin;
      delete node.mesh;
    }
  body.skin = 0;
  body.mesh = 0;
  doc.skins = [skin];
  doc.meshes = [mesh];
  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const binary = bytes.subarray(start),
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
export function assertBodyOnlyBytePatch(before, after, report) {
  const a = bandRaw(before),
    b = bandRaw(after);
  assert.equal(before.length, after.length);
  assert.equal(
    before.subarray(0, a.start).equals(after.subarray(0, b.start)),
    true,
    'JSON/header changed during patch',
  );
  const allowed = new Uint8Array(before.length),
    indices = report.restoredVertexIndices;
  assert(
    Array.isArray(indices) && new Set(indices).size === indices.length,
    'Invalid active body declaration',
  );
  assert.equal(indices.length, report.restoredVertices);
  for (const name of ['JOINTS_0', 'WEIGHTS_0']) {
    const x = a.layout(a.body, name);
    for (const i of indices) {
      assert(
        Number.isInteger(i) && i >= 0 && i < x.count,
        'Invalid active body vertex',
      );
      allowed.fill(
        1,
        x.offset + i * x.stride,
        x.offset + i * x.stride + x.width * x.scalar,
      );
    }
  }
  assert.equal(
    allowed.reduce((a, b) => a + b, 0),
    report.allowedByteCount,
  );
  const outside = [];
  for (let i = 0; i < before.length; i++)
    if (!allowed[i]) {
      assert.equal(before[i], after[i], 'Non-body byte changed at ' + i);
      outside.push(before[i]);
    }
  assert.equal(
    hash(Buffer.from(outside)),
    report.nonTargetBytesSha256,
    'Inactive/non-body preservation declaration mismatch',
  );
  assert.equal(hash(before), report.beforeSha256);
  assert.equal(hash(after), report.afterSha256);
  return {
    beforeSha256: hash(before),
    afterSha256: hash(after),
    allNonBodyBytesSha256: hash(Buffer.from(outside)),
  };
}
