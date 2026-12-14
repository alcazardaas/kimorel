/** Genuine reimported-body corruption: remove declared arcs without exporting or editing bytes. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { benchVirtual } from './character-v2-bench-press.mjs';
import { measure } from './character-v2-bench-press-native-contact.mjs';
import { actualPropBoxes } from './character-v2-shared-loads-qa.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
const id = 'barbell-bench-press';
test('removing both declared source arcs from the actual body/bar reaches original raised-support failure', async () => {
  const bytes = await readFile(
      'pipeline/character-v2/catalog-v2-bench-press-1/' + id + '.glb',
    ),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    bar = g.scene.getObjectByName('barbell'),
    original = await benchVirtual(),
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  const depth = (b) => (b.parent?.isBone ? 1 + depth(b.parent) : 0),
    bones = [...mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b));
  const result = await measure({
    actual: g,
    source: original.source,
    mesh,
    actualExport: true,
    sample(t) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(t);
      g.scene.updateMatrixWorld(true);
      original.sample(t);
      const desired = new Map(
        original.mesh.skeleton.bones.map((b) => [
          b.name,
          b.matrixWorld.clone(),
        ]),
      );
      for (const b of bones) {
        assert(desired.has(b.name));
        b.parent.matrixWorld
          .clone()
          .invert()
          .multiply(desired.get(b.name))
          .decompose(b.position, b.quaternion, b.scale);
        b.updateMatrix();
        b.updateMatrixWorld(true);
      }
      const matrix = original.source.scene
        .getObjectByName('barbell')
        .matrixWorld.clone();
      matrix.elements[13] -= 0.008360867388546467;
      bar.parent.matrixWorld
        .clone()
        .invert()
        .multiply(matrix)
        .decompose(bar.position, bar.quaternion, bar.scale);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    updateContext(context) {
      context.actualPropBoxes = actualPropBoxes(g.scene, profiles[id]);
    },
    close() {
      original.close();
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    },
  });
  assert(result.failures.includes('Raised anatomical support35mm gap'));
  assert(result.maximumSupportGap > 0.035);
  assert(result.maximumContactGap < 0.035);
});
