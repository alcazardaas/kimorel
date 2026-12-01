import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
for (const [id, folder] of [
  ['cervical-rotation', 'catalog-v2-standing-articulation-1'],
  ['standing-hip-flexion', 'catalog-v2-basic-standing-1'],
])
  test(
    'virtual preflight agrees with actual unchanged export: ' + id,
    async () => {
      const v = await virtualRetarget(id),
        bytes = await readFile(
          'pipeline/character-v2/' + folder + '/' + id + '.glb',
        );
      const g = await new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        '',
      );
      const mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
        mixer = new AnimationMixer(g.scene),
        a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
      a.clampWhenFinished = true;
      a.play();
      try {
        assert.equal(meshEdges(v.mesh).length, 78222);
        for (const time of [0, 1, 2, 3, 4]) {
          const points = v.sample(time);
          a.paused = false;
          a.enabled = true;
          mixer.setTime(time);
          g.scene.updateMatrixWorld(true);
          mesh.skeleton.update();
          let error = 0;
          for (let i = 0; i < points.length; i++)
            error = Math.max(
              error,
              points[i].distanceTo(
                mesh
                  .getVertexPosition(i, new Vector3())
                  .applyMatrix4(mesh.matrixWorld),
              ),
            );
          assert(
            error < 2e-5,
            'Virtual/actual full-skin disagreement: ' + error,
          );
        }
      } finally {
        v.close();
        mixer.stopAllAction();
        mixer.uncacheRoot(g.scene);
      }
    },
  );
