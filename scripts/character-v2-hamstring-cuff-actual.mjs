/** Exact new target binding; native/source identity is not inferred from virtual proof. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export const cuffFolder = 'pipeline/character-v2/catalog-v2-hamstring-cuff-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
export function cuffDeclaration(plan) {
  const c = plan.result.construction,
    p = plan.result.physical;
  return {
    rootY: c.rootY,
    cuffCenter: p.correctedCuffCenter,
    cuffDelta: c.cuffDelta,
    markerReference: 'original-canonical-marker-and-tube-endpoint',
    morphReference: 'original-canonical-before-root-placement',
  };
}
export function assertCuffBinding(m, plan) {
  assert.equal(m.schema, 'kimorel.hamstring-cuff/v1');
  assert.equal(plan.schema, 'kimorel.hamstring-cuff-plan/v1');
  assert.deepEqual(plan.selection, ['seated-band-hamstring-curl']);
  assert.deepEqual(
    m.selection.map((r) => r.id),
    plan.selection,
  );
  assert.deepEqual(m.inventory, m.selection);
  assert.deepEqual(Object.keys(m.exercises), plan.selection);
  assert.deepEqual(m.contactCorrections, {
    'seated-band-hamstring-curl': cuffDeclaration(plan),
  });
  assert.deepEqual(m.toolchain, {
    blender: '5.2.4 LTS',
    buildHash: 'cd5dc428cce1',
  });
  for (const row of m.selection) {
    assert.equal(row.kind, 'repetition');
    assert.equal(row.clip, 'rep');
    for (const [k, path] of [
      ['sourceSha256', row.source],
      ['v1Sha256', row.v1File],
    ])
      assert.equal(row[k], plan.sources[path]);
  }
  const paths = [
    ...Object.keys(plan.sources),
    'pipeline/character-v2/build_hamstring_cuff.py',
    'pipeline/character-v2/hamstring_cuff.py',
    'pipeline/character-v2/hamstring_cuff_action.py',
    'pipeline/character-v2/hamstring-cuff-plan.json',
    'pipeline/character-v2/band_body_weights.py',
    'scripts/character-v2-hamstring-cuff-qa.mjs',
  ];
  assert.deepEqual(
    Object.keys(m.sourceBindings).sort(),
    [...new Set(paths)].sort(),
  );
  assert.equal(m.inputBody['character.glb'], plan.bodySha256);
  for (const k of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(m[k], false);
}
export async function validateCuffBinding() {
  const m = JSON.parse(await readFile(cuffFolder + 'manifest.json')),
    plan = JSON.parse(
      await readFile('pipeline/character-v2/hamstring-cuff-plan.json'),
    );
  assertCuffBinding(m, plan);
  const paths = {
    source: 'pipeline/character-v2/build_hamstring_cuff.py',
    helper: 'pipeline/character-v2/hamstring_cuff.py',
    action: 'pipeline/character-v2/hamstring_cuff_action.py',
    plan: 'pipeline/character-v2/hamstring-cuff-plan.json',
    weights: 'pipeline/character-v2/band_body_weights.py',
    qa: 'scripts/character-v2-hamstring-cuff-qa.mjs',
  };
  for (const [k, p] of Object.entries(paths))
    assert.equal(m.sources[k], sha(await readFile(p)));
  for (const [p, h] of Object.entries(m.sourceBindings))
    assert.equal(sha(await readFile(p)), h, 'Native source ' + p);
  assert.equal(Object.keys(m.files).length, 12);
  for (const [n, r] of Object.entries(m.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(n));
    const b = await readFile(cuffFolder + n);
    assert.equal(sha(b), r.sha256);
    assert.equal(b.length, r.bytes);
  }
  for (const [n, h] of Object.entries(m.inputBody)) {
    assert.equal(sha(await readFile(cuffFolder + n)), h);
    assert.equal(
      sha(
        await readFile('pipeline/character-v2/catalog-v2-basic-repair-1/' + n),
      ),
      h,
    );
  }
  for (const id of plan.selection) {
    assert.equal(m.exercises[id].sha256, m.files[id + '.glb'].sha256);
    assert.equal(m.exercises[id].bytes, m.files[id + '.glb'].bytes);
  }
  return m;
}
