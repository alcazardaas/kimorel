/** Reach-preserving, shoulder-centred WORLD rotation; original hand orientation retained. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { loadedVirtual } from './character-v2-loaded-virtual.mjs';
export const stanceIds = [
  'dumbbell-front-raise',
  'dumbbell-lateral-raise',
  'dumbbell-romanian-deadlift',
  'dumbbell-triceps-kickback',
];
const z = new Vector3(0, 0, 1);
export function rotateArm(scene, side, angle) {
  const names = ['upper_arm', 'forearm', 'hand'].map((n) => side + '_' + n);
  const bones = names.map((n) => scene.getObjectByName(n));
  assert(bones.every(Boolean), 'Missing semantic arm');
  scene.updateMatrixWorld(true);
  const origin = bones[0].getWorldPosition(new Vector3());
  const rotation = new Quaternion().setFromAxisAngle(
    z,
    (side === 'left' ? 1 : -1) * angle,
  );
  const desired = bones.map((bone, index) => {
    const position = bone
      .getWorldPosition(new Vector3())
      .sub(origin)
      .applyQuaternion(rotation)
      .add(origin);
    const q = bone.getWorldQuaternion(new Quaternion());
    if (index < 2) q.premultiply(rotation);
    return new Matrix4().compose(
      position,
      q,
      bone.getWorldScale(new Vector3()),
    );
  });
  for (let i = 0; i < bones.length; i++) {
    bones[i].parent.matrixWorld
      .clone()
      .invert()
      .multiply(desired[i])
      .decompose(bones[i].position, bones[i].quaternion, bones[i].scale);
    bones[i].updateMatrix();
    bones[i].updateMatrixWorld(true);
  }
  scene.updateMatrixWorld(true);
}
export async function stanceVirtual(id, angle) {
  assert(stanceIds.includes(id));
  assert(Number.isFinite(angle));
  const v = await loadedVirtual(id),
    base = v.sample;
  // Mixer PropertyMixer caches last-applied values. Restore the PREVIOUS sampled
  // source TRS (not file rest TRS) so constant tracks remain cache-consistent.
  const sourceBones = v.source.scene.getObjectsByProperty('isBone', true);
  let sampledSource = null;
  v.sample = (time) => {
    if (sampledSource)
      for (let i = 0; i < sourceBones.length; i++) {
        const bone = sourceBones[i],
          pose = sampledSource[i];
        bone.position.copy(pose.position);
        bone.quaternion.copy(pose.quaternion);
        bone.scale.copy(pose.scale);
      }
    base(time);
    sampledSource = sourceBones.map((bone) => ({
      position: bone.position.clone(),
      quaternion: bone.quaternion.clone(),
      scale: bone.scale.clone(),
    }));
    for (const scene of [v.source.scene, v.actual.scene])
      for (const side of ['left', 'right']) rotateArm(scene, side, angle);
    v.mesh.skeleton.update();
    return Array.from({ length: 26939 }, (_, i) =>
      v.mesh
        .getVertexPosition(i, new Vector3())
        .applyMatrix4(v.mesh.matrixWorld),
    );
  };
  return v;
}

/** Complete positive regions of a*cos(theta)+b*sin(theta)+c on a finite interval. */
export function trigPositive(a, b, c, maximum) {
  const r = Math.hypot(a, b);
  if (r === 0) return c > 0 ? [[0, maximum]] : [];
  const cuts = [0, maximum],
    ratio = -c / r;
  if (ratio >= -1 && ratio <= 1) {
    const phase = Math.atan2(b, a),
      delta = Math.acos(ratio);
    for (const sign of [-1, 1])
      for (let turn = -2; turn <= 2; turn++) {
        const x = phase + sign * delta + turn * 2 * Math.PI;
        if (x > 0 && x < maximum) cuts.push(x);
      }
  }
  cuts.sort((x, y) => x - y);
  const result = [];
  for (let i = 1; i < cuts.length; i++) {
    const lo = cuts[i - 1],
      hi = cuts[i],
      mid = (lo + hi) / 2;
    if (a * Math.cos(mid) + b * Math.sin(mid) + c > 0) result.push([lo, hi]);
  }
  return result;
}
export function intersection(a, b) {
  const result = [];
  for (const [lo, hi] of a)
    for (const [L, H] of b)
      if (Math.max(lo, L) < Math.min(hi, H))
        result.push([Math.max(lo, L), Math.min(hi, H)]);
  return result;
}
export function union(intervals) {
  const result = [];
  for (const row of intervals.sort((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && row[0] <= last[1]) last[1] = Math.max(last[1], row[1]);
    else result.push([...row]);
  }
  return result;
}
export function subtract(allowed, forbidden) {
  let result = allowed.map((x) => [...x]);
  for (const [lo, hi] of union(forbidden))
    result = result.flatMap(([L, H]) =>
      hi <= L || lo >= H
        ? [[L, H]]
        : [
            [L, Math.min(lo, H)],
            [Math.max(hi, L), H],
          ].filter(([a, b]) => a < b),
    );
  return result;
}
/** Coefficients from the exact affine rigid-rotation identity, NOT a fitted sweep. */
export function coefficients(zero, half, full) {
  const c = zero.clone().add(full).multiplyScalar(0.5);
  return { a: zero.clone().sub(c), b: half.clone().sub(c), c };
}
export function polyForbidden({ a, b, c }, maximum, depth = 0.015) {
  const intervals = [];
  for (const [lo, hi, r] of [
    [-0.115, -0.065, 0.07],
    [-0.065, 0.065, 0.016],
    [0.065, 0.115, 0.07],
  ]) {
    let region = intersection(
      trigPositive(a.x, b.x, c.x - lo - depth, maximum),
      trigPositive(-a.x, -b.x, hi - c.x - depth, maximum),
    );
    for (let j = 0; j < 12 && region.length; j++) {
      const theta = ((j + 0.5) * Math.PI) / 6,
        y = Math.cos(theta),
        z = Math.sin(theta);
      region = intersection(
        region,
        trigPositive(
          -a.y * y - a.z * z,
          -b.y * y - b.z * z,
          r * Math.cos(Math.PI / 12) - c.y * y - c.z * z - depth,
          maximum,
        ),
      );
    }
    intervals.push(...region);
  }
  return union(intervals);
}
