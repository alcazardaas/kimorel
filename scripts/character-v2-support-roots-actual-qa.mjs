/** Supplemental direct original-envelope and stationary-leg proof, no authoring mutation. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { correctedJoints } from './character-v2-support-root-virtual.mjs';
import {
  validateSupportRootExercise,
  validateSupportRootBinding,
  supportRootFolder,
} from './character-v2-support-root-qa.mjs';
export async function validateSupportRootTrajectories(id, bytes) {
  const plan = JSON.parse(
      await readFile('pipeline/character-v2/support-root-plan.json'),
    ),
    row = plan.results.find((r) => r.id === id);
  assert(row && !row.failures.length);
  const g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
    mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    v = await virtualRetarget(id),
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  let maximumOriginalMorphError = 0,
    maximumDeclaredJointError = 0,
    maximumStationaryFootError = 0,
    maximumLegLengthError = 0,
    minimumReachMargin = Infinity,
    maximumLeftFootTravel = 0,
    maximumRightFootTravel = 0;
  const first = new Map();
  try {
    for (let frame = 0; frame <= 120; frame++) {
      v.sample(frame / 30);
      a.paused = false;
      a.enabled = true;
      mixer.setTime(frame / 30);
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary))
        maximumOriginalMorphError = Math.max(
          maximumOriginalMorphError,
          Math.abs(
            mesh.morphTargetInfluences[index] -
              v.mesh.morphTargetInfluences[v.mesh.morphTargetDictionary[name]],
          ),
        );
      const { joints, ik } = correctedJoints(
        v.source.scene,
        row.rootY,
        row.pinRight,
      );
      if (ik) minimumReachMargin = Math.min(minimumReachMargin, ik.reachMargin);
      for (const [name, j] of joints) {
        const actual = g.scene
            .getObjectByName(name)
            .getWorldPosition(new Vector3()),
          expected = j.position
            .clone()
            .add(new Vector3(0, -0.008360867388546467, 0));
        maximumDeclaredJointError = Math.max(
          maximumDeclaredJointError,
          actual.distanceTo(expected),
        );
      }
      for (const side of ['left', 'right']) {
        const foot = g.scene
          .getObjectByName(side + '_foot')
          .getWorldPosition(new Vector3());
        if (frame === 0) first.set(side, foot.clone());
        const travel = foot.distanceTo(first.get(side));
        if (side === 'left')
          maximumLeftFootTravel = Math.max(maximumLeftFootTravel, travel);
        else maximumRightFootTravel = Math.max(maximumRightFootTravel, travel);
      }
      if (row.pinRight) {
        const target = v.source.scene
          .getObjectByName('right_foot')
          .getWorldPosition(new Vector3())
          .add(new Vector3(0, -0.008360867388546467, 0));
        maximumStationaryFootError = Math.max(
          maximumStationaryFootError,
          target.distanceTo(
            g.scene
              .getObjectByName('right_foot')
              .getWorldPosition(new Vector3()),
          ),
        );
        for (const [a, b] of [
          ['right_thigh', 'right_shin'],
          ['right_shin', 'right_foot'],
        ])
          maximumLegLengthError = Math.max(
            maximumLegLengthError,
            Math.abs(
              v.source.scene
                .getObjectByName(a)
                .getWorldPosition(new Vector3())
                .distanceTo(
                  v.source.scene
                    .getObjectByName(b)
                    .getWorldPosition(new Vector3()),
                ) -
                g.scene
                  .getObjectByName(a)
                  .getWorldPosition(new Vector3())
                  .distanceTo(
                    g.scene.getObjectByName(b).getWorldPosition(new Vector3()),
                  ),
            ),
          );
      }
    }
  } finally {
    v.close();
    mixer.stopAllAction();
    mixer.uncacheRoot(g.scene);
  }
  assert(
    maximumOriginalMorphError < 2e-6,
    'Original source morph envelope changed',
  );
  assert(
    maximumDeclaredJointError < 2e-5,
    'Declared source joint/handedness trajectory changed',
  );
  assert(maximumStationaryFootError < 2e-5, 'Stationary right foot moved');
  assert(
    maximumLegLengthError < 2e-5,
    'Stationary-leg IK segment length changed',
  );
  if (row.pinRight) {
    assert(minimumReachMargin > 0.03, 'Unreachable stationary-leg IK');
    assert(maximumRightFootTravel < 2e-5, 'Fixed right foot moved');
    assert(
      maximumLeftFootTravel > 0.1,
      'Left knee-extension choreography frozen',
    );
  } else
    assert(
      maximumLeftFootTravel > 0.2 && maximumRightFootTravel > 0.2,
      'Step-up choreography frozen',
    );
  return {
    id,
    samples: 121,
    maximumOriginalMorphError,
    maximumDeclaredJointError,
    maximumStationaryFootError,
    maximumLegLengthError,
    minimumReachMargin: Number.isFinite(minimumReachMargin)
      ? minimumReachMargin
      : null,
    maximumLeftFootTravel,
    maximumRightFootTravel,
  };
}
export async function supportRootsReport() {
  const m = await validateSupportRootBinding(),
    results = [];
  for (const row of m.selection) {
    const bytes = await readFile(supportRootFolder + row.id + '.glb');
    results.push({
      id: row.id,
      coreAndPhysical: await validateSupportRootExercise(row.id, bytes),
      originalMorphAndTrajectory: await validateSupportRootTrajectories(
        row.id,
        bytes,
      ),
    });
  }
  return {
    status: 'actual-engineering-pass',
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
    supplementalQaSha256: createHash('sha256')
      .update(
        await readFile('scripts/character-v2-support-roots-actual-qa.mjs'),
      )
      .digest('hex'),
    sources: m.sources,
    results,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const r = await supportRootsReport();
  await writeFile(
    supportRootFolder + 'qa-report.json',
    JSON.stringify(r, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log(JSON.stringify(r));
}
