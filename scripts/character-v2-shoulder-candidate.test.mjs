import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  candidateReference,
  loaderWeights,
  quantizeNative,
  patchCandidate,
} from './character-v2-shoulder-candidate.mjs';
import {
  classify,
  skinPositions,
  surfaceMetrics,
} from './character-v2-shoulder-candidate-physical.mjs';
import { bodyRaw } from './character-v2-shoulder-regions-feasibility.mjs';
import { Vector3 } from 'three';
const bodyFile =
  'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );

test('sole witness quantization preserves1114native slots/98tiny and exact exterior/nonweight bytes', async () => {
  const reference = await candidateReference();
  assert.equal(reference.records.length, 1114);
  assert.equal(reference.proof.tinyInfluencesPreserved, 98);
  assert.equal(reference.proof.eligibleBytes, 17824);
  const before = await readFile(bodyFile),
    a = bodyRaw(before),
    b = bodyRaw(reference.bytes),
    active = new Set(reference.records.map((r) => r.vertex));
  assert.deepEqual(a.positions, b.positions);
  for (let i = 0; i < 26939; i++)
    if (!active.has(i)) assert.deepEqual(a.weights[i], b.weights[i]);
  const parsed = await load(reference.bytes),
    mesh = parsed.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
  for (const record of reference.records) {
    const expected = loaderWeights(record.restored),
      actual = {};
    for (let s = 0; s < 4; s++) {
      const w = mesh.geometry.attributes.skinWeight.getComponent(
        record.vertex,
        s,
      );
      if (w)
        actual[
          mesh.skeleton.bones[
            mesh.geometry.attributes.skinIndex.getComponent(record.vertex, s)
          ].name
        ] = w;
    }
    assert.deepEqual(actual, expected);
  }
  assert.equal(reference.selection.physicalAcceptance, false);
});

test('all1114candidate native/restored/loader stages match independent Python exactFloat32', async () => {
  const r = await candidateReference();
  const input = {
    points: r.records.map((x) => x.position),
    native: r.records.map((x) => r.native[x.vertex]),
    strengths: r.selection.strengths,
  };
  const python = spawnSync(
    'python3',
    [
      '-c',
      `import sys,json,importlib.util
sys.dont_write_bytecode=True
def module(name,file):
 s=importlib.util.spec_from_file_location(name,file);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
model=module('model','pipeline/character-v2/shoulder_regions.py')
quant=module('quant','pipeline/character-v2/shoulder_candidate.py')
a=json.load(sys.stdin)
print(json.dumps([quant.quantize_native(model.derive(p,w,*a['strengths'])) for p,w in zip(a['points'],a['native'])]))`,
    ],
    { input: JSON.stringify(input), encoding: 'utf8', maxBuffer: 4e6 },
  );
  assert.equal(python.status, 0, python.stderr);
  assert.deepEqual(
    JSON.parse(python.stdout),
    r.records.map((x) => ({
      native: x.native,
      restored: x.restored,
      loaded: loaderWeights(x.restored),
    })),
  );
});

test('invalid/tiny-erasing quantization and changed native semantic field reject', async () => {
  for (const w of [
    { chest: NaN },
    { chest: -1 },
    { chest: 0 },
    { chest: 1e-100, root: 1 },
    { chest: 2 },
  ])
    assert.throws(() => quantizeNative(w));
  const r = await candidateReference(),
    before = await readFile(bodyFile),
    native = globalThis.structuredClone(r.native);
  native[r.records[0].vertex] = { pelvis: 1 };
  assert.throws(() => patchCandidate(before, native, r.selection.strengths));
});

test('necessary physical gate reports preexisting separately and never upgrades acceptance', () => {
  const pass = { minimumSkinY: 0, maximumEdgeRatio: 5 },
    floor = { minimumSkinY: -0.009, maximumEdgeRatio: 5 },
    edge = { minimumSkinY: 0, maximumEdgeRatio: 6.0001 };
  assert.deepEqual(classify(pass, floor), [
    { gate: 'all-skin-floor-8mm', causality: 'candidate-new-failure' },
  ]);
  assert.deepEqual(classify(floor, floor), [
    { gate: 'all-skin-floor-8mm', causality: 'preexisting-baseline-failure' },
  ]);
  assert.deepEqual(classify(pass, edge), [
    { gate: 'all-eligible-edges-6x', causality: 'candidate-new-failure' },
  ]);
  assert.deepEqual(classify(pass, pass), []);
});

test('bulk virtual CPU skin and unchanged physical predicates match installed Three', async () => {
  const r = await candidateReference(),
    g = await load(r.bytes);
  g.scene.updateMatrixWorld(true);
  const m = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
  for (const amount of [0, 0.5, 1]) {
    m.morphTargetInfluences.fill(amount);
    const p = skinPositions(m, m.geometry.attributes.skinWeight.array);
    for (let i = 0; i < 26939; i++) {
      const v = m
          .getVertexPosition(i, new Vector3())
          .applyMatrix4(m.matrixWorld),
        o = i * 3;
      assert(Math.hypot(v.x - p[o], v.y - p[o + 1], v.z - p[o + 2]) < 2e-12);
    }
    const metrics = surfaceMetrics(p, [{ pair: [0, 1], rest: 1 }]);
    assert(Number.isFinite(metrics.minimumSkinY));
  }
});

test('new native reference byte authority rejects a nonweight asset mutation', async () => {
  const { assertCandidateFromBase } =
    await import('./character-v2-shoulder-candidate.mjs');
  const r = await candidateReference(),
    id = 'bodyweight-squat',
    original = await readFile(r.contract.actualAssets[id].path),
    patched = patchCandidate(original, r.native, r.selection.strengths).bytes;
  await assertCandidateFromBase(id, patched, r.bytes);
  const copy = globalThis.structuredClone(patched);
  copy[20] ^= 1;
  await assert.rejects(
    assertCandidateFromBase(id, copy, r.bytes),
    /Candidate differs/,
  );
});
