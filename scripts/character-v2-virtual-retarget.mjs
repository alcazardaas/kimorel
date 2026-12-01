/** Read-only kinematic preflight on immutable v2 geometry. Not an exported asset. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export const bodyFile =
  'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb';
const load = (bytes) =>
  new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
export async function virtualRetarget(id) {
  const catalog = JSON.parse(
    await readFile('packages/data/src/exercises.json', 'utf8'),
  );
  const row = catalog.find((r) => r.id === id);
  assert(row);
  const source = await load(await readFile('assets/' + row.animation.file));
  const actual = await load(await readFile(bodyFile));
  source.scene.updateMatrixWorld(true);
  actual.scene.updateMatrixWorld(true);
  const mesh = actual.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
  const bones = [...mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b));
  const rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  const sourceBones = new Map(
    source.scene.getObjectsByProperty('isBone', true).map((b) => [b.name, b]),
  );
  const mixer = new AnimationMixer(source.scene),
    action = mixer.clipAction(source.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  function sample(time) {
    action.paused = false;
    action.enabled = true;
    mixer.setTime(time);
    source.scene.updateMatrixWorld(true);
    const desired = new Map();
    for (const bone of bones) {
      const src = sourceBones.get(bone.name),
        neutral = rest.get(bone.name);
      let world;
      if (src)
        world = new Matrix4().compose(
          src
            .getWorldPosition(new Vector3())
            .add(new Vector3(0, -0.008360867388546467, 0)),
          src
            .getWorldQuaternion(new Quaternion())
            .multiply(new Quaternion().setFromRotationMatrix(neutral)),
          new Vector3(1, 1, 1),
        );
      else if (desired.has(bone.parent.name))
        world = desired
          .get(bone.parent.name)
          .clone()
          .multiply(rest.get(bone.parent.name).clone().invert())
          .multiply(neutral);
      else world = neutral.clone();
      desired.set(bone.name, world);
      const parent = desired.get(bone.parent?.name) ?? bone.parent.matrixWorld;
      parent
        .clone()
        .invert()
        .multiply(world)
        .decompose(bone.position, bone.quaternion, bone.scale);
      bone.updateMatrix();
      bone.updateMatrixWorld(true);
    }
    actual.scene.updateMatrixWorld(true);
    mesh.skeleton.update();
    for (const [name, part, child, parent, onset, peak] of [
      ['shoulder-elevation-patch', 'upper_arm', 'forearm', 'chest', 25, 65],
      ['hip-flexion-patch', 'thigh', 'shin', 'pelvis', 20, 55],
    ]) {
      const angles = ['left', 'right'].map((side) => {
        const a = sourceBones.get(side + '_' + part),
          b = sourceBones.get(side + '_' + child),
          p = sourceBones.get(parent);
        const direction = b.position.clone();
        const relative = p
          .getWorldQuaternion(new Quaternion())
          .invert()
          .multiply(a.getWorldQuaternion(new Quaternion()));
        return direction.angleTo(direction.clone().applyQuaternion(relative));
      });
      const t = Math.max(
        0,
        Math.min(
          1,
          ((Math.max(...angles) * 180) / Math.PI - onset) / (peak - onset),
        ),
      );
      mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]] =
        t * t * (3 - 2 * t);
    }
    return Array.from(
      { length: mesh.geometry.attributes.position.count },
      (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
    );
  }
  return {
    actual,
    mesh,
    source,
    sample,
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(source.scene);
    },
  };
}
function depth(b) {
  return b.parent ? 1 + depth(b.parent) : 0;
}
export function meshEdges(mesh) {
  const p = mesh.geometry.attributes.position,
    index = mesh.geometry.index,
    seen = new Set(),
    result = [];
  for (let i = 0; i < index.count; i += 3)
    for (let k = 0; k < 3; k++) {
      const pair = [index.getX(i + k), index.getX(i + ((k + 1) % 3))].sort(
          (a, b) => a - b,
        ),
        key = pair.join(':');
      if (seen.has(key)) continue;
      seen.add(key);
      const rest = new Vector3()
        .fromBufferAttribute(p, pair[0])
        .distanceTo(new Vector3().fromBufferAttribute(p, pair[1]));
      if (rest >= 0.001) result.push({ pair, rest });
    }
  assert.equal(result.length, 78222);
  return result;
}
