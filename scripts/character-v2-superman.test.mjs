import { Buffer } from 'node:buffer';
import {
  assertPikeByteBoundary as assertByteBoundary,
  skinLayout,
} from './character-v2-pike-byte-proof.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Vector3, Quaternion, AnimationMixer, LoopOnce } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  derive,
  supermanVirtual,
  measure,
  datum,
  adjustSource,
} from './character-v2-superman.mjs';
import {
  validateActual,
  validateBinding,
  assertManifestIdentity,
  folder,
} from './character-v2-superman-qa.mjs';
test('native consumer rejects copied IDs, missing causal bindings and changed corrections', async () => {
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/superman-plan.json'),
  );
  const row = {
    id: 'superman',
    clip: 'rep',
    kind: 'repetition',
    v1File: 'assets/exercises/superman.glb',
    v1Sha256: plan.sources['assets/exercises/superman.glb'],
    source: 'pipeline/character/motion_mobility.py',
    sourceSha256: plan.sources['pipeline/character/motion_mobility.py'],
  };
  const m = {
    schema: 'kimorel.superman/v1',
    selection: [row],
    inventory: [row],
    exercises: { superman: {} },
    toolchain: { blender: '5.2.4 LTS', buildHash: 'cd5dc428cce1' },
    inputBody: { 'character.glb': plan.bodySha256 },
    sources: {
      ...plan.sources,
      'pipeline/character-v2/build_superman_contact.py': 'bound',
      'pipeline/character-v2/superman_contact.py': 'bound',
      'pipeline/character-v2/superman-plan.json': 'bound',
      'scripts/character-v2-superman-qa.mjs': 'bound',
    },
    contactCorrections: {
      superman: {
        rootY: plan.results[0].rootY,
        pitch: plan.results[0].pitch,
        morphReference: 'original-canonical-before-placement',
      },
    },
  };
  assertManifestIdentity(m, plan);
  for (const change of [
    (x) => {
      x.selection[0].id = 'childs-pose';
    },
    (x) => {
      delete x.sources['assets/exercises/superman.glb'];
    },
    (x) => {
      x.contactCorrections.superman.pitch = 0;
    },
    (x) => {
      x.selection[0].kind = 'hold';
    },
    (x) => {
      x.inventory = [];
    },
  ]) {
    const bad = JSON.parse(JSON.stringify(m));
    change(bad);
    assert.throws(() => assertManifestIdentity(bad, plan));
  }
});
test('complete121 original conflict and independently rederived spine/root placement', async () => {
  const p = JSON.parse(
    await readFile('pipeline/character-v2/superman-plan.json'),
  );
  assert.deepEqual(await derive(), p.results[0]);
  assert(
    p.results[0].original.rootInterval.lower >
      p.results[0].original.rootInterval.upper,
  );
  assert.deepEqual(p.results[0].failures, []);
  assert.equal(p.results[0].patchVertices, 72);
});
test('Python canonical/source JS agree across121 phases with original morphs and exact segments', async () => {
  const p = JSON.parse(
    await readFile('pipeline/character-v2/superman-plan.json'),
  ).results[0];
  const frames = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/superman_contact.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps(m.frames('superman')))",
      ],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    ),
  );
  const v = await supermanVirtual(p.rootY, p.pitch);
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const restore = adjustSource(v.source, p);
      try {
        for (const [name, j] of Object.entries(frames[f].joints)) {
          const b = v.source.scene.getObjectByName(name);
          assert(
            b
              .getWorldPosition(new Vector3())
              .distanceTo(new Vector3(...j.position)) < 2e-6,
          );
          assert(
            1 -
              Math.abs(
                b
                  .getWorldQuaternion(new Quaternion())
                  .dot(new Quaternion(...j.rotation)),
              ) <
              2e-6,
          );
        }
        for (const [name, value] of Object.entries(frames[f].morphWeights))
          assert(
            Math.abs(
              v.mesh.morphTargetInfluences[v.mesh.morphTargetDictionary[name]] -
                value,
            ) < 2e-6,
          );
      } finally {
        restore();
      }
    }
  } finally {
    v.close();
  }
  assert.equal(datum.y, -0.008360867388546467);
});
test('wrong root reaches unchanged whole-skin/support physical rejection', async () => {
  const p = JSON.parse(
    await readFile('pipeline/character-v2/superman-plan.json'),
  ).results[0];
  assert(
    (
      await measure(await supermanVirtual(p.rootY - 0.02, p.pitch))
    ).failures.includes('Whole-skin floor penetration'),
  );
  assert(
    (
      await measure(await supermanVirtual(p.rootY + 0.02, p.pitch))
    ).failures.includes('Original pelvisFront support'),
  );
});
let actual = true;
try {
  await access(folder + 'manifest.json');
} catch {
  actual = false;
}
test(
  'actual native binding/raw/source/morph/full121 physical gates',
  { skip: !actual },
  async () => {
    await validateBinding();
    assert.deepEqual(
      (await validateActual(await readFile(folder + 'superman.glb'))).failures,
      [],
    );
  },
);

