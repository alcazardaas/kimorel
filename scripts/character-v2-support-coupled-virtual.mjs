/** Coupled knee-fixed shin-sphere and world foot pitch; original source is read-only. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
const datum = new Vector3(0, -0.008360867388546467, 0);
export const coupledId = 'half-kneeling-hip-flexor-stretch';
export function coupledJoints(scene, footPitch) {
  assert(Number.isFinite(footPitch));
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
  const knee = joints.get('right_shin'),
    foot = joints.get('right_foot');
  const old = foot.position.clone(),
    length = knee.position.distanceTo(old);
  const vertical = 0;
  assert(old.z < knee.position.z, 'Original posterior ankle branch changed');
  foot.position.set(
    knee.position.x,
    knee.position.y,
    knee.position.z - Math.sqrt(length * length - vertical * vertical),
  );
  knee.rotation.premultiply(
    new Quaternion().setFromUnitVectors(
      old.sub(knee.position).normalize(),
      foot.position.clone().sub(knee.position).normalize(),
    ),
  );
  foot.rotation.premultiply(
    new Quaternion().setFromAxisAngle(
      new Vector3(1, 0, 0),
      footPitch - Math.PI,
    ),
  );
  return { joints, length };
}
export async function supportCoupledVirtual(id, footPitch) {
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
    const { joints } = coupledJoints(v.source.scene, footPitch);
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
