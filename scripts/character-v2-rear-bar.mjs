/** Shared rear-bar placement and exact source-plane arm reconstruction. Virtual only. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { sharedVirtual, bodyDatum } from './character-v2-shared-preflight.mjs';
import { sharedDomains } from './character-v2-shared-load-physics.mjs';
export const rearBarIds = ['barbell-back-squat', 'barbell-good-morning'];
const datum = new Vector3(0, bodyDatum, 0);
export function closestSection(triangle) {
  const candidates = [];
  for (let i = 0; i < 3; i++) {
    const a = triangle[i],
      b = triangle[(i + 1) % 3],
      dy = b.y - a.y,
      dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, -(a.y * dy + a.z * dz) / (dy * dy + dz * dz)),
    );
    candidates.push(a.clone().lerp(b, t));
  }
  return candidates.sort(
    (a, b) => Math.hypot(a.y, a.z) - Math.hypot(b.y, b.z),
  )[0];
}
export async function deriveRearBarOffset(id) {
  assert(rearBarIds.includes(id));
  const v = await sharedVirtual(id);
  try {
    const points = v.sample(0),
      ctx = sharedDomains(v.mesh, id),
      bar = v.source.scene.getObjectByName('barbell').matrixWorld.clone();
    bar.elements[13] += bodyDatum;
    const inverse = bar.clone().invert();
    const witnesses = ctx.triangles
      .filter((t) => t.domains.upperBack)
      .map((t) => ({
        ids: t.ids,
        point: closestSection(
          t.ids.map((i) => points[i].clone().applyMatrix4(inverse)),
        ),
      }))
      .sort(
        (a, b) =>
          Math.hypot(a.point.y, a.point.z) - Math.hypot(b.point.y, b.point.z),
      );
    assert(witnesses.length, 'No original upperBack triangles');
    const witness = witnesses[0],
      distance = Math.hypot(witness.point.y, witness.point.z);
    // Midpoint of unchanged shaft-clearance/contact axis-distance range [9,47] mm.
    const targetDistance = (0.012 - 0.003 + 0.012 + 0.035) / 2;
    const local = new Vector3(
      0,
      witness.point.y,
      witness.point.z,
    ).multiplyScalar((distance - targetDistance) / distance);
    const world = local
      .clone()
      .applyQuaternion(
        v.source.scene
          .getObjectByName('barbell')
          .getWorldQuaternion(new Quaternion()),
      );
    const chest = v.source.scene
      .getObjectByName('chest')
      .getWorldQuaternion(new Quaternion());
    return {
      chestOffset: world.applyQuaternion(chest.invert()).toArray(),
      targetDistance,
      witness: { ids: witness.ids, point: witness.point.toArray(), distance },
    };
  } finally {
    v.close();
  }
}
export function exactElbow(start, elbow, end, target) {
  const upper = start.distanceTo(elbow),
    lower = elbow.distanceTo(end),
    distance = start.distanceTo(target);
  assert(
    Math.abs(upper - lower) < distance && distance < upper + lower,
    'Rear-bar hand target unreachable',
  );
  const axis = target.clone().sub(start).normalize(),
    pole = elbow.clone().sub(start);
  pole.addScaledVector(axis, -pole.dot(axis));
  assert(pole.length() > 1e-8, 'Degenerate original arm plane');
  pole.normalize();
  const along =
      (upper * upper - lower * lower + distance * distance) / (2 * distance),
    height = Math.sqrt(upper * upper - along * along);
  return start
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(pole, height);
}
export function rearBarJoints(scene, chestOffset) {
  const joints = new Map(
    scene.getObjectsByProperty('isBone', true).map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  const shift = new Vector3(...chestOffset).applyQuaternion(
    joints.get('chest').rotation,
  );
  for (const side of ['left', 'right']) {
    const h = joints.get(side + '_upper_arm'),
      e = joints.get(side + '_forearm'),
      w = joints.get(side + '_hand');
    const target = w.position.clone().add(shift),
      next = exactElbow(h.position, e.position, w.position, target);
    h.rotation.premultiply(
      new Quaternion().setFromUnitVectors(
        e.position.clone().sub(h.position).normalize(),
        next.clone().sub(h.position).normalize(),
      ),
    );
    e.rotation.premultiply(
      new Quaternion().setFromUnitVectors(
        w.position.clone().sub(e.position).normalize(),
        target.clone().sub(next).normalize(),
      ),
    );
    e.position.copy(next);
    w.position.copy(target);
  }
  return { joints, shift };
}
export async function rearBarVirtual(id, construction) {
  assert(rearBarIds.includes(id));
  const v = await sharedVirtual(id),
    base = v.sample;
  const bones = [...v.mesh.skeleton.bones].sort((a, b) => {
    const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
    return depth(a) - depth(b);
  });
  const rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.sample = (time) => {
    base(time); // Original canonical morph envelopes are computed BEFORE arm IK.
    const digits = bones
      .filter((b) => /_(1|2|3)$/.test(b.name))
      .map((b) => ({
        b,
        p: b.position.clone(),
        q: b.quaternion.clone(),
        s: b.scale.clone(),
      }));
    const { joints, shift } = rearBarJoints(
        v.source.scene,
        construction.chestOffset,
      ),
      desired = new Map();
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
    for (const r of digits) {
      r.b.position.copy(r.p);
      r.b.quaternion.copy(r.q);
      r.b.scale.copy(r.s);
    }
    // Canonical source hand markers remain real bone children; update only the declared arms.
    const sourceBones = v.source.scene
      .getObjectsByProperty('isBone', true)
      .filter((b) => /_(upper_arm|forearm|hand)$/.test(b.name));
    for (const b of sourceBones) {
      const j = joints.get(b.name),
        world = new Matrix4().compose(
          j.position,
          j.rotation,
          new Vector3(1, 1, 1),
        );
      b.parent.matrixWorld
        .clone()
        .invert()
        .multiply(world)
        .decompose(b.position, b.quaternion, b.scale);
      b.updateMatrix();
      b.updateMatrixWorld(true);
    }
    const bar = v.source.scene.getObjectByName('barbell');
    bar.position.add(shift);
    v.source.scene.updateMatrixWorld(true);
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
export function adjustRearBarSource(g, construction) {
  const { joints } = rearBarJoints(g.scene, construction.chestOffset);
  const bones = g.scene.getObjectsByProperty('isBone', true);
  const before = bones.map((b) => [
    b,
    b.position.clone(),
    b.quaternion.clone(),
    b.scale.clone(),
  ]);
  for (const b of bones) {
    const j = joints.get(b.name);
    const world = new Matrix4().compose(
      j.position,
      j.rotation,
      b.scale.clone(),
    );
    b.parent.matrixWorld
      .clone()
      .invert()
      .multiply(world)
      .decompose(b.position, b.quaternion, b.scale);
    b.updateMatrix();
    b.updateMatrixWorld(true);
  }
  g.scene.updateMatrixWorld(true);
  return () => {
    for (const [b, p, q, s] of before) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
