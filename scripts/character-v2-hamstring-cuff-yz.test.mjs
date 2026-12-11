/** Complete constructive cuff regions and original source/equipment contracts. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Vector3, Quaternion } from 'three';
import {
  rectangleUnion,
  intersectRegions,
  subtractRectangles,
  deriveCuffYZ,
  measureCuffYZ,
} from './character-v2-hamstring-cuff-yz.mjs';
import {
  cuffFolder,
  assertCuffBinding,
  cuffDeclaration,
  validateCuffBinding,
} from './character-v2-hamstring-cuff-actual.mjs';
import { validateAttachmentBand } from './character-v2-hamstring-cuff-qa.mjs';
import { bandVirtual, bandEndpoints } from './character-v2-band-preflight.mjs';
import {
  compileNormalValues,
  assertNormalValueHex,
} from './character-v2-band-normal-values.mjs';
const plan = JSON.parse(
    await readFile('pipeline/character-v2/hamstring-cuff-plan.json'),
  ),
  row = plan.result;
const py = JSON.parse(
  execFileSync(
    'python3',
    [
      '-c',
      "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/hamstring_cuff.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);id=m.IDS[0];print(json.dumps({'selection':m.selection(),'frames':m.frames(id),'equipment':m.equipment_frames(id)}))",
    ],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  ),
);
const actual = await access(cuffFolder + 'manifest.json').then(
  () => true,
  () => false,
);
test('exact positive-area rectangle operations do not search for an offset', () => {
  assert.deepEqual(
    rectangleUnion([
      [0, 1, 0, 1],
      [1, 2, 0, 1],
    ]),
    [[0, 2, 0, 1]],
  );
  assert.deepEqual(intersectRegions([[0, 2, 0, 2]], [[1, 3, 1, 3]]), [
    [1, 2, 1, 2],
  ]);
  const r = subtractRectangles([[0, 3, 0, 3]], [[1, 2, 1, 2]]);
  assert.equal(
    r.reduce((s, x) => s + (x[1] - x[0]) * (x[3] - x[2]), 0),
    8,
  );
  assert.throws(() => rectangleUnion([[0, NaN, 0, 1]]), /Finite/);
});
test('complete121 constructive regions and full physical cuff solids reproduce', async () => {
  assert.deepEqual(await deriveCuffYZ(), row.construction);
  assert.deepEqual(await measureCuffYZ(row.construction), row.physical);
  assert.deepEqual(row.physical.failures, []);
  assert(row.physical.maximumCuffGap < 0.025);
  assert.equal(row.physical.maximumCuffPenetration, 0);
  assert(row.construction.chosenRectangle.radius > 0.002);
  for (const p of row.construction.phases) {
    const [y, z] = row.construction.cuffDelta;
    assert(p.contact.some((r) => r[0] < y && y < r[1] && r[2] < z && z < r[3]));
    assert(
      !p.forbidden.some((r) => r[0] < y && y < r[1] && r[2] < z && z < r[3]),
    );
  }
});
test('independent canonical Python body/tube and fixed original marker agree at all121 phases', async () => {
  const v = await bandVirtual(row.id);
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      for (const [name, j] of Object.entries(py.frames[f].joints)) {
        const b = v.source.scene.getObjectByName(name),
          expected = b.getWorldPosition(new Vector3());
        if (name !== 'root') expected.y += row.construction.rootY;
        assert(expected.distanceTo(new Vector3(...j.position)) < 2e-6, name);
        assert(
          1 -
            Math.abs(
              b
                .getWorldQuaternion(new Quaternion())
                .dot(new Quaternion(...j.rotation)),
            ) <
            2e-10,
          name,
        );
      }
      const ends = bandEndpoints(v.source.scene);
      assert(ends[0].distanceTo(new Vector3(...py.equipment[f].start)) < 2e-6);
      assert(ends[1].distanceTo(new Vector3(...py.equipment[f].end)) < 2e-6);
    }
  } finally {
    v.close();
  }
});
test('original axial/no transverse placement fails real contact; marker wall escape refuses', async () => {
  const bad = {
    ...row.construction,
    cuffDelta: [row.construction.cuffDelta[0], 0],
  };
  assert((await measureCuffYZ(bad)).failures.includes('cuff gap25mm'));
  await assert.rejects(
    measureCuffYZ({ ...bad, cuffDelta: [0.03, 0] }),
    /Marker left/,
  );
});
test('new native consumer refuses missing sources, copied IDs and undeclared cuff frames', () => {
  const paths = [
    ...Object.keys(plan.sources),
    'pipeline/character-v2/build_hamstring_cuff.py',
    'pipeline/character-v2/hamstring_cuff.py',
    'pipeline/character-v2/hamstring_cuff_action.py',
    'pipeline/character-v2/hamstring-cuff-plan.json',
    'pipeline/character-v2/band_body_weights.py',
    'scripts/character-v2-hamstring-cuff-qa.mjs',
  ];
  const m = {
    schema: 'kimorel.hamstring-cuff/v1',
    selection: py.selection,
    inventory: py.selection,
    exercises: { [row.id]: {} },
    sourceBindings: Object.fromEntries(
      [...new Set(paths)].map((p) => [p, 'hash']),
    ),
    contactCorrections: { [row.id]: cuffDeclaration(plan) },
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
    inputBody: { 'character.glb': plan.bodySha256 },
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
  assertCuffBinding(m, plan);
  for (const mutate of [
    (x) => (x.schema = 'kimorel.band-attachments/v1'),
    (x) =>
      delete x.sourceBindings['scripts/character-v2-hamstring-cuff-yz.mjs'],
    (x) => (x.contactCorrections[row.id].cuffCenter = [0, -0.32, 0.016]),
    (x) => (x.selection = [{ ...x.selection[0], id: 'band-hip-adduction' }]),
  ]) {
    const bad = JSON.parse(JSON.stringify(m));
    mutate(bad);
    assert.throws(() => assertCuffBinding(bad, plan));
  }
});
test('frozen tube Float32 normal mathematics retain exact nonzero values and signed-zero-only equivalence', async () => {
  const source = await compileNormalValues();
  assert.equal(source.records.length, 72);
  assert.equal(
    assertNormalValueHex(
      '000000000000803f00000000',
      '000000800000803f00000000',
    ),
    1,
  );
  assert.throws(
    () =>
      assertNormalValueHex(
        '000000000000803f00000000',
        '000000000100803f00000000',
      ),
    /Nonzero/,
  );
});
test(
  'actual target-bound dual-skin/raw/source/normal/fullphysical proof',
  { skip: !actual },
  async () => {
    const m = await validateCuffBinding();
    await validateAttachmentBand(
      row.id,
      await readFile(cuffFolder + row.id + '.glb'),
      {
        before: await readFile(
          cuffFolder + row.id + '-native-before-patch.glb',
        ),
        patchReport: m.bodyBytePatches[row.id],
        ...m.contactCorrections[row.id],
      },
    );
  },
);
test(
  'actual independent original canonical body/morph source proof',
  { skip: !actual },
  () => {
    execFileSync(
      process.execPath,
      ['scripts/character-v2-hamstring-cuff-source-proof.mjs', '--check'],
      { env: process.env, stdio: 'pipe' },
    );
  },
);
