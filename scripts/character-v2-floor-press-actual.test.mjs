/** Genuine actual-artifact negatives; no native jobs or artifact mutation. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ids, measure, adjustSource } from './character-v2-floor-press.mjs';
import { folder, validateActual } from './character-v2-floor-press-qa.mjs';
import {
  assertPikeByteBoundary as boundary,
  skinLayout,
} from './character-v2-pike-byte-proof.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
const actual = await access(folder + 'manifest.json').then(
    () => true,
    () => false,
  ),
  id = ids[0],
  row = JSON.parse(
    await readFile('pipeline/character-v2/floor-press-plan.json'),
  ).results[0];
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
test(
  'actual raw boundary rejects non-target JSON/POSITION bytes',
  { skip: !actual },
  async () => {
    const before = await readFile(folder + id + '-prepatch.glb'),
      after = await readFile(folder + id + '.glb');
    assert.equal((await boundary(before, after)).positions, 26939);
    for (const offset of [20, skinLayout(before).positions.offset]) {
      const bad = Buffer.from(after);
      bad[offset] ^= 1;
      await assert.rejects(boundary(before, bad), /Non-target/);
    }
  },
);
test(
  'actual animated dumbbell displacement reaches original real hand-handle8mm gate',
  { skip: !actual },
  async () => {
    const g = await load(await readFile(folder + id + '.glb')),
      source = await load(await readFile('assets/exercises/' + id + '.glb')),
      track = g.animations[0].tracks.find(
        (t) => t.name === 'left_hand_dumbbell.position',
      );
    assert(track);
    for (let i = 1; i < track.values.length; i += 3) track.values[i] += 0.1;
    const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
      mixer = new AnimationMixer(g.scene),
      a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    const r = await measure({
      actual: g,
      source,
      mesh,
      actualExport: true,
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
    assert(r.failures.includes('Actual hand/handle 8mm gap'));
    assert(r.maximumGripGap > 0.008);
  },
);
test(
  'actual morph corruption rejects original canonical envelope',
  { skip: !actual },
  async () => {
    const before = await readFile(folder + id + '.glb'),
      bad = Buffer.from(before),
      doc = JSON.parse(before.subarray(20, 20 + before.readUInt32LE(12))),
      bin = 28 + before.readUInt32LE(12),
      channel = doc.animations[0].channels.find(
        (c) => c.target.path === 'weights',
      );
    assert(channel);
    const acc =
        doc.accessors[doc.animations[0].samplers[channel.sampler].output],
      view = doc.bufferViews[acc.bufferView],
      offset = bin + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    assert.equal(acc.componentType, 5126);
    for (let i = 0; i < acc.count; i += 2)
      bad.writeFloatLE(0.5, offset + i * 4);
    await assert.rejects(
      validateRetargetExercise(id, bad, {
        referenceBytes: await readFile(
          'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
        ),
        profile: {},
        sourceAdjust: (g) => adjustSource(g, row),
      }),
      /pose-derived morph envelope/,
    );
  },
);
test(
  'actual source-correction removal and wrong canonical ID are rejected',
  { skip: !actual },
  async () => {
    const bytes = await readFile(folder + id + '.glb');
    await assert.rejects(
      validateActual('floor-press', bytes),
      /Unsupported canonical/,
    );
    await assert.rejects(
      validateRetargetExercise(id, bytes, {
        referenceBytes: await readFile(
          'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
        ),
        profile: {},
      }),
    );
  },
);
