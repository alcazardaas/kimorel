import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import {
  trigPositive,
  intersection,
  subtract,
  polyForbidden,
} from './character-v2-load-stance.mjs';
test('complete trig intervals include every disjoint turn and strict constant case', () => {
  assert.deepEqual(trigPositive(0, 0, 0, 1), []);
  assert.deepEqual(trigPositive(0, 0, 1, 1), [[0, 1]]);
  const regions = trigPositive(1, 0, 0, 2 * Math.PI);
  assert.equal(regions.length, 2);
  assert(Math.abs(regions[0][1] - Math.PI / 2) < 1e-14);
  assert(Math.abs(regions[1][0] - (3 * Math.PI) / 2) < 1e-14);
  assert.deepEqual(
    subtract(
      [[0, 10]],
      [
        [2, 4],
        [3, 5],
        [7, 8],
      ],
    ),
    [
      [0, 2],
      [5, 7],
      [8, 10],
    ],
  );
  assert.deepEqual(intersection([[0, 3]], [[2, 4]]), [[2, 3]]);
});
test('all finite prism faces constrain penetration, not infinite load proxy', () => {
  const zero = new Vector3();
  assert.deepEqual(
    polyForbidden({ a: zero, b: zero, c: new Vector3(0.09, 0, 0) }, 1),
    [[0, 1]],
  );
  assert.deepEqual(
    polyForbidden({ a: zero, b: zero, c: new Vector3(0.09, 0.08, 0) }, 1),
    [],
  );
  assert.deepEqual(
    polyForbidden({ a: zero, b: zero, c: new Vector3(0.115, 0, 0) }, 1),
    [],
  );
});

test('all121 poses preserve segment lengths, bend angle, world hand orientation and untouched joints', async () => {
  const { stanceVirtual, stanceIds } =
    await import('./character-v2-load-stance.mjs');
  const { loadedVirtual } = await import('./character-v2-loaded-virtual.mjs');
  const { Quaternion } = await import('three');
  for (const id of stanceIds) {
    const original = await loadedVirtual(id),
      changed = await stanceVirtual(id, 0.07);
    try {
      for (let f = 0; f <= 120; f++) {
        original.sample(f / 30);
        changed.sample(f / 30);
        for (const side of ['left', 'right']) {
          const positions = [];
          for (const v of [original, changed])
            positions.push(
              ['upper_arm', 'forearm', 'hand'].map((n) =>
                v.source.scene
                  .getObjectByName(side + '_' + n)
                  .getWorldPosition(new Vector3()),
              ),
            );
          for (const pair of [
            [0, 1],
            [1, 2],
            [0, 2],
          ])
            assert(
              Math.abs(
                positions[0][pair[0]].distanceTo(positions[0][pair[1]]) -
                  positions[1][pair[0]].distanceTo(positions[1][pair[1]]),
              ) < 1e-12,
            );
          const qs = [original, changed].map((v) =>
            v.source.scene
              .getObjectByName(side + '_hand')
              .getWorldQuaternion(new Quaternion())
              .normalize(),
          );
          assert(1 - Math.abs(qs[0].dot(qs[1])) < 1e-12);
        }
        for (const bone of original.source.scene.getObjectsByProperty(
          'isBone',
          true,
        ))
          if (!/^(left|right)_(upper_arm|forearm|hand)$/.test(bone.name)) {
            const other = changed.source.scene.getObjectByName(bone.name);
            // Canonical source contains no articulated digits; all other source joints exact.
            assert(
              other.matrixWorld.elements.every(
                (x, i) => Math.abs(x - bone.matrixWorld.elements[i]) < 1e-12,
              ),
              bone.name,
            );
          }
        assert.deepEqual(
          changed.mesh.morphTargetInfluences,
          original.mesh.morphTargetInfluences,
        );
      }
    } finally {
      original.close();
      changed.close();
    }
  }
});

