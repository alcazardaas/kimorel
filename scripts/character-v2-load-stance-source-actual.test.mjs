import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { proveActualStanceSource } from './character-v2-load-stance-source-actual.mjs';
const id = 'dumbbell-front-raise';
test('all actual corrected poses preserve original segment lengths, hand orientation, envelopes and angular amount', async () => {
  const report = await proveActualStanceSource();
  assert.equal(report.reports.length, 4);
  assert(
    report.reports.every(
      (r) =>
        r.samples === 121 &&
        r.maximumOriginalSegmentLengthErrorMeters < 2e-5 &&
        r.maximumOriginalMorphError < 2e-5,
    ),
  );
});
test('actual canonical supplement rejects animated segment length and original morph corruption', async () => {
  for (const path of ['translation', 'weights']) {
    const bytes = Buffer.from(
      await readFile(
        'pipeline/character-v2/catalog-v2-load-stance-1/' + id + '.glb',
      ),
    );
    const size = bytes.readUInt32LE(12),
      doc = JSON.parse(bytes.subarray(20, 20 + size));
    const channel = doc.animations[0].channels.find(
      (c) =>
        c.target.path === path &&
        (path === 'weights' ||
          doc.nodes[c.target.node].name === 'left_forearm'),
    );
    assert(channel);
    const a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
      v = doc.bufferViews[a.bufferView],
      start = 28 + size + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride = v.byteStride ?? (path === 'weights' ? 4 : 12);
    for (let i = 0; i < a.count; i++) {
      const o = start + i * stride;
      bytes.writeFloatLE(bytes.readFloatLE(o) + 0.1, o);
    }
    await assert.rejects(
      proveActualStanceSource({ [id]: bytes }),
      /maximumDeclaredJointErrorMeters|maximumOriginalMorphError|maximumOriginalSegmentLengthErrorMeters/,
    );
  }
});
