/** Shared rear-bar complete-domain proof and explicit actual-only delivery checks. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import {
  rearBarIds,
  deriveRearBarOffset,
  rearBarVirtual,
  adjustRearBarSource,
  exactElbow,
} from './character-v2-rear-bar.mjs';
import {
  measureShared,
  sharedVirtual,
} from './character-v2-shared-preflight.mjs';
import {
  folder,
  validateBinding,
  validateActual,
  assertManifestIdentity,
  declaration,
} from './character-v2-rear-bar-qa.mjs';
const plan = JSON.parse(
  await readFile('pipeline/character-v2/rear-bar-plan.json'),
);
const py = JSON.parse(
  execFileSync(
    'python3',
    [
      '-c',
      "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/rear_bar.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({'selection':m.selection(),'frames':{id:m.frames(id) for id in m.IDS},'equipment':{id:m.equipment_frames(id) for id in m.IDS}}))",
    ],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  ),
);
const actual = await access(folder + 'manifest.json').then(
  () => true,
  () => false,
);
test('original full-domain rejection and deterministic shared construction pass both121 phases', async () => {
  for (const row of plan.results) {
    const original = await measureShared(row.id, await sharedVirtual(row.id));
    assert.deepEqual(original.failures, ['Bar/pad35mm contact']);
    assert(original.maximumContactGap > 0.047);
    assert.deepEqual(await deriveRearBarOffset(row.id), row.construction);
    assert.deepEqual(
      await measureShared(
        row.id,
        await rearBarVirtual(row.id, row.construction),
      ),
      row.physical,
    );
  }
});
test('independent Python canonical joints/equipment agree with JS all121; original source restoration is exact', async () => {
  for (const row of plan.results) {
    const v = await rearBarVirtual(row.id, row.construction);
    v.actual.scene.updateMatrixWorld(true);
    const rest = new Map(
      v.mesh.skeleton.bones.map((b) => [
        b.name,
        b.getWorldQuaternion(new Quaternion()),
      ]),
    );
    try {
      for (let f = 0; f <= 120; f++) {
        v.sample(f / 30);
        for (const [name, j] of Object.entries(py.frames[row.id][f].joints)) {
          const b = v.actual.scene.getObjectByName(name);
          assert(
            b
              .getWorldPosition(new Vector3())
              .distanceTo(
                new Vector3(...j.position).add(
                  new Vector3(0, -0.008360867388546467, 0),
                ),
              ) < 2e-6,
            name,
          );
          assert(
            1 -
              Math.abs(
                b
                  .getWorldQuaternion(new Quaternion())
                  .multiply(rest.get(name).clone().invert())
                  .normalize()
                  .dot(new Quaternion(...j.rotation)),
              ) <
              2e-10,
            name,
          );
        }
        for (const [name, value] of Object.entries(
          py.frames[row.id][f].morphWeights,
        ))
          assert(
            Math.abs(
              v.mesh.morphTargetInfluences[v.mesh.morphTargetDictionary[name]] -
                value,
            ) < 2e-6,
            'Original pre-IK morph ' + name,
          );
        const bar = v.source.scene.getObjectByName('barbell');
        assert(
          bar
            .getWorldPosition(new Vector3())
            .add(new Vector3(0, -0.008360867388546467, 0))
            .distanceTo(new Vector3(...py.equipment[row.id][f].translation)) <
            2e-6,
        );
      }
    } finally {
      v.close();
    }
    const original = await sharedVirtual(row.id);
    try {
      original.sample(2);
      const bones = original.source.scene.getObjectsByProperty('isBone', true),
        before = bones.map((b) => [...b.position, ...b.quaternion, ...b.scale]);
      const restore = adjustRearBarSource(original.source, row.construction);
      restore();
      assert.deepEqual(
        bones.map((b) => [...b.position, ...b.quaternion, ...b.scale]),
        before,
      );
    } finally {
      original.close();
    }
  }
});
test('real physical checker rejects unchanged/no-placement and excessive bar offset without gate changes', async () => {
  const row = plan.results[0];
  for (const offset of [
    [0, 0, 0],
    row.construction.chestOffset.map((x) => x * 5),
  ]) {
    const result = await measureShared(
      row.id,
      await rearBarVirtual(row.id, {
        ...row.construction,
        chestOffset: offset,
      }),
    );
    assert(result.failures.length);
  }
  assert.throws(
    () =>
      exactElbow(
        new Vector3(),
        new Vector3(1, 0, 0),
        new Vector3(1, 1, 0),
        new Vector3(4, 0, 0),
      ),
    /unreachable/,
  );
});
test('independent manifest consumer exact selection/source/folder schema refuses copied IDs and dropped bindings', () => {
  const m = {
    schema: 'kimorel.rear-bar/v1',
    selection: py.selection,
    inventory: py.selection,
    exercises: Object.fromEntries(rearBarIds.map((id) => [id, {}])),
    sources: Object.fromEntries(
      [
        ...Object.keys(plan.sources),
        'pipeline/character-v2/build_rear_bar.py',
        'pipeline/character-v2/rear_bar.py',
        'pipeline/character-v2/rear-bar-plan.json',
        'scripts/character-v2-rear-bar-qa.mjs',
      ].map((k) => [k, 'hash']),
    ),
    contactCorrections: Object.fromEntries(
      plan.results.map((r) => [r.id, declaration(r)]),
    ),
    inputBody: { 'character.glb': plan.bodySha256 },
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
  };
  assertManifestIdentity(m, plan);
  for (const mutate of [
    (x) => (x.schema = 'kimorel.shared-loads/v1'),
    (x) =>
      (x.selection = [
        { ...x.selection[0], id: 'barbell-front-squat' },
        x.selection[1],
      ]),
    (x) => delete x.sources['scripts/character-v2-rear-bar.mjs'],
    (x) => (x.contactCorrections[rearBarIds[0]].chestOffset = [0, 0, 0]),
  ]) {
    const bad = JSON.parse(JSON.stringify(m));
    mutate(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
});
test(
  'actual native binding and both physical original-source/raw proofs',
  { skip: !actual },
  async () => {
    await validateBinding();
    for (const id of rearBarIds)
      await validateActual(id, await readFile(folder + id + '.glb'));
  },
);
test(
  'actual exact independent original/corrected Python source proof',
  { skip: !actual },
  () => {
    execFileSync(
      process.execPath,
      ['scripts/character-v2-rear-bar-source-proof.mjs', '--check'],
      { env: process.env, stdio: 'pipe' },
    );
  },
);
