/** Same-domain finite-surface contact and complete121 source-ready construction. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import {
  ids,
  derive,
  benchVirtual,
  measure,
  benchJoints,
  chestContact,
  shaftSurfaceDistance,
} from './character-v2-bench-press.mjs';
import { sharedDomains } from './character-v2-shared-load-physics.mjs';
import {
  folder,
  validateBinding,
  validateActual,
  assertManifestIdentity,
} from './character-v2-bench-press-actual-qa.mjs';
const plan = JSON.parse(
    await readFile('pipeline/character-v2/bench-press-plan.json'),
  ),
  row = plan.results[0];
test('original fixed chest vertices are genuine sufficient finite closed shaft witnesses', async () => {
  const v = await benchVirtual();
  try {
    const p = v.sample(0),
      bar = v.source.scene.getObjectByName('barbell'),
      c = sharedDomains(v.mesh, ids[0]);
    assert.equal(c.patches.chestFront.length, 11);
    assert.equal(c.triangles.filter((t) => t.domains.chestFront).length, 0);
    const m = bar.matrixWorld.clone();
    m.elements[13] -= 0.008360867388546467;
    const w = chestContact(p, m, c, bar);
    assert(w.distance < 0.035);
    assert(c.patches.chestFront.includes(w.witness));
    assert(
      Math.abs(shaftSurfaceDistance(new Vector3(0.8, 0, 0), bar) - 0.05) < 1e-8,
    );
    assert(shaftSurfaceDistance(new Vector3(0.8, 0, 0), bar) > 0.035);
    assert(shaftSurfaceDistance(new Vector3(0.75, 0, 0), bar) < 1e-8);
    assert(shaftSurfaceDistance(new Vector3(0, 0.012, 0), bar) < 1e-8);
    assert.throws(() =>
      chestContact(
        p,
        m,
        { ...c, patches: { ...c.patches, chestFront: [] } },
        bar,
      ),
    );
    const index = bar.geometry.index,
      old = index.array[0];
    index.array[0] = 24;
    assert.throws(() => shaftSurfaceDistance(new Vector3(), bar));
    index.array[0] = old;
  } finally {
    v.close();
  }
});
test('complete121 construction replays and torso-only head-pad failure remains explicit', async () => {
  assert.deepEqual(await derive(), row.construction);
  const old = await measure(await benchVirtual());
  assert.deepEqual(old.failures, ['Raised anatomical support35mm gap']);
  const torso = await measure(
    await benchVirtual({ ...row.construction, neckX: 0 }),
  );
  assert(torso.failures.includes('Rigid support15mm penetration'));
  assert.deepEqual(
    await measure(await benchVirtual(row.construction)),
    row.physical,
  );
});
test('independent canonical Python preserves original morphs/segments/orientations and declared arcs', async () => {
  const py = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('b','pipeline/character-v2/bench_press.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b);print(json.dumps({'old':b.CANONICAL_FRAMES('barbell-bench-press'),'new':b.frames('barbell-bench-press'),'equipment':b.equipment_frames('barbell-bench-press')}))",
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  const v = await benchVirtual();
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const { joints, shift } = benchJoints(
        v.source.scene,
        row.construction.spineX,
        row.construction.neckX,
      );
      assert.deepEqual(py.old[f].morphWeights, py.new[f].morphWeights);
      for (const [name, j] of Object.entries(py.new[f].joints)) {
        const js = joints.get(name);
        assert(js);
        for (let a = 0; a < 3; a++)
          assert(
            Math.abs(j.position[a] - js.position.getComponent(a)) < 2e-6,
            JSON.stringify({
              name,
              f,
              a,
              python: j.position,
              js: js.position.toArray(),
            }),
          );
        assert(
          1 - Math.abs(js.rotation.dot(new Quaternion(...j.rotation))) < 2e-6,
        );
        if (!['spine', 'neck'].includes(name))
          assert.deepEqual(j.rotation, py.old[f].joints[name].rotation);
      }
      const bar =
        v.source.scene.getObjectByName('barbell').matrixWorld.elements;
      for (let a = 0; a < 3; a++)
        assert(
          Math.abs(
            py.equipment[f].translation[a] -
              bar[12 + a] -
              shift.getComponent(a) -
              (a === 1 ? -0.008360867388546467 : 0),
          ) < 2e-6,
        );
    }
  } finally {
    v.close();
  }
});
test('constant source channels restore before every sample and on close', async () => {
  const v = await benchVirtual(row.construction);
  const a = v.sample(0),
    b = v.sample(0);
  assert(Math.max(...a.map((p, i) => p.distanceTo(b[i]))) < 1e-12);
  v.sample(2);
  const c = v.sample(0);
  assert(Math.max(...a.map((p, i) => p.distanceTo(c[i]))) < 1e-12);
  v.close();
});
test('exact manifest consumer rejects source/selection/schema/correction corruption', () => {
  const inventory = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('b','pipeline/character-v2/bench_press.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b);print(json.dumps(b.selection()))",
      ],
      { encoding: 'utf8' },
    ),
  );
  const extra = [
    'pipeline/character-v2/build_bench_press.py',
    'pipeline/character-v2/bench_press.py',
    'pipeline/character-v2/bench-press-plan.json',
    'scripts/character-v2-bench-press-qa.mjs',
  ];
  const m = {
    schema: 'kimorel.bench-press/v1',
    selection: inventory,
    inventory,
    exercises: { 'barbell-bench-press': {} },
    sources: {
      ...plan.sources,
      ...Object.fromEntries(extra.map((p) => [p, 'bound'])),
    },
    contactCorrections: {
      'barbell-bench-press': {
        spineX: row.construction.spineX,
        neckX: row.construction.neckX,
        morphReference: row.morphReference,
      },
    },
    inputBody: { 'character.glb': plan.bodySha256 },
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
  };
  assertManifestIdentity(m, plan);
  for (const mutate of [
    (m) => (m.schema = 'wrong'),
    (m) => (m.selection[0].clip = 'hold'),
    (m) => (m.selection[0].sourceSha256 = 'wrong'),
    (m) => (m.inventory = []),
    (m) => (m.contactCorrections['barbell-bench-press'].neckX = 0),
    (m) => (m.toolchain.buildHash = 'wrong'),
    (m) => delete m.sources['scripts/character-v2-bench-press.mjs'],
    (m) => (m.exercises.extra = {}),
  ]) {
    const bad = globalThis.structuredClone(m);
    mutate(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
});
let actual = true;
try {
  await access(folder + 'manifest.json');
} catch {
  actual = false;
}
test(
  'actual native binding/raw/source/full121 delivery',
  { skip: !actual },
  async () => {
    await validateBinding();
    await validateActual(ids[0], await readFile(folder + ids[0] + '.glb'));
  },
);
