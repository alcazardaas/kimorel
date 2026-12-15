/** Source construction, independent canonical math and layout-aware physical contracts. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ids,
  derive,
  floorPressVirtual,
  floorPressJoints,
  measure,
  circleIntervals,
  complement,
} from './character-v2-floor-press.mjs';
import {
  folder,
  validateBinding,
  validateActual,
  assertManifestIdentity,
  declaration,
  dumbbellShape,
} from './character-v2-floor-press-qa.mjs';
const plan = JSON.parse(
    await readFile('pipeline/character-v2/floor-press-plan.json'),
  ),
  row = plan.results[0];
test('closed halfspace angular construction rejects empty/full forbidden domains without angle grids', () => {
  assert.deepEqual(circleIntervals({ a: 0, b: 0, c: 1 }, 0.5), [
    [-Math.PI, Math.PI],
  ]);
  assert.deepEqual(circleIntervals({ a: 0, b: 0, c: 0 }, 0.5), []);
  assert.deepEqual(complement([[-Math.PI, Math.PI]]), []);
  assert.deepEqual(complement([]), [[-Math.PI, Math.PI]]);
  const intervals = circleIntervals({ a: 1, b: 0, c: 0 }, 0.5);
  assert(Math.abs(intervals[0][0] + Math.PI / 3) < 1e-14);
  assert(Math.abs(intervals[0][1] - Math.PI / 3) < 1e-14);
});
test('complete121 analytic construction and unchanged physical gates replay exactly', async () => {
  assert.deepEqual(await derive(), row);
  assert.deepEqual(await measure(await floorPressVirtual(row)), row.physical);
  const original = await measure(await floorPressVirtual());
  assert(original.failures.includes('back fixed physical support'));
  assert(original.maximumBodyPenetration > 0.015);
  const noArms = await measure(
    await floorPressVirtual({ ...row, armPlane: { left: 0, right: 0 } }),
  );
  assert(noArms.failures.includes('Original 15mm dumbbell/body penetration'));
});
test('independent canonical Python and JS preserve original morphs/segments/hand world orientation', async () => {
  const py = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/floor_press.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({'old':m.CANONICAL_FRAMES(m.IDS[0]),'new':m.frames(m.IDS[0])}))",
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  const v = await floorPressVirtual();
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const { joints } = floorPressJoints(v.source.scene, row);
      assert.deepEqual(py.old[f].morphWeights, py.new[f].morphWeights);
      for (const [name, j] of Object.entries(py.new[f].joints)) {
        const js = joints.get(name);
        assert(
          js.position.distanceTo(new Vector3(...j.position)) < 2e-6,
          JSON.stringify({ name, f }),
        );
        assert(
          1 - Math.abs(js.rotation.dot(new Quaternion(...j.rotation))) < 2e-6,
        );
        if (
          ![
            'spine',
            'neck',
            'left_upper_arm',
            'left_forearm',
            'right_upper_arm',
            'right_forearm',
          ].includes(name)
        )
          assert.deepEqual(j.rotation, py.old[f].joints[name].rotation);
      }
    }
  } finally {
    v.close();
  }
});
test('source constant channels restore before repeat sampling and close', async () => {
  const v = await floorPressVirtual(row),
    a = v.sample(0);
  v.sample(2);
  const b = v.sample(0);
  assert(Math.max(...a.map((p, i) => p.distanceTo(b[i]))) < 1e-12);
  v.close();
});
test('actual NORMAL-split boundary keeps all original oriented shaft/plate/cap triangles', async () => {
  const bytes = await readFile('assets/equipment/dumbbell.glb'),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  const geometry = g.scene.getObjectsByProperty('isMesh', true)[0].geometry,
    p = geometry.attributes.position,
    index = geometry.index,
    points = Array.from({ length: index.count }, (_, i) =>
      new Vector3().fromBufferAttribute(p, index.getX(i)).toArray(),
    );
  const split = {
    attributes: {
      position: {
        getX: (i) => points[i][0],
        getY: (i) => points[i][1],
        getZ: (i) => points[i][2],
      },
    },
    index: { count: points.length, getX: (i) => i },
  };
  assert.deepEqual(dumbbellShape(split), dumbbellShape(geometry));
  assert.equal(split.index.count / 3, 132);
  for (const count of [0, split.index.count - 3])
    assert.notDeepEqual(
      dumbbellShape({ ...split, index: { ...split.index, count } }),
      dumbbellShape(geometry),
    );
  const triangles = Array.from({ length: points.length / 3 }, (_, i) => i * 3);
  const cap = triangles.find(
    (i) =>
      points[i][0] === points[i + 1][0] && points[i][0] === points[i + 2][0],
  );
  const side = triangles.find(
    (i) =>
      points[i][0] !== points[i + 1][0] || points[i][0] !== points[i + 2][0],
  );
  assert.notEqual(cap, undefined);
  assert.notEqual(side, undefined);
  for (const removed of [cap, side]) {
    const order = Array.from({ length: points.length }, (_, i) => i).filter(
      (i) => i < removed || i >= removed + 3,
    );
    assert.notDeepEqual(
      dumbbellShape({
        ...split,
        index: { count: order.length, getX: (i) => order[i] },
      }),
      dumbbellShape(geometry),
    );
  }
  assert.throws(() =>
    dumbbellShape({
      ...split,
      index: { ...split.index, getX: (i) => (i === 0 ? points.length : i) },
    }),
  );
  points[0][0] += 0.001;
  assert.notDeepEqual(dumbbellShape(split), dumbbellShape(geometry));
});
test('exact manifest rejects wrong canonical ID/source/schema/selection/correction/toolchain', () => {
  const inventory = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/floor_press.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps(m.selection()))",
        ],
        { encoding: 'utf8' },
      ),
    ),
    extra = [
      'pipeline/character-v2/build_floor_press.py',
      'pipeline/character-v2/floor_press.py',
      'pipeline/character-v2/floor-press-plan.json',
      'scripts/character-v2-floor-press-qa.mjs',
    ];
  const m = {
    schema: 'kimorel.floor-press/v1',
    selection: inventory,
    inventory,
    exercises: { [ids[0]]: {} },
    sources: {
      ...plan.sources,
      ...Object.fromEntries(extra.map((p) => [p, 'bound'])),
    },
    contactCorrections: { [ids[0]]: declaration(row) },
    inputBody: { 'character.glb': plan.bodySha256 },
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
  };
  assertManifestIdentity(m, plan);
  for (const mutate of [
    (m) => (m.schema = 'wrong'),
    (m) => (m.selection[0].clip = 'hold'),
    (m) => (m.selection[0].sourceSha256 = 'wrong'),
    (m) => (m.inventory = []),
    (m) => (m.contactCorrections[ids[0]].armPlane.left = 0),
    (m) => (m.toolchain.buildHash = 'wrong'),
    (m) => delete m.sources['scripts/character-v2-floor-press.mjs'],
    (m) => (m.exercises.extra = {}),
  ]) {
    const bad = globalThis.structuredClone(m);
    mutate(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
  const driver = readFile(
    'scripts/character-v2-floor-press-report.mjs',
    'utf8',
  );
  return assert
    .rejects(
      validateActual('floor-press', Buffer.alloc(0)),
      /Unsupported canonical/,
    )
    .then(() => driver)
    .then((s) => {
      assert(s.includes("'dumbbell-floor-press'"));
      assert(!s.includes("'floor-press',"));
    });
});
const actual = await access(folder + 'manifest.json').then(
  () => true,
  () => false,
);
test(
  'actual native binding/raw/source/full121 delivery',
  { skip: !actual },
  async () => {
    await validateBinding();
    await validateActual(ids[0], await readFile(folder + ids[0] + '.glb'));
  },
);
