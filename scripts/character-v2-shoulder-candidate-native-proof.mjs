/** Post-native exact-byte and independent record supplement; frozen native QA remains unchanged. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { candidateReference, sha } from './character-v2-shoulder-candidate.mjs';
import { bodyRaw } from './character-v2-shoulder-regions-feasibility.mjs';
import {
  validateNativeCandidate,
  nativeFolder,
} from './character-v2-shoulder-candidate-native-qa.mjs';
export function assertNativeRaw(bytes, referenceBytes) {
  assert.deepEqual(
    bodyRaw(bytes),
    bodyRaw(referenceBytes),
    'Actual native raw candidate changed',
  );
  assert.deepEqual(
    bytes,
    referenceBytes,
    'Actual native nonweight/JSON byte changed',
  );
}
export function assertNativeRecords(proof, reference, original, groin) {
  assert.equal(proof.records.length, 26545);
  assert.equal(proof.beforeNativeRecords.length, 26545);
  const old = new Map(
    proof.beforeNativeRecords.map((r) => [r.position.join(','), r]),
  );
  assert.equal(old.size, 26545);
  const originalMap = new Map(
    original.records.map((r) => [r.position.join(','), r]),
  );
  assert.equal(originalMap.size, 26545);
  const active = new Map(
    reference.records.map((r) => [r.position.join(','), r.native]),
  );
  assert.equal(active.size, 1114);
  const groinSet = new Set(groin.records.map((r) => r.position.join(',')));
  const seen = new Set(),
    changed = [];
  for (const [i, r] of proof.records.entries()) {
    const k = r.position.join(',');
    assert(!seen.has(k), 'Duplicate native position');
    seen.add(k);
    const b = old.get(k),
      o = originalMap.get(k);
    assert(b && o, 'Missing exact native position');
    assert.equal(b.active, o.active, 'Input source native mask changed');
    assert.equal(
      r.active,
      o.active || groinSet.has(k) || active.has(k),
      'Derived native restoration mask changed',
    );
    assert.deepEqual(
      Object.keys(r.weights).sort(),
      Object.keys(b.weights).sort(),
      'Native semantic slots changed',
    );
    assert(
      Object.values(r.weights).every((w) => Number.isFinite(w) && w > 0),
      'Native positive/tiny influence erased',
    );
    assert.deepEqual(
      r.weights,
      active.get(k) ?? b.weights,
      'Derived or exterior native groups changed',
    );
    if (active.has(k)) changed.push(i);
  }
  assert.equal(seen.size, 26545);
  assert.deepEqual(proof.changedNativeVertices, changed);
  return {
    nativeRecords: 26545,
    changedNativeRecords: changed.length,
    exactExteriorRecords: 26545 - changed.length,
    activeSplitVertices: 1114,
  };
}
export async function checkNativeSupplement() {
  const actual = await validateNativeCandidate(),
    reference = await candidateReference();
  const proof = JSON.parse(
      await readFile(nativeFolder + 'native-weight-proof.json'),
    ),
    original = JSON.parse(
      await readFile(
        'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
      ),
    ),
    groin = JSON.parse(
      await readFile(
        'pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json',
      ),
    );
  const bytes = await readFile(nativeFolder + 'character.glb');
  assertNativeRaw(bytes, reference.bytes);
  const records = assertNativeRecords(proof, reference, original, groin);
  const manifest = JSON.parse(await readFile(nativeFolder + 'manifest.json'));
  assert.equal(
    sha(await readFile(nativeFolder + 'source.blend')),
    proof.sourceBlendSha256,
  );
  assert.equal(proof.sourceBlendSha256, manifest.files['source.blend'].sha256);
  return {
    schema: 'kimorel.shoulder-candidate-native-supplement/v1',
    status: 'exact-neutral-native-candidate-byte-and-record-proof-only',
    ...records,
    exactEntireGlbSha256: sha(bytes),
    eligibleRestorationBytes: actual.byteBoundary.eligibleBytes,
    sourceBlendProof:
      'exact cache hash bound to recorded native groups; no separate Blender reopen',
    exerciseExports: 0,
    scopedEngineeringCount: 72,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.deepEqual(process.argv.slice(2), ['--check']);
  console.log(JSON.stringify(await checkNativeSupplement()));
}