test(
  'actual native-byte boundary independently rejects JSON and POSITION changes',
  { skip: !actual },
  async () => {
    const before = await readFile(folder + 'superman' + '-prepatch.glb'),
      after = await readFile(folder + 'superman' + '.glb');
    const proof = await assertByteBoundary(before, after);
    assert.equal(proof.positions, 26939);
    const corrupted = Buffer.from(after);
    corrupted[20] ^= 1;
    await assert.rejects(assertByteBoundary(before, corrupted), /Non-target/);
    const layout = skinLayout(before);
    const inactive = Buffer.from(after);
    inactive[layout.positions.offset] ^= 1;
    await assert.rejects(assertByteBoundary(before, inactive), /Non-target/);
  },
);

test(
  'actual animated root corruption reaches unchanged penetration and support gates',
  { skip: !actual },
  async () => {
    const bytes = await readFile(folder + 'superman.glb');
    for (const [shift, failure] of [
      [-0.02, 'Whole-skin floor penetration'],
      [0.02, 'Original pelvisFront support'],
    ]) {
      const g = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        '',
      );
      const track = g.animations[0].tracks.find(
        (t) => t.name === 'pelvis.position',
      );
      assert(track, 'Missing animated semantic pelvis translation');
      for (let i = 1; i < track.values.length; i += 3) track.values[i] += shift;
      const mixer = new AnimationMixer(g.scene),
        action = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1),
        mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
      action.clampWhenFinished = true;
      action.play();
      const result = await measure({
        actual: g,
        mesh,
        sample(time) {
          action.paused = false;
          action.enabled = true;
          mixer.setTime(time);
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
      assert(result.failures.includes(failure), JSON.stringify(result));
    }
  },
);

test(
  'actual animated hip morph corruption is rejected against ORIGINAL pre-IK envelope, not recomputed IK',
  { skip: !actual },
  async () => {
    const { validateRetargetExercise } =
      await import('./character-v2-load-stance-core-qa.mjs');
    const { adjustSource } = await import('./character-v2-superman.mjs');
    const before = await readFile(folder + 'superman' + '.glb'),
      bad = Buffer.from(before);
    const data = JSON.parse(before.subarray(20, 20 + before.readUInt32LE(12))),
      bin = 28 + before.readUInt32LE(12);
    const channel = data.animations[0].channels.find(
      (c) => c.target.path === 'weights',
    );
    assert(channel, 'Missing declared morph animation');
    const accessor =
        data.accessors[data.animations[0].samplers[channel.sampler].output],
      view = data.bufferViews[accessor.bufferView];
    assert.equal(accessor.componentType, 5126);
    const offset = bin + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    for (let i = 1; i < accessor.count; i += 2)
      bad.writeFloatLE(0.5, offset + i * 4);
    const plan = JSON.parse(
      await readFile('pipeline/character-v2/superman-plan.json'),
    );
    await assert.rejects(
      validateRetargetExercise('superman', bad, {
        referenceBytes: await readFile(
          'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
        ),
        profile: {},
        sourceAdjust: (g) => adjustSource(g, plan.results[0]),
      }),
      /pose-derived morph envelope/,
    );
  },
);
