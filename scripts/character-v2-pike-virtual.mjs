/** One uniform root with two exact pinned-ankle IK chains; ORIGINAL source morphs. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
export const pikeId = 'pike-push-up';
const datum = new Vector3(0, -0.008360867388546467, 0);
export function pikeJoints(scene, rootY) {
  assert(Number.isFinite(rootY) && rootY <= 0, 'Invalid pike root');
  const joints = new Map(
    scene.getObjectsByProperty('isBone', true).map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  const chains = [];
  for (const side of ['left', 'right']) {
    const h = joints.get(side + '_thigh'),
      k = joints.get(side + '_shin'),
      f = joints.get(side + '_foot');
    const ik = pinnedKnee(h.position, k.position, f.position, rootY);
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
    chains.push({ side, ...ik });
  }
  for (const [name, j] of joints) if (name !== 'root') j.position.y += rootY;
  for (const ik of chains) {
    joints.get(ik.side + '_shin').position.copy(ik.knee);
    joints.get(ik.side + '_foot').position.copy(ik.foot);
  }
  return { joints, chains };
}
export async function pikeVirtual(id, rootY) {
  assert.equal(id, pikeId);
  const v = await virtualRetarget(id),
    base = v.sample;
  const bones = [...v.mesh.skeleton.bones].sort((a, b) => {
    const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
    return depth(a) - depth(b);
  });
  const rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    // base computes BOTH envelopes from untouched original source, before any IK.
    base(time);
    const { joints, chains } = pikeJoints(v.source.scene, rootY);
    for (const ik of chains)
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
