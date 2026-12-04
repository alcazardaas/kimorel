/** One exact frozen-witness candidate; in-memory skin bytes, never a native export. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { coefficients, derive } from './character-v2-shoulder-regions.mjs';
import {
  bodyRaw,
  nativeLookup,
  contractFile,
  outputFile,
} from './character-v2-shoulder-regions-feasibility.mjs';
import { checkProof } from './character-v2-shoulder-regions-proof.mjs';
export const sha = (b) => createHash('sha256').update(b).digest('hex');
export const candidateFolder = 'pipeline/character-v2/shoulder-candidate-1/';
export const candidateFile = candidateFolder + 'selection.json';
export function quantizeNative(ideal) {
  const names = Object.keys(ideal).sort();
  assert(names.length > 0 && names.length <= 4);
  const native = Object.fromEntries(
    names.map((n) => [n, Math.fround(ideal[n])]),
  );
  assert(Object.values(native).every((w) => Number.isFinite(w) && w > 0));
  const S = names.reduce((s, n) => s + native[n], 0);
  assert(Math.abs(S - 1) < 1e-6);
  const restored = Object.fromEntries(
    names.map((n) => [n, Math.fround(native[n] / S)]),
  );
  return { native, restored };
}
export function loaderWeights(restored) {
  const names = Object.keys(restored).sort();
  const sum = names.reduce((s, n) => s + restored[n], 0);
  assert(sum > 0 && Number.isFinite(sum));
  return Object.fromEntries(
    names.map((n) => [n, Math.fround(restored[n] * (1 / sum))]),
  );
}
function weightLayout(bytes) {
  const raw = bodyRaw(bytes),
    length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.subarray(20, 20 + length));
  const node = doc.nodes.find(
    (n) => n.skin !== undefined && doc.skins[n.skin].joints.length === 50,
  );
  const primitive = doc.meshes[node.mesh].primitives[0],
    a = doc.accessors[primitive.attributes.WEIGHTS_0],
    v = doc.bufferViews[a.bufferView];
  assert.equal(a.componentType, 5126);
  const offset = 28 + length + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = v.byteStride ?? 16;
  const joint = doc.accessors[primitive.attributes.JOINTS_0],
    jv = doc.bufferViews[joint.bufferView];
  const jo = 28 + length + (jv.byteOffset ?? 0) + (joint.byteOffset ?? 0),
    width = joint.componentType === 5123 ? 2 : 1,
    js = jv.byteStride ?? 4 * width;
  // Weight cells may not alias any other accessor, sparse payload, or embedded image.
  const cells = new Set();
  for (let i = 0; i < 26939; i++)
    for (let j = 0; j < 16; j++) cells.add(offset + i * stride + j);
  for (const [index, other] of doc.accessors.entries()) {
    if (index === primitive.attributes.WEIGHTS_0) continue;
    for (const viewIndex of [
      other.bufferView,
      other.sparse?.indices?.bufferView,
      other.sparse?.values?.bufferView,
    ]) {
      if (viewIndex === undefined) continue;
      const view = doc.bufferViews[viewIndex],
        lo = 28 + length + (view.byteOffset ?? 0),
        hi = lo + view.byteLength;
      for (const at of cells)
        assert(at < lo || at >= hi, 'Weight payload aliases other accessor');
    }
  }
  for (const image of doc.images ?? [])
    if (image.bufferView !== undefined) {
      const view = doc.bufferViews[image.bufferView],
        lo = 28 + length + (view.byteOffset ?? 0),
        hi = lo + view.byteLength;
      for (const at of cells)
        assert(at < lo || at >= hi, 'Weight payload aliases image');
    }
  const names = doc.skins[node.skin].joints.map((i) => doc.nodes[i].name);
  const slotNames = Array.from({ length: 26939 }, (_, i) =>
    Array.from(
      { length: 4 },
      (_, j) =>
        names[
          width === 2
            ? bytes.readUInt16LE(jo + i * js + j * width)
            : bytes.readUInt8(jo + i * js + j)
        ],
    ),
  );
  return { raw, offset, stride, slotNames };
}
export function patchCandidate(bytes, native, strengths) {
  assert(strengths.length === 2);
  const { raw, offset, stride, slotNames } = weightLayout(bytes);
  assert.equal(native.length, 26939);
  const out = Buffer.from(bytes),
    allowed = new Set(),
    records = [];
  let tiny = 0;
  for (let i = 0; i < 26939; i++) {
    const field = coefficients(raw.positions[i], native[i]);
    if (!(field.torso > 0 || field.arm > 0)) continue;
    const ideal = derive(raw.positions[i], native[i], ...strengths),
      q = quantizeNative(ideal);
    assert.deepEqual(
      Object.keys(q.native).sort(),
      Object.keys(raw.weights[i]).sort(),
      'Existing semantic slots changed',
    );
    for (let slot = 0; slot < 4; slot++) {
      const name = slotNames[i][slot],
        before = bytes.readFloatLE(offset + i * stride + slot * 4);
      if (before > 0) {
        assert(q.restored[name] > 0, 'Positive native influence lost');
        out.writeFloatLE(q.restored[name], offset + i * stride + slot * 4);
        if (native[i][name] <= 0.0001) tiny++;
      } else
        assert(
          !(name in q.restored),
          'Zero padded slot collides with native name',
        );
      for (let j = 0; j < 4; j++)
        allowed.add(offset + i * stride + slot * 4 + j);
    }
    records.push({ vertex: i, position: raw.positions[i], ...q });
  }
  assert.equal(records.length, 1114);
  for (let i = 0; i < bytes.length; i++)
    assert(
      bytes[i] === out[i] || allowed.has(i),
      'Exterior/non-weight byte changed',
    );
  const actual = bodyRaw(out);
  const byIndex = new Map(records.map((r) => [r.vertex, r]));
  for (let i = 0; i < 26939; i++)
    assert.deepEqual(
      actual.weights[i],
      byIndex.get(i)?.restored ?? raw.weights[i],
    );
  return {
    bytes: out,
    records,
    proof: {
      activeVertices: records.length,
      eligibleBytes: allowed.size,
      tinyInfluencesPreserved: tiny,
      inputSha256: sha(bytes),
      candidateSha256: sha(out),
      bodyWritten: false,
      nativeExported: false,
    },
  };
}
export async function candidateReference() {
  await checkProof();
  const cbytes = await readFile(contractFile),
    certificate = await readFile(outputFile),
    contract = JSON.parse(cbytes),
    proof = JSON.parse(certificate);
  const selection = JSON.parse(await readFile(candidateFile));
  assert.equal(selection.schema, 'kimorel.shoulder-candidate-selection/v1');
  assert.equal(selection.contractSha256, sha(cbytes));
  assert.equal(selection.necessaryProofSha256, sha(certificate));
  assert.deepEqual(
    selection.strengths,
    proof.mathematicalWitness,
    'Only the sole frozen witness is authorized',
  );
  assert.equal(selection.candidateCount, 1);
  const original = JSON.parse(
    await readFile(
      'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
    ),
  );
  const body = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
    raw = bodyRaw(body),
    lookup = nativeLookup(original.records);
  assert.equal(lookup.size, 26545);
  const native = raw.positions.map((p) => {
    const w = lookup.get(p.join(','));
    assert(w);
    return w;
  });
  const candidate = patchCandidate(body, native, selection.strengths);
  assert.equal(
    candidate.proof.candidateSha256,
    selection.inMemoryNeutralCandidateSha256,
  );
  return { contract, selection, native, raw, ...candidate };
}

/** New reference authority replaces old byte-identical-pilot selection ONLY for this variant. */
export async function assertCandidateFromBase(id, bytes, referenceBytes) {
  const r = await candidateReference(),
    asset = r.contract.actualAssets[id];
  assert(asset, 'Candidate requires one hash-bound actual baseline');
  const before = await readFile(asset.path);
  assert.equal(sha(before), asset.sha256);
  assert.deepEqual(
    bytes,
    patchCandidate(before, r.native, r.selection.strengths).bytes,
    'Candidate differs outside exact independently-derived active weights',
  );
  assert.deepEqual(
    referenceBytes,
    r.bytes,
    'Wrong candidate neutral reference',
  );
  return { id, ...r.proof, baselineAssetSha256: asset.sha256 };
}
