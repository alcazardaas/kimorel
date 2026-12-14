/** Actual animated corruption fixtures; no native or report writes. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, access } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ids, adjustSource } from './character-v2-bench-press.mjs';
import { measure } from './character-v2-bench-press-native-contact.mjs';
import { actualPropBoxes } from './character-v2-shared-loads-qa.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { folder } from './character-v2-bench-press-qa.mjs';
import { assertPikeByteBoundary as assertByteBoundary } from './character-v2-pike-byte-proof.mjs';
import { skinLayout } from './character-v2-pike-byte-proof.mjs';
import { validateRetargetExercise } from './character-v2-load-stance-core-qa.mjs';
const actual = await access(folder + 'manifest.json').then(
  () => true,
  () => false,
);
const plan = JSON.parse(
  await readFile('pipeline/character-v2/bench-press-plan.json'),
);
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
test(
  'actual lossless body boundary rejects JSON and POSITION corruptions',
  { skip: !actual },
  async () => {
    for (const id of ids) {
      const before = await readFile(folder + id + '-prepatch.glb'),
        after = await readFile(folder + id + '.glb');
      assert.equal((await assertByteBoundary(before, after)).positions, 26939);
      const json = Buffer.from(after);
      json[20] ^= 1;
      await assert.rejects(assertByteBoundary(before, json), /Non-target/);
      const position = Buffer.from(after);
      position[skinLayout(before).positions.offset] ^= 1;
      await assert.rejects(assertByteBoundary(before, position), /Non-target/);
    }
  },
);
test(
  'real animated bar displacement reaches physical grip and back-contact rejection',
  { skip: !actual },
  async () => {
    for (const id of ids) {
      const g = await load(await readFile(folder + id + '.glb')),
        source = await load(await readFile('assets/exercises/' + id + '.glb'));
      const track = g.animations[0].tracks.find(
        (t) => t.name === 'barbell.position',
      );
      assert(track, 'Actual independent animated bar track');
      for (let i = 2; i < track.values.length; i += 3) track.values[i] -= 0.08;
      const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
        mixer = new AnimationMixer(g.scene),
        a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
      a.clampWhenFinished = true;
      a.play();
      const result = await measure({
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
      assert(result.failures.includes('Physical grip marker5mm drift'));
      assert(
        result.failures.includes(
          'Fixed chest-front vertex/finite closed shaft35mm contact',
        ),
      );
      assert(result.maximumContactGap > 0.035);
    }
  },
);
test(
  'real animated shoulder morph corruption rejects ORIGINAL pre-arm-IK envelope',
  { skip: !actual },
  async () => {
    for (const row of plan.results) {
      const before = await readFile(folder + row.id + '.glb'),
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
        validateRetargetExercise(row.id, bad, {
          referenceBytes: await readFile(
            'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
          ),
          profile: {},
          sourceAdjust: (g) => adjustSource(g, row.construction),
        }),
        /pose-derived morph envelope/,
      );
    }
  },
);

test(
  'actual displaced fixed bench reaches raised-support physical rejection',
  { skip: !actual },
  async () => {
    const id = ids[0],
      g = await load(await readFile(folder + id + '.glb')),
      source = await load(await readFile('assets/exercises/' + id + '.glb'));
    const bench = g.scene.getObjectByName('equipment_flat-bench');
    assert(bench);
    bench.position.y -= 0.1;
    const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
      mixer = new AnimationMixer(g.scene),
      a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    const result = await measure({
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
      updateContext(context) {
        context.actualPropBoxes = actualPropBoxes(g.scene, profiles[id]);
      },
      close() {
        mixer.stopAllAction();
        mixer.uncacheRoot(g.scene);
      },
    });
    assert(result.failures.includes('Raised anatomical support35mm gap'));
  },
);