test('all121 source poses are independent of forward/reverse/permuted sampling order', async () => {
  const { stanceVirtual, stanceIds } =
    await import('./character-v2-load-stance.mjs');
  const { readFile } = await import('node:fs/promises');
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/load-stance-plan-3.json', 'utf8'),
  );
  for (const id of stanceIds) {
    const value = await stanceVirtual(
      id,
      plan.results.find((r) => r.id === id).angle,
    );
    const snapshot = (f) => {
      const points = value.sample(f / 30);
      return Float64Array.from([
        ...value.source.scene
          .getObjectsByProperty('isBone', true)
          .flatMap((b) => b.matrixWorld.elements),
        ...points.flatMap((p) => p.toArray()),
        ...value.mesh.morphTargetInfluences,
      ]);
    };
    try {
      const expected = Array.from({ length: 121 }, (_, f) => snapshot(f));
      for (const order of [
        Array.from({ length: 121 }, (_, i) => 120 - i),
        Array.from({ length: 121 }, (_, i) => (i * 37) % 121),
      ])
        for (const f of order) {
          const actual = snapshot(f),
            target = expected[f];
          let error = 0,
            index = -1;
          for (let i = 0; i < actual.length; i++)
            if (Math.abs(actual[i] - target[i]) > error) {
              error = Math.abs(actual[i] - target[i]);
              index = i;
            }
          assert(error < 1e-12, JSON.stringify({ frame: f, error, index }));
        }
    } finally {
      value.close();
    }
  }
});

test('successor core changes ONLY source morph cache timing, never a bound or check', async () => {
  const { readFile } = await import('node:fs/promises');
  const original = await readFile(
    'scripts/character-v2-catalog-qa.mjs',
    'utf8',
  );
  const actual = await readFile(
    'scripts/character-v2-load-stance-core-qa.mjs',
    'utf8',
  );
  const start = original.indexOf(
    '      for (const [name, expected] of Object.entries({',
    original.indexOf('export async function validateRetargetExercise'),
  );
  const end = original.indexOf('        report.morphError', start);
  const loop = original.slice(start, end),
    object = loop
      .split('Object.entries(')[1]
      .slice(0, loop.split('Object.entries(')[1].lastIndexOf('))'));
  const expected = original
    .replace(
      '      const restoreSource = sourceAdjust?.(source, sourceBones, sourceRest);',
      '      const originalSourceEnvelope = ' +
        object +
        ';\n      const restoreSource = sourceAdjust?.(source, sourceBones, sourceRest);',
    )
    .replace(
      loop,
      '      for (const [name, expected] of Object.entries(originalSourceEnvelope))\n',
    );
  const prettier = await import('prettier');
  assert.equal(
    actual,
    await prettier.format(expected, {
      ...(await prettier.resolveConfig(
        'scripts/character-v2-load-stance-core-qa.mjs',
      )),
      filepath: 'scripts/character-v2-load-stance-core-qa.mjs',
    }),
  );
});

test('independent canonical Python and loaded JS agree on all121 corrected joints and equipment', async () => {
  const { spawnSync } = await import('node:child_process');
  const { readFile } = await import('node:fs/promises');
  const { Quaternion } = await import('three');
  const { stanceVirtual } = await import('./character-v2-load-stance.mjs');
  const { dumbbellTransform } =
    await import('./character-v2-loaded-virtual.mjs');
  const script = `import importlib.util,json\ns=importlib.util.spec_from_file_location('stance','pipeline/character-v2/load_stance.py')\nh=importlib.util.module_from_spec(s);s.loader.exec_module(h)\nprint(json.dumps({row['id']: h.frames(row['id']) for row in h.plan()['results']}))`;
  const result = spawnSync('python3', ['-c', script], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stderr);
  const native = JSON.parse(result.stdout),
    plan = JSON.parse(
      await readFile('pipeline/character-v2/load-stance-plan-3.json', 'utf8'),
    );
  let maximumPositionError = 0,
    maximumQuaternionError = 0,
    maximumEquipmentError = 0;
  for (const row of plan.results) {
    const v = await stanceVirtual(row.id, row.angle);
    try {
      for (let f = 0; f <= 120; f++) {
        v.sample(f / 30);
        for (const [name, joint] of Object.entries(native[row.id][f].joints)) {
          const bone = v.source.scene.getObjectByName(name);
          assert(bone, name);
          maximumPositionError = Math.max(
            maximumPositionError,
            bone
              .getWorldPosition(new Vector3())
              .distanceTo(new Vector3().fromArray(joint.position)),
          );
          const q = bone.getWorldQuaternion(new Quaternion()).normalize(),
            wanted = new Quaternion().fromArray(joint.rotation).normalize();
          maximumQuaternionError = Math.max(
            maximumQuaternionError,
            1 - Math.abs(q.dot(wanted)),
          );
        }
        for (const side of ['left', 'right']) {
          const joint = native[row.id][f].joints[side + '_hand'];
          const wanted = new Vector3(
            side === 'left' ? 0.02 : -0.02,
            -0.055,
            0.005,
          )
            .applyQuaternion(new Quaternion().fromArray(joint.rotation))
            .add(new Vector3().fromArray(joint.position))
            .add(new Vector3(0, -0.008360867388546467, 0));
          maximumEquipmentError = Math.max(
            maximumEquipmentError,
            new Vector3()
              .setFromMatrixPosition(dumbbellTransform(v.source.scene, side))
              .distanceTo(wanted),
          );
        }
        for (const [name, value] of Object.entries(
          native[row.id][f].morphWeights,
        ))
          assert(
            Math.abs(
              v.mesh.morphTargetInfluences[v.mesh.morphTargetDictionary[name]] -
                value,
            ) < 2e-6,
            name,
          );
      }
    } finally {
      v.close();
    }
  }
  assert(maximumPositionError < 2e-5, JSON.stringify({ maximumPositionError }));
  assert(
    maximumQuaternionError < 2e-10,
    JSON.stringify({ maximumQuaternionError }),
  );
  assert(
    maximumEquipmentError < 2e-5,
    JSON.stringify({ maximumEquipmentError }),
  );
  console.log(
    JSON.stringify({
      maximumPositionError,
      maximumQuaternionError,
      maximumEquipmentError,
    }),
  );
});

