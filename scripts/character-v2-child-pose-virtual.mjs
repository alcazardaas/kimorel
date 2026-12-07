/** Bilateral WORLD foot pitch and uniform root; every other canonical joint is fixed. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
const datum = new Vector3(0, -0.008360867388546467, 0);
export const childPoseId = 'childs-pose';
export function childPoseJoints(scene, rootY, footPitch) {
  assert(Number.isFinite(rootY) && Number.isFinite(footPitch));
  const bones = scene.getObjectsByProperty('isBone', true);
  const joints = new Map(
    bones.map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  for (const [name, j] of joints) {
    if (name !== 'root') j.position.y += rootY;
    if (name === 'left_foot' || name === 'right_foot')
      j.rotation.premultiply(
        new Quaternion().setFromAxisAngle(
          new Vector3(1, 0, 0),
          footPitch - Math.PI,
        ),
      );
  }
  return { joints };
}
export async function childPoseVirtual(id, rootY, footPitch) {
  assert.equal(id, childPoseId);
  const v = await virtualRetarget(id),
    base = v.sample,
    bones = [...v.mesh.skeleton.bones].sort((a, b) => {
      const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
      return depth(a) - depth(b);
    }),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    base(time);
    const { joints } = childPoseJoints(v.source.scene, rootY, footPitch);
    const desired = new Map();
    for (const b of bones) {
      const j = joints.get(b.name);
      let world;
      if (j)
        world = new Matrix4().compose(
          j.position.clone().add(datum),
          j.rotation
            .clone()
            .multiply(new Quaternion().setFromRotationMatrix(rest.get(b.name))),
          new Vector3(1, 1, 1),
        );
      else if (desired.has(b.parent.name))
        world = desired
          .get(b.parent.name)
          .clone()
          .multiply(rest.get(b.parent.name).clone().invert())
          .multiply(rest.get(b.name));
      else world = rest.get(b.name).clone();
      desired.set(b.name, world);
      const parent = desired.get(b.parent?.name) ?? b.parent.matrixWorld;
      parent
        .clone()
        .invert()
        .multiply(world)
        .decompose(b.position, b.quaternion, b.scale);
      b.updateMatrix();
      b.updateMatrixWorld(true);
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
