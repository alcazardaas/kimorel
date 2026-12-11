import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Vector3, Quaternion, AnimationMixer, LoopOnce } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ids,
  derive,
  stationaryVirtual,
  measure,
  datum,
  adjustSource,
  placement,
  coefficients,
  angularIntervals,
} from './character-v2-stationary-back.mjs';
import {
  folder,
  validateBinding,
  validateActual,
  assertManifestIdentity,
  declaration,
  sourceAdjustment,
} from './character-v2-stationary-back-qa.mjs';
import {
  assertPikeByteBoundary as assertByteBoundary,
  skinLayout,
} from './character-v2-pike-byte-proof.mjs';
const plan = JSON.parse(
  await readFile('pipeline/character-v2/stationary-back-plan.json'),
);
test('shared consumer rejects missing source, wrong IDs, placement, clips and inventory', () => {
  const selection = ids.map((id) => ({
    id,
    clip: 'rep',
    kind: 'repetition',
    v1File: 'assets/exercises/' + id + '.glb',
    v1Sha256: plan.sources['assets/exercises/' + id + '.glb'],
    source:
      'pipeline/character/' +
      (id === 'straight-leg-raise' ? 'motion_mobility.py' : 'motion_floor.py'),
    sourceSha256:
      plan.sources[
        'pipeline/character/' +
          (id === 'straight-leg-raise'
            ? 'motion_mobility.py'
            : 'motion_floor.py')
      ],
  }));
  const m = {
    schema: 'kimorel.stationary-back/v1',
    selection,
    inventory: selection,
    exercises: Object.fromEntries(ids.map((id) => [id, {}])),
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
    inputBody: { 'character.glb': plan.bodySha256 },
    sources: {
      ...plan.sources,
      'pipeline/character-v2/build_stationary_back.py': 'bound',
      'pipeline/character-v2/stationary_back.py': 'bound',
      'pipeline/character-v2/stationary-back-plan.json': 'bound',
      'scripts/character-v2-stationary-back-qa.mjs': 'bound',
    },
    contactCorrections: Object.fromEntries(
      plan.results.map((r) => [r.id, declaration(r)]),
    ),
  };
  assertManifestIdentity(m, plan);
  for (const mutate of [
    (x) => {
      x.selection[0].id = 'dead-bug';
    },
    (x) => {
      delete x.sources['assets/exercises/supine-heel-slide.glb'];
    },
    (x) => {
      x.selection[1].clip = 'hold';
    },
    (x) => {
      x.inventory = [];
    },
    (x) => {
      x.contactCorrections['straight-leg-raise'].spineX = 0;
    },
  ]) {
    const bad = JSON.parse(JSON.stringify(m));
    mutate(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
  assert.throws(() => placement({ ...plan.results[0], rootY: NaN }));
  assert.throws(() => placement({ ...plan.results[0], spineX: 1 }));
});
test('complete121 original witnesses and all-skin trigonometric intervals independently reproduce', async () => {
  for (const row of plan.results) {
    assert.deepEqual(await derive(row.id), row);
    assert(row.originalInterval.lower > row.originalInterval.upper);
    assert(!row.phaseWiseRootFeasible);
    assert.deepEqual(row.physical.failures, []);
    assert.equal(
      row.angularConstruction.constraints,
      121 * (26939 + row.physical.supports.length),
    );
    assert(
      row.angularConstruction.intervals.every(
        ([a, b]) => a < row.spineX && row.spineX < b,
      ),
    );
  }
  const h = 0.02,
    c = coefficients(
      3,
      2 * Math.cos(h) + 4 * Math.sin(h) + 1,
      2 * Math.cos(-h) + 4 * Math.sin(-h) + 1,
      h,
    );
  assert(
    Math.abs(c.a - 2) < 1e-10 &&
      Math.abs(c.b - 4) < 1e-10 &&
      Math.abs(c.c - 1) < 1e-10,
  );
  assert.deepEqual(angularIntervals({ a: 0, b: 0, c: 1 }, 2), []);
  assert.deepEqual(angularIntervals({ a: 0, b: 0, c: 1 }, 0), [[-0.25, 0.25]]);
  for (const [a, b] of angularIntervals({ a: 1, b: 0, c: 0 }, 0.99))
    for (const t of [a, (a + b) / 2, b]) assert(Math.cos(t) >= 0.99 - 1e-12);
});
test('Python canonical/sourceJS agree121 phases, original morphs/segments and reversible source adjustment', async () => {
  const frames = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/stationary_back.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({id:m.frames(id) for id in m.IDS}))",
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  for (const row of plan.results) {
    const v = await stationaryVirtual(row.id, row);
    try {
      for (let f = 0; f <= 120; f++) {
        v.sample(f / 30);
        const bones = v.source.scene.getObjectsByProperty('isBone', true),
          before = bones.map((b) => [
            b,
            b.position.clone(),
            b.quaternion.clone(),
          ]),
          restore = adjustSource(v.source, row);
        try {
          for (const [name, j] of Object.entries(frames[row.id][f].joints)) {
            const b = v.source.scene.getObjectByName(name);
            assert(
              b
                .getWorldPosition(new Vector3())
                .distanceTo(new Vector3(...j.position)) < 2e-5,
              name,
            );
            assert(
              1 -
                Math.abs(
                  b
                    .getWorldQuaternion(new Quaternion())
                    .dot(new Quaternion(...j.rotation)),
                ) <
                2e-6,
              name,
            );
          }
          for (const [name, value] of Object.entries(
            frames[row.id][f].morphWeights,
          ))
            assert(
              Math.abs(
                v.mesh.morphTargetInfluences[
                  v.mesh.morphTargetDictionary[name]
                ] - value,
              ) < 2e-6,
            );
        } finally {
          restore();
        }
        for (const [b, p, q] of before) {
          assert(b.position.equals(p));
          assert(b.quaternion.equals(q));
        }
      }
    } finally {
      v.close();
    }
  }
  assert.equal(datum.y, -0.008360867388546467);
});
test('wrong placements reach unchanged full-skin/back gates for both IDs', async () => {
  for (const row of plan.results)
    for (const shift of [-0.02, 0.02]) {
      const r = await measure(
        row.id,
        await stationaryVirtual(row.id, { ...row, rootY: row.rootY + shift }),
      );
      assert(
        r.failures.includes(
          shift < 0 ? 'Whole-skin floor penetration' : 'Physical support back',
        ),
      );
    }
});
test('sliding bone and skin trajectory predicates independently reject corrupted heel motion', async () => {
  const row = plan.results[1];
  for (const kind of ['bone', 'skin']) {
    const v = await stationaryVirtual(row.id, row),
      base = v.sample,
      patches = (
        await import('./character-v2-floor-contracts.mjs')
      ).anatomicalPatches(
        v.mesh,
        (await import('./character-v2-floor-contracts.mjs')).contractFor(
          row.id,
          JSON.parse(await readFile('pipeline/character/motion-profiles.json'))[
            row.id
          ],
        ),
      );
    v.sample = (time) => {
      const points = base(time);
      if (kind === 'bone') {
        v.actual.scene.getObjectByName('left_foot').position.x += 0.02;
        v.actual.scene.updateMatrixWorld(true);
      } else
        for (const i of patches['sole:left_foot'])
          points[i].z += (0.02 * time) / 4;
      return points;
    };
    const r = await measure(row.id, v);
    assert(r.failures.includes('Source sliding contact trajectory'));
    assert(
      kind === 'bone'
        ? r.maximumSlidingBoneErrorMeters > 0.005
        : r.maximumSlidingSkinErrorMeters > 0.007,
    );
  }
});
let actual = true;
try {
  await access(folder + 'manifest.json');
} catch {
  actual = false;
}
test(
  'actual native binding/raw/source/morph/full121physical gates for both IDs',
  { skip: !actual },
  async () => {
    await validateBinding();
    for (const id of ids)
      assert.deepEqual(
        (await validateActual(id, await readFile(folder + id + '.glb')))
          .failures,
        [],
      );
  },
);
test(
  'actual body byte boundary rejects JSON and POSITION corruptions',
  { skip: !actual },
  async () => {
    for (const id of ids) {
      const before = await readFile(folder + id + '-prepatch.glb'),
        after = await readFile(folder + id + '.glb');
      assert.equal((await assertByteBoundary(before, after)).positions, 26939);
      const bad = Buffer.from(after);
      bad[20] ^= 1;
      await assert.rejects(assertByteBoundary(before, bad), /Non-target/);
      const other = Buffer.from(after);
      other[skinLayout(before).positions.offset] ^= 1;
      await assert.rejects(assertByteBoundary(before, other), /Non-target/);
    }
  },
);
test(
  'actual animated root corruptions reach physical penetration/support rejection',
  { skip: !actual },
  async () => {
    for (const id of ids)
      for (const shift of [-0.02, 0.02]) {
        const bytes = await readFile(folder + id + '.glb'),
          g = await new GLTFLoader().parseAsync(
            bytes.buffer.slice(
              bytes.byteOffset,
              bytes.byteOffset + bytes.byteLength,
            ),
            '',
          );
        const track = g.animations[0].tracks.find(
          (t) => t.name === 'pelvis.position',
        );
        assert(track);
        for (let i = 1; i < track.values.length; i += 3)
          track.values[i] += shift;
        const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
          mixer = new AnimationMixer(g.scene),
          a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
        a.clampWhenFinished = true;
        a.play();
        const r = await measure(id, {
          actual: g,
          mesh,
          sample(t) {
            a.paused = false;
            a.enabled = true;
            mixer.setTime(t);
            g.scene.updateMatrixWorld(true);
            mesh.skeleton.update();
            return Array.from({ length: 26939 }, (_, i) =>
              mesh
                .getVertexPosition(i, new Vector3())
                .applyMatrix4(mesh.matrixWorld),
            );
          },
          close() {
            mixer.stopAllAction();
            mixer.uncacheRoot(g.scene);
          },
        });
        assert(
          r.failures.includes(
            shift < 0
              ? 'Whole-skin floor penetration'
              : 'Physical support back',
          ),
        );
        if (id === 'supine-heel-slide')
          assert(r.failures.includes('Source sliding contact trajectory'));
      }
  },
);
test(
  'actual animated morph corruption rejects ORIGINAL envelopes before root/IK',
  { skip: !actual },
  async () => {
    const { validateRetargetExercise } =
      await import('./character-v2-load-stance-core-qa.mjs');
    for (const row of plan.results) {
      const before = await readFile(folder + row.id + '.glb'),
        bad = Buffer.from(before),
        data = JSON.parse(before.subarray(20, 20 + before.readUInt32LE(12))),
        bin = 28 + before.readUInt32LE(12),
        channel = data.animations[0].channels.find(
          (c) => c.target.path === 'weights',
        );
      assert(channel);
      const acc =
          data.accessors[data.animations[0].samplers[channel.sampler].output],
        view = data.bufferViews[acc.bufferView],
        offset = bin + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      assert.equal(acc.componentType, 5126);
      for (let i = 1; i < acc.count; i += 2)
        bad.writeFloatLE(0.5, offset + i * 4);
      const source = sourceAdjustment(row);
      await assert.rejects(
        validateRetargetExercise(row.id, bad, {
          referenceBytes: await readFile(
            'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
          ),
          profile: {},
          sourceAdjust: source.adjust,
        }),
        /pose-derived morph envelope/,
      );
    }
  },
);
