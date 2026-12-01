/** Direct actual-scene load volumes; complements frozen source/rest-basis proof. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  profiles,
  semanticDomains,
  measureDumbbells,
} from './character-v2-loaded-contracts.mjs';
import {
  standingLoadsFolder,
  validateStandingLoad,
  validateStandingLoadsBinding,
} from './character-v2-standing-loads-qa.mjs';
export async function validateActualLoadVolumes(id, bytes) {
  const g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
    mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    domains = semanticDomains(mesh),
    hands = profiles[id].equipmentHands ?? ['left', 'right'];
  const loads = Object.fromEntries(
    hands.map((side) => {
      const object = g.scene.getObjectByName(side + '_hand_dumbbell');
      assert(
        object?.isMesh && !object.isSkinnedMesh,
        'Missing actual physical load side',
      );
      return [side, object];
    }),
  );
  const mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  let maximumActualHandGap = 0,
    minimumActualHeadClearance = Infinity,
    maximumActualNonGripPenetration = 0;
  try {
    for (let f = 0; f <= 120; f++) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(f / 30);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      const points = Array.from({ length: 26939 }, (_, i) =>
          mesh
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(mesh.matrixWorld),
        ),
        transforms = Object.fromEntries(
          Object.entries(loads).map(([side, object]) => [
            side,
            object.matrixWorld.clone(),
          ]),
        ),
        r = measureDumbbells(points, transforms, domains);
      maximumActualHandGap = Math.max(maximumActualHandGap, r.maximumGripGap);
      minimumActualHeadClearance = Math.min(
        minimumActualHeadClearance,
        r.minimumHeadClearance,
      );
      maximumActualNonGripPenetration = Math.max(
        maximumActualNonGripPenetration,
        r.maximumBodyPenetration,
      );
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(g.scene);
  }
  assert(
    maximumActualHandGap < 0.008,
    'Actual physical hand/handle gap: ' + maximumActualHandGap,
  );
  assert(
    minimumActualHeadClearance > 0.002,
    'Actual physical head clearance: ' + minimumActualHeadClearance,
  );
  assert(
    maximumActualNonGripPenetration <= 0.015,
    'Actual physical non-grip penetration: ' + maximumActualNonGripPenetration,
  );
  return {
    samples: 121,
    actualLoadNames: Object.values(loads).map((o) => o.name),
    maximumActualHandGap,
    minimumActualHeadClearance,
    maximumActualNonGripPenetration,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const m = await validateStandingLoadsBinding();
  for (const row of m.selection) {
    const bytes = await readFile(standingLoadsFolder + row.id + '.glb');
    console.log(
      JSON.stringify({
        ...(await validateStandingLoad(row.id, bytes)),
        actualPhysicalVolumes: await validateActualLoadVolumes(row.id, bytes),
      }),
    );
  }
}
