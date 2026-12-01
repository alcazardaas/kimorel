import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadedVirtual } from './character-v2-loaded-virtual.mjs';
test('closed pilot grip preflight matches actual unchanged repaired press skin', async () => {
  const v = await loadedVirtual('dumbbell-shoulder-press'),
    bytes = await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/dumbbell-shoulder-press.glb',
    );
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  try {
    for (const t of [0, 1, 2, 3, 4]) {
      const p = v.sample(t);
      a.paused = false;
      a.enabled = true;
      mixer.setTime(t);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      let error = 0;
      for (let i = 0; i < p.length; i++)
        error = Math.max(
          error,
          p[i].distanceTo(
            mesh
              .getVertexPosition(i, new Vector3())
              .applyMatrix4(mesh.matrixWorld),
          ),
        );
      assert(error < 2e-5, 'Closed grip full-skin disagreement: ' + error);
    }
  } finally {
    v.close();
    mixer.stopAllAction();
    mixer.uncacheRoot(g.scene);
  }
});
