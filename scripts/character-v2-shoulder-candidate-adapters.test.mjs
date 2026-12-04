import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { format } from 'prettier';
const text = (name) => readFile('scripts/' + name, 'utf8');
const pretty = (s) =>
  format(s, { parser: 'babel', singleQuote: true, trailingComma: 'all' });

test('reference-aware core keeps every original source/contact/edge predicate exactly', async () => {
  const old = await text('character-v2-load-stance-core-qa.mjs'),
    actual = await text('character-v2-shoulder-candidate-core.mjs');
  const begin = old.indexOf('export async function validateRetargetExercise('),
    end = old.indexOf('export async function validateCatalogBinding()');
  const expected = old
    .slice(begin, end)
    .replace(
      '  if (existing.includes(id)) await assertLegacyCopy(id, bytes);',
      '  await assertCandidateFromBase(id, bytes, suppliedReference);',
    );
  assert.equal(
    await pretty(
      actual.slice(
        actual.indexOf('export async function validateRetargetExercise('),
      ),
    ),
    await pretty(expected),
  );
  assert(
    actual.includes(
      "import { assertCandidateFromBase } from './character-v2-shoulder-candidate.mjs'",
    ),
  );
});

test('floor adapter changes only explicit validated trajectory boundary, retains all physical predicates', async () => {
  const old = await text('character-v2-floor-surfaces-qa.mjs'),
    actual = await text('character-v2-shoulder-candidate-floor.mjs');
  let expected = old.slice(
    old.indexOf('export async function measureFloor('),
    old.indexOf('export async function preflightFloor()'),
  );
  const start = expected.indexOf('  const contract ='),
    end = expected.indexOf('  const ruleSamples =');
  expected =
    expected.slice(0, start) +
    `  const contract = contractFor(id, profiles[id]), m=v.mesh,
    patches=anatomicalPatches(v.mesh,contract),
    bones=new Map(m.skeleton.bones.map((b)=>[b.name,b]));
` +
    expected.slice(end);
  expected = expected.replace(
    'export async function measureFloor(id, bytes, { rootY = 0 } = {}) {',
    'export async function measureCandidateFloor(id, v, { rootY = 0 } = {}) {',
  );
  const a = expected.indexOf('      action.paused = false;'),
    b = expected.indexOf('      minY =', a);
  expected =
    expected.slice(0, a) +
    '      const points=v.sample(time);\n' +
    expected.slice(b);
  expected = expected.replace(
    '    mixer.stopAllAction();\n    mixer.uncacheRoot(actual.scene);',
    '    v.close();',
  );
  assert.equal(
    await pretty(
      actual.slice(
        actual.indexOf('export async function measureCandidateFloor('),
      ),
    ),
    await pretty(expected),
  );
});

test('anatomical domains and every contact predicate retain original neutral reference definition', async () => {
  const old = await text('character-v2-basic-repair-qa.mjs'),
    actual = await text('character-v2-shoulder-candidate-anatomical.mjs');
  const patch = old.slice(
    old.indexOf('function patchIndices('),
    old.indexOf('export async function validateRepairExercise('),
  );
  assert.equal(
    await pretty(
      actual.slice(
        actual.indexOf('function patchIndices('),
        actual.indexOf('export async function measureCandidateAnatomical('),
      ),
    ),
    await pretty(patch),
  );
  let expected = old.slice(
    old.indexOf('export async function validateRepairExercise('),
    old.indexOf('export async function validateRepairBatch()'),
  );
  let a = expected.indexOf('  const referenceBytes ='),
    b = expected.indexOf('  const names =', a);
  expected =
    expected.slice(0, a) +
    '  const report={},patches=patchIndices(v.mesh);\n' +
    expected.slice(b);
  a = expected.indexOf('  const mixer =');
  b = expected.indexOf('  const contacts =', a);
  expected = expected.slice(0, a) + expected.slice(b);
  a = expected.indexOf('      action.paused = false;');
  b = expected.indexOf('      minY =', a);
  expected =
    expected.slice(0, a) +
    '      const points=v.sample(f/30);\n' +
    expected.slice(b);
  expected = expected
    .replace(
      '    mixer.stopAllAction();\n    mixer.uncacheRoot(actual.scene);',
      '    v.close();',
    )
    .replace(
      'export async function validateRepairExercise(\n  id,\n  bytes,\n  { contactCorrection = null } = {},\n)',
      'export async function measureCandidateAnatomical(id,v)',
    );
  assert.equal(
    await pretty(
      actual.slice(
        actual.indexOf('export async function measureCandidateAnatomical('),
      ),
    ),
    await pretty(expected),
  );
});

