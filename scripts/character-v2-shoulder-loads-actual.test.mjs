import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { shoulderLoadsReport } from './character-v2-shoulder-loads-report-v2.mjs';
import {
  shoulderLoadsFolder,
  shoulderLoadByteProof,
  reference,
  shoulderLoadIds,
} from './character-v2-shoulder-loads-reference.mjs';
let exists = true;
try {
  await access(shoulderLoadsFolder + 'manifest.json');
} catch {
  exists = false;
}
test(
  'two actual shoulder load exports full source/raw/native/equipment/support121 gates',
  { skip: !exists },
  async () => {
    const r = await shoulderLoadsReport();
    assert.equal(r.results.length, 2);
    for (const x of r.results) {
      assert.equal(x.core.samples, 121);
      assert.equal(x.core.testedEdges, 78222);
      assert.deepEqual(x.failures, []);
    }
  },
);
test(
  'actual native patch boundary rejects nonweight bytes and raw weight corruption',
  { skip: !exists },
  async () => {
    await reference();
    for (const id of shoulderLoadIds) {
      const b = await readFile(shoulderLoadsFolder + id + '.glb');
      await shoulderLoadByteProof(id, b);
      const x = Buffer.from(b);
      x[20] ^= 1;
      await assert.rejects(shoulderLoadByteProof(id, x));
      const d = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))),
        start = 28 + b.readUInt32LE(12),
        n = d.nodes.find(
          (n) => n.skin !== undefined && d.skins[n.skin].joints.length === 50,
        ),
        p = d.meshes[n.mesh].primitives[0];
      for (const name of ['POSITION', 'NORMAL', 'WEIGHTS_0']) {
        const a = d.accessors[p.attributes[name]],
          v = d.bufferViews[a.bufferView],
          x = Buffer.from(b);
        x[start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)] ^= 1;
        await assert.rejects(shoulderLoadByteProof(id, x));
      }
    }
  },
);