test('complete121-frame skin and actual load-relative paths obey declared affine trigonometric identity', async () => {
  const { stanceVirtual, stanceIds, coefficients } =
    await import('./character-v2-load-stance.mjs');
  const { dumbbellTransform } =
    await import('./character-v2-loaded-virtual.mjs');
  let maximumAffineError = 0;
  for (const id of stanceIds) {
    const { readFile } = await import('node:fs/promises');
    const plan = JSON.parse(
      await readFile('pipeline/character-v2/load-stance-plan-3.json', 'utf8'),
    );
    const angle = plan.results.find((r) => r.id === id).angle,
      views = await Promise.all(
        [0, Math.PI / 2, Math.PI, angle].map((a) => stanceVirtual(id, a)),
      );
    try {
      for (let f = 0; f <= 120; f++) {
        const sets = views.map((v) => v.sample(f / 30));
        for (const side of ['left', 'right']) {
          const inverses = views.map((v) =>
            dumbbellTransform(v.source.scene, side).invert(),
          );
          for (let i = 0; i < 26939; i++) {
            const local = sets.map((p, j) =>
              p[i].clone().applyMatrix4(inverses[j]),
            );
            const { a, b, c } = coefficients(...local.slice(0, 3));
            const expected = a
              .multiplyScalar(Math.cos(angle))
              .add(b.multiplyScalar(Math.sin(angle)))
              .add(c);
            maximumAffineError = Math.max(
              maximumAffineError,
              expected.distanceTo(local[3]),
            );
          }
        }
      }
    } finally {
      for (const v of views) v.close();
    }
  }
  assert(maximumAffineError < 0.00002, JSON.stringify({ maximumAffineError }));
  console.log(JSON.stringify({ maximumAffineError }));
});

test('invalid first attempt and approximate unreserved construction remain independently hash-bound evidence', async () => {
  const { readFile } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const hash = (b) => createHash('sha256').update(b).digest('hex');
  const failure = JSON.parse(
    await readFile(
      'pipeline/character-v2/load-stance-initial-failure.json',
      'utf8',
    ),
  );
  assert.equal(failure.initialClaimsInvalid, true);
  assert.equal(failure.exported, false);
  assert.equal(hash(await readFile(failure.plan)), failure.planSha256);
  for (const [path, sha] of Object.entries(failure.sourceSnapshots))
    assert.equal(hash(await readFile(path)), sha, path);
  const previous = JSON.parse(
    await readFile('pipeline/character-v2/load-stance-plan-2.json', 'utf8'),
  );
  assert.equal(
    hash(
      await readFile(
        'scripts/character-v2-load-stance-preflight-plan-2.mjs.txt',
      ),
    ),
    previous.sources['scripts/character-v2-load-stance-preflight.mjs'],
  );
});
