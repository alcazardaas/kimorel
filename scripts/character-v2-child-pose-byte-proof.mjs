import { Buffer } from 'node:buffer';
/** Independent byte boundary from immutable native active fields, before loader normalization. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function skinLayout(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const size = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  const doc = JSON.parse(bytes.subarray(20, 20 + size));
  const start = 28 + size;
  assert.equal(bytes.readUInt32LE(24 + size), 0x004e4942);
  assert.equal(start + bytes.readUInt32LE(20 + size), bytes.length);
  const nodes = doc.nodes.filter((n) => n.skin !== undefined);
  assert.equal(nodes.length, 1);
  const primitives = doc.meshes[nodes[0].mesh].primitives;
  assert.equal(primitives.length, 1);
  const attrs = primitives[0].attributes;
  function layout(name, types, kind, width) {
    const a = doc.accessors[attrs[name]],
      v = doc.bufferViews[a.bufferView];
    assert(
      types.includes(a.componentType) &&
        a.type === kind &&
        !a.normalized &&
        !a.sparse,
    );
    assert.equal(v.buffer ?? 0, 0);
    const scalar = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    const stride = v.byteStride ?? scalar * width,
      offset = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    assert(
      stride >= scalar * width &&
        offset + (a.count - 1) * stride + scalar * width <=
          start + (v.byteOffset ?? 0) + v.byteLength,
    );
    return { ...a, offset, stride, scalar };
  }
  const positions = layout('POSITION', [5126], 'VEC3', 3),
    joints = layout('JOINTS_0', [5121, 5123], 'VEC4', 4),
    weights = layout('WEIGHTS_0', [5126], 'VEC4', 4);
  assert.equal(positions.count, 26939);
  assert.equal(joints.count, 26939);
  assert.equal(weights.count, 26939);
  return { positions, joints, weights };
}
export async function assertChildPoseByteBoundary(before, after) {
  assert.equal(before.length, after.length, 'Body patch length changed');
  const { positions, joints, weights } = skinLayout(before);
  const active = new Set();
  const original = JSON.parse(
    await readFile(
      'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
    ),
  );
  for (const r of original.records)
    if (r.active) active.add(r.position.join(','));
  for (const file of ['catalog-v2-groin-1', 'catalog-v2-basic-repair-1']) {
    const p = JSON.parse(
      await readFile(
        'pipeline/character-v2/' + file + '/native-weight-proof.json',
      ),
    );
    for (const r of p.records) active.add(r.position.join(','));
  }
  const allowed = new Uint8Array(before.length);
  let restored = 0;
  for (let i = 0; i < positions.count; i++) {
    const p = Array.from({ length: 3 }, (_, k) =>
      before.readFloatLE(positions.offset + i * positions.stride + k * 4),
    );
    if (!active.has(p.join(','))) continue;
    restored++;
    for (const [a, width] of [
      [joints, 4 * joints.scalar],
      [weights, 16],
    ])
      allowed.fill(1, a.offset + i * a.stride, a.offset + i * a.stride + width);
  }
  assert.equal(restored, 13308, 'Immutable active restoration field changed');
  const allowedBytes = allowed.reduce((s, n) => s + n, 0);
  assert.equal(allowedBytes, 266160);
  let changed = 0;
  const inactive = [];
  for (let i = 0; i < before.length; i++) {
    if (!allowed[i]) {
      assert.equal(
        after[i],
        before[i],
        'Non-target native byte changed at ' + i,
      );
      inactive.push(before[i]);
    } else if (after[i] !== before[i]) changed++;
  }
  return {
    positions: 26939,
    restoredVertices: restored,
    allowedBytes,
    changedBytes: changed,
    inactiveBytesSha256: sha(Buffer.from(inactive)),
    beforeSha256: sha(before),
    afterSha256: sha(after),
  };
}
