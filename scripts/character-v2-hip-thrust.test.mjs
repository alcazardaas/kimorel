/** Complete sampled root construction, source identity and actual-only delivery gates. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import {
  ids,
  derive,
  union,
  intersection,
  subtractOpen,
} from './character-v2-hip-thrust.mjs';
import {
  preflightShared,
  sharedVirtual,
} from './character-v2-shared-preflight.mjs';
import {
  folder,
  validateBinding,
  validateActual,
  assertManifestIdentity,
} from './character-v2-hip-thrust-qa.mjs';
const plan = JSON.parse(
  await readFile('pipeline/character-v2/hip-thrust-plan.json'),
);
const row = plan.results[0];
test('closed contact unions and open penetration exclusions retain permitted boundaries', () => {
  assert.deepEqual(
    union([
      [3, 4],
      [0, 2],
      [1, 3],
    ]),
    [[0, 4]],
  );
  assert.deepEqual(
    intersection(
      [[0, 4]],
      [
        [1, 2],
        [3, 5],
      ],
    ),
    [
      [1, 2],
      [3, 4],
    ],
  );
  assert.deepEqual(subtractOpen([[0, 4]], [[1, 3]]), [
    [0, 1],
    [3, 4],
  ]);
  assert.deepEqual(subtractOpen([[0, 4]], [[0, 4]]), [
    [0, 0],
    [4, 4],
  ]);
  assert.throws(() => union([[NaN, 1]]));
});
test('complete121 measured interval and original failing root reproduce exactly', async () => {
  assert.deepEqual(await derive(), row.construction);
  const original = await preflightShared(ids[0]);
  assert.deepEqual(original.failures, ['Raised anatomical support35mm gap']);
  const actual = await preflightShared(ids[0], {
    rootY: row.construction.rootY,
  });
  assert.deepEqual(actual, row.physical);
  for (const rootY of [
    row.construction.feasible[0][0] - 0.001,
    row.construction.feasible[0][1] + 0.001,
  ]) {
    const bad = await preflightShared(ids[0], { rootY });
    assert(bad.failures.length);
  }
});
test('independent canonical Python preserves original morphs/rotations and exact uniform source delta', async () => {
  const py = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('h','pipeline/character-v2/hip_thrust.py');h=importlib.util.module_from_spec(s);s.loader.exec_module(h);print(json.dumps({'old':h.CANONICAL_FRAMES('hip-thrust'),'new':h.frames('hip-thrust'),'equipment':h.equipment_frames('hip-thrust')}))",
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  const v = await sharedVirtual('hip-thrust');
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      assert.deepEqual(py.old[f].morphWeights, py.new[f].morphWeights);
      for (const [name, j] of Object.entries(py.new[f].joints)) {
        const old = py.old[f].joints[name];
        assert.deepEqual(j.rotation, old.rotation);
        for (let a = 0; a < 3; a++)
          assert(
            Math.abs(
              j.position[a] -
                old.position[a] -
                (name !== 'root' && a === 1 ? row.construction.rootY : 0),
            ) < 1e-14,
          );
        if (name !== 'root') {
          const b = v.source.scene.getObjectByName(name);
          assert(b);
          const p = b.matrixWorld.elements;
          for (let a = 0; a < 3; a++)
            assert(Math.abs(old.position[a] - p[12 + a]) < 2e-6);
        }
      }
      const bar =
        v.source.scene.getObjectByName('barbell').matrixWorld.elements;
      for (let a = 0; a < 3; a++)
        assert(
          Math.abs(
            py.equipment[f].translation[a] -
              bar[12 + a] -
              (a === 1 ? -0.008360867388546467 + row.construction.rootY : 0),
          ) < 2e-6,
        );
    }
  } finally {
    v.close();
  }
});
test('consumer rejects wrong exact inventory/schema/source/props identity', () => {
  const inventory = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('h','pipeline/character-v2/hip_thrust.py');h=importlib.util.module_from_spec(s);s.loader.exec_module(h);print(json.dumps(h.selection()))",
      ],
      { encoding: 'utf8' },
    ),
  );
  const m = {
    schema: 'kimorel.hip-thrust/v1',
    selection: inventory,
    inventory,
    exercises: { 'hip-thrust': {} },
    sources: {
      ...plan.sources,
      ...Object.fromEntries(
        [
          'pipeline/character-v2/build_hip_thrust.py',
          'pipeline/character-v2/hip_thrust.py',
          'pipeline/character-v2/hip-thrust-plan.json',
          'scripts/character-v2-hip-thrust-qa.mjs',
        ].map((p) => [p, 'bound']),
      ),
    },
    contactCorrections: {
      'hip-thrust': {
        rootY: row.construction.rootY,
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
    (m) => (m.contactCorrections['hip-thrust'].rootY = 0),
    (m) => (m.inputBody['character.glb'] = 'wrong'),
    (m) => (m.toolchain.buildHash = 'wrong'),
    (m) => delete m.sources['scripts/character-v2-hip-thrust.mjs'],
    (m) => (m.exercises.extra = {}),
  ]) {
    const bad = globalThis.structuredClone(m);
    mutate(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
  for (const mutate of [
    (p) => (p.schema = 'wrong'),
    (p) => (p.selection = ['hip-thrust', 'barbell-bench-press']),
    (p) => (p.results[0].id = 'other'),
  ]) {
    const bad = globalThis.structuredClone(plan);
    mutate(bad);
    assert.throws(() => assertManifestIdentity(m, bad));
  }
});
let exported = true;
try {
  await access(folder + 'manifest.json');
} catch {
  exported = false;
}
test(
  'actual native binding and full121 raw/source/physical delivery',
  { skip: !exported },
  async () => {
    await validateBinding();
    await validateActual(ids[0], await readFile(folder + ids[0] + '.glb'));
  },
);
