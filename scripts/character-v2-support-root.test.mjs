import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import {
  intersect,
  merge,
  subtractOpen,
  forbiddenRoot,
} from './character-v2-support-root-intervals.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
test('finite prop forbidden intervals preserve exact15mm boundaries and disconnected alternatives', () => {
  assert.equal(
    forbiddenRoot(new Vector3(0.99, 0, 0), [-1, 1, -1, 1, -1, 1]),
    null,
  );
  assert.deepEqual(
    forbiddenRoot(new Vector3(), [-1, 1, -1, 1, -1, 1]),
    [-0.985, 0.985],
  );
  assert.deepEqual(subtractOpen([[-1, 1]], [-0.5, 0.5]), [
    [-1, -0.5],
    [0.5, 1],
  ]);
  assert.deepEqual(
    intersect(
      [
        [-1, -0.5],
        [0.5, 1],
      ],
      [[-0.6, 0.6]],
    ),
    [
      [-0.6, -0.5],
      [0.5, 0.6],
    ],
  );
  assert.deepEqual(
    merge([
      [1, 2],
      [0, 1],
    ]),
    [[0, 2]],
  );
});
test('stationary foot IK preserves segment lengths, bend side and source foot without iterative fitting', () => {
  const hip = new Vector3(0, 1, 0),
    knee = new Vector3(0, 0.6, 0.3),
    foot = new Vector3(0, 0.1, 0),
    r = pinnedKnee(hip, knee, foot, 0.01);
  assert(r.reachMargin > 0);
  assert(Math.abs(r.hip.distanceTo(r.knee) - r.upper) < 1e-12);
  assert(Math.abs(r.knee.distanceTo(r.foot) - r.lower) < 1e-12);
  assert.equal(r.foot.distanceTo(foot), 0);
  assert(r.knee.z > 0);
  assert.throws(() => pinnedKnee(hip, knee, foot, 1), /unreachable/);
});

test('all121 Python native frames agree independently with JS corrected original-source transforms', async () => {
  const { execFileSync } = await import('node:child_process'),
    { virtualRetarget } = await import('./character-v2-virtual-retarget.mjs'),
    { correctedJoints } =
      await import('./character-v2-support-root-virtual.mjs'),
    { readFile } = await import('node:fs/promises');
  const native = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json; s=importlib.util.spec_from_file_location('r','pipeline/character-v2/support_roots.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({id:m.frames(id) for id in m.IDS}))",
      ],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    ),
  );
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/support-root-plan.json'),
  );
  for (const row of plan.results) {
    const v = await virtualRetarget(row.id);
    try {
      for (let frame = 0; frame <= 120; frame++) {
        v.sample(frame / 30);
        const { joints } = correctedJoints(
          v.source.scene,
          row.rootY,
          row.pinRight,
        );
        for (const [name, j] of joints) {
          const n = native[row.id][frame].joints[name];
          assert(
            j.position.distanceTo(new Vector3(...n.position)) < 2e-6,
            'Native/JS corrected position ' + name,
          );
          const dot = j.rotation
            .toArray()
            .reduce((s, q, k) => s + q * n.rotation[k], 0);
          assert(
            1 - Math.abs(dot) < 2e-6,
            'Native/JS corrected rotation ' + name,
          );
        }
      }
    } finally {
      v.close();
    }
  }
});

test('actual-QA declaration applies and restores exact corrected source world transforms', async () => {
  const { virtualRetarget } =
      await import('./character-v2-virtual-retarget.mjs'),
    { correctedJoints } =
      await import('./character-v2-support-root-virtual.mjs'),
    { adjustSource } = await import('./character-v2-support-root-qa.mjs'),
    { readFile } = await import('node:fs/promises'),
    plan = JSON.parse(
      await readFile('pipeline/character-v2/support-root-plan.json'),
    );
  for (const row of plan.results) {
    const v = await virtualRetarget(row.id);
    try {
      for (let frame = 0; frame <= 120; frame++) {
        v.sample(frame / 30);
        const bones = v.source.scene.getObjectsByProperty('isBone', true),
          before = new Map(
            bones.map((b) => [b.name, b.getWorldPosition(new Vector3())]),
          ),
          { joints } = correctedJoints(v.source.scene, row.rootY, row.pinRight),
          restore = adjustSource(v.source, row);
        for (const b of bones) {
          const j = joints.get(b.name);
          assert(
            b.getWorldPosition(new Vector3()).distanceTo(j.position) < 1e-12,
          );
          assert(
            1 -
              Math.abs(
                b
                  .getWorldQuaternion(j.rotation.clone())
                  .normalize()
                  .dot(j.rotation.clone().normalize()),
              ) <
              1e-12,
          );
        }
        restore();
        for (const b of bones)
          assert(
            b.getWorldPosition(new Vector3()).distanceTo(before.get(b.name)) <
              1e-12,
          );
      }
    } finally {
      v.close();
    }
  }
});
