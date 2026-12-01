/** Read-only pilot-closed-grip preflight; never substitutes virtual bytes for exports. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3, Matrix4, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { virtualRetarget, bodyFile } from './character-v2-virtual-retarget.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
export const pilotGripFile =
  'pipeline/character-v2/exercise-pilot/dumbbell-shoulder-press.glb';
const bytes = await readFile(pilotGripFile),
  g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
const mixer = new AnimationMixer(g.scene),
  a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
a.clampWhenFinished = true;
a.play();
mixer.setTime(0);
g.scene.updateMatrixWorld(true);
const closed = new Map(
  g.scene
    .getObjectsByProperty('isBone', true)
    .filter((b) => /_(?:1|2|3)$/.test(b.name))
    .map((b) => [
      b.name,
      {
        position: b.position.clone(),
        quaternion: b.quaternion.clone(),
        scale: b.scale.clone(),
      },
    ]),
);
assert.equal(closed.size, 30, 'Expected exact pilot digit identities');
mixer.stopAllAction();
mixer.uncacheRoot(g.scene);
export async function loadedVirtual(id) {
  const v = await virtualRetarget(id),
    base = v.sample,
    hands = profiles[id].equipmentHands ?? ['left', 'right'];
  v.sample = (time) => {
    base(time);
    for (const [name, pose] of closed) {
      if (!hands.includes(name.split('_')[0])) continue;
      const bone = v.actual.scene.getObjectByName(name);
      assert(bone);
      bone.position.copy(pose.position);
      bone.quaternion.copy(pose.quaternion);
      bone.scale.copy(pose.scale);
    }
    v.actual.scene.updateMatrixWorld(true);
    v.mesh.skeleton.update();
    return Array.from({ length: 26939 }, (_, i) =>
      v.mesh
        .getVertexPosition(i, new Vector3())
        .applyMatrix4(v.mesh.matrixWorld),
    );
  };
  return v;
}
export function dumbbellTransform(canonicalScene, side) {
  const hand = canonicalScene.getObjectByName(side + '_hand');
  assert(hand);
  const q = hand.getWorldQuaternion(new Quaternion());
  return new Matrix4().compose(
    new Vector3(side === 'left' ? 0.02 : -0.02, -0.055, 0.005)
      .applyQuaternion(q)
      .add(hand.getWorldPosition(new Vector3()))
      .add(new Vector3(0, -0.008360867388546467, 0)),
    q,
    new Vector3(1, 1, 1),
  );
}

export async function pilotGripBasis() {
  const bytes = await readFile(bodyFile),
    neutral = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
  return Object.fromEntries(
    [...closed].map(([name, pose]) => {
      const bone = neutral.scene.getObjectByName(name);
      assert(bone);
      bone.updateMatrix();
      const local = new Matrix4().compose(
        pose.position,
        pose.quaternion,
        pose.scale,
      );
      return [name, bone.matrix.clone().invert().multiply(local).toArray()];
    }),
  );
}
