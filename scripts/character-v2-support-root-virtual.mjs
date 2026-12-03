/** One declared root/optional stationary-right-foot IK transform; no source mutation. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
const datum = new Vector3(0, -0.008360867388546467, 0);
export function pinnedKnee(hip, knee, foot, rootY) {
  const offset = new Vector3(0, rootY, 0),
    start = hip.clone().add(offset),
    target = foot.clone(),
    upper = hip.distanceTo(knee),
    lower = knee.distanceTo(foot),
    axis = target.clone().sub(start),
    distance = axis.length();
  assert(
    distance > Math.abs(upper - lower) && distance < upper + lower,
    'Fixed-foot IK target unreachable',
  );
  axis.divideScalar(distance);
  const pole = knee.clone().add(offset).sub(start);
  pole.addScaledVector(axis, -pole.dot(axis));
  assert(pole.length() > 1e-8, 'Degenerate source knee bend plane');
  pole.normalize();
  const along =
      (upper * upper - lower * lower + distance * distance) / (2 * distance),
    height = Math.sqrt(upper * upper - along * along),
    joint = start
      .clone()
      .addScaledVector(axis, along)
      .addScaledVector(pole, height);
  return {
    hip: start,
    knee: joint,
    foot: target,
    upper,
    lower,
    distance,
    reachMargin: Math.min(
      distance - Math.abs(upper - lower),
      upper + lower - distance,
    ),
  };
}
export function correctedJoints(scene, rootY, pinRight) {
  const bones = scene.getObjectsByProperty('isBone', true),
    joints = new Map(
      bones.map((b) => [
        b.name,
        {
          position: b.getWorldPosition(new Vector3()),
          rotation: b.getWorldQuaternion(new Quaternion()),
        },
      ]),
    );
  let ik = null;
  if (pinRight) {
    const h = joints.get('right_thigh'),
      k = joints.get('right_shin'),
      f = joints.get('right_foot');
    ik = pinnedKnee(h.position, k.position, f.position, rootY);
    h.rotation.premultiply(
      new Quaternion().setFromUnitVectors(
        k.position.clone().sub(h.position).normalize(),
        ik.knee.clone().sub(ik.hip).normalize(),
      ),
    );
    k.rotation.premultiply(
      new Quaternion().setFromUnitVectors(
        f.position.clone().sub(k.position).normalize(),
        ik.foot.clone().sub(ik.knee).normalize(),
      ),
    );
  }
  for (const [name, j] of joints) if (name !== 'root') j.position.y += rootY;
  if (ik) {
    joints.get('right_shin').position.copy(ik.knee);
    joints.get('right_foot').position.copy(ik.foot);
  }
  return { joints, ik };
}
export async function supportRootVirtual(id, rootY, pinRight = false) {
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
    const { joints, ik } = correctedJoints(v.source.scene, rootY, pinRight);
    if (ik)
      v.minimumReachMargin = Math.min(v.minimumReachMargin, ik.reachMargin);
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