test('standing phase/sole/planar drift predicates retained for both original standing families', async () => {
  const old = await text('character-v2-basic-surfaces-qa.mjs'),
    actual = await text('character-v2-shoulder-candidate-standing.mjs');
  let expected = old.slice(
    old.indexOf('export async function validateStandingSurface('),
    old.indexOf('function raw('),
  );
  expected = expected.replace(
    'export async function validateStandingSurface(id, bytes)',
    'export async function measureCandidateStanding(id, v)',
  );
  let a = expected.indexOf('  const referenceBytes ='),
    b = expected.indexOf('  const patches =', a);
  expected =
    expected.slice(0, a) +
    '  const report={},neutral=v.mesh;\n' +
    expected.slice(b);
  a = expected.indexOf('  const mixer =');
  b = expected.indexOf('  try {', a);
  expected = expected.slice(0, a) + expected.slice(b);
  a = expected.indexOf('      action.paused = false;');
  b = expected.indexOf('      minY =', a);
  expected =
    expected.slice(0, a) +
    '      const points=v.sample(frame/30);\n' +
    expected.slice(b);
  expected = expected
    .replace(
      '    mixer.stopAllAction();\n    mixer.uncacheRoot(actual.scene);',
      '    v.close();',
    )
    .replace(
      "  assert(standingIds.includes(id), 'Unsupported standing surface contract');",
      "  assert([...standingIds,...articulationIds].includes(id), 'Unsupported standing surface contract');",
    );
  assert.equal(
    await pretty(
      actual.slice(
        actual.indexOf('export async function measureCandidateStanding('),
      ),
    ),
    await pretty(expected),
  );
});

test('fixed original standing support domain reaches physical rejection on a virtual surface mutant', async () => {
  const { candidateReference } =
    await import('./character-v2-shoulder-candidate.mjs');
  const { actualCandidateWrapper } =
    await import('./character-v2-shoulder-candidate-phase.mjs');
  const { measureCandidateStanding } =
    await import('./character-v2-shoulder-candidate-standing.mjs');
  const r = await candidateReference(),
    id = 'standing-hip-abduction',
    v = await actualCandidateWrapper(id, r),
    base = v.sample;
  const ids = [];
  for (let i = 0; i < 26939; i++)
    for (let s = 0; s < 4; s++)
      if (
        v.mesh.skeleton.bones[
          v.mesh.geometry.attributes.skinIndex.getComponent(i, s)
        ].name === 'left_foot' &&
        v.mesh.geometry.attributes.skinWeight.getComponent(i, s) > 0.8 &&
        v.mesh.geometry.attributes.position.getY(i) < 0.06
      )
        ids.push(i);
  assert(ids.length > 50);
  v.sample = (t) => {
    const p = base(t);
    for (const i of ids) p[i].y += 0.02;
    return p;
  };
  await assert.rejects(measureCandidateStanding(id, v), /Fixed sole support/);
});

test('complete physical evidence rejects missing/duplicate IDs, promoted status and widened limits', async () => {
  const { verifyPhysicalReports } =
    await import('./character-v2-shoulder-candidate-proof.mjs');
  const { candidateReference, candidateFolder } =
    await import('./character-v2-shoulder-candidate.mjs');
  const ref = await candidateReference(),
    necessary = JSON.parse(
      await readFile(candidateFolder + 'necessary-physical.json'),
    ),
    phase = JSON.parse(
      await readFile(candidateFolder + 'phase-physical-2.json'),
    );
  assert.equal(
    verifyPhysicalReports(necessary, phase, ref.selection, ref.contract)
      .actualPhysicalTrajectories,
    72,
  );
  for (const mutate of [
    (r) => r.results.pop(),
    (r) => (r.results[1].id = r.results[0].id),
    (r) => (r.nativeExported = true),
    (r) => r.results[0].failures.push('missed contact'),
  ]) {
    const r = globalThis.structuredClone(phase);
    mutate(r);
    assert.throws(() =>
      verifyPhysicalReports(necessary, r, ref.selection, ref.contract),
    );
  }
  const n = globalThis.structuredClone(necessary);
  n.results[0].candidate.maximumEdgeRatio = 6.0001;
  assert.throws(() =>
    verifyPhysicalReports(n, phase, ref.selection, ref.contract),
  );
});
