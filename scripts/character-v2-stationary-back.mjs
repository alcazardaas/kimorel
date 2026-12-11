/** Shared stationary-back construction; original envelopes precede torso/root/IK. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
import { measureCandidateFloor } from './character-v2-shoulder-candidate-floor.mjs';
export const ids = ['straight-leg-raise', 'supine-heel-slide'];
export const datum = new Vector3(0, -0.008360867388546467, 0);
export const reserve = 0.00002;
export function placement(row) {
  assert(ids.includes(row.id), 'Unsupported stationary-back ID');
  assert(
    Number.isFinite(row.rootY) && Math.abs(row.rootY) < 0.08,
    'Invalid bounded root',
  );
  assert(
    Number.isFinite(row.spineX) && Math.abs(row.spineX) < 0.25,
    'Invalid bounded spine pitch',
  );
  return new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), row.spineX);
}
export function correctedJoints(scene, row) {
  const pitch = placement(row),
    spine = scene.getObjectByName('spine'),
    bones = scene.getObjectsByProperty('isBone', true),
    original = new Map(
      bones.map((b) => [
        b.name,
        {
          position: b.getWorldPosition(new Vector3()),
          rotation: b.getWorldQuaternion(new Quaternion()),
        },
      ]),
    ),
    old = spine.quaternion.clone();
  spine.quaternion.multiply(pitch);
  scene.updateMatrixWorld(true);
  const joints = new Map(
    bones.map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  spine.quaternion.copy(old);
  scene.updateMatrixWorld(true);
  for (const [name, j] of joints)
    if (name !== 'root') j.position.y += row.rootY;
  const chains = [];
  if (row.id === 'supine-heel-slide')
    for (const side of ['left', 'right']) {
      const h = original.get(side + '_thigh'),
        k = original.get(side + '_shin'),
        f = original.get(side + '_foot'),
        ik = pinnedKnee(h.position, k.position, f.position, row.rootY);
      joints
        .get(side + '_thigh')
        .rotation.premultiply(
          new Quaternion().setFromUnitVectors(
            k.position.clone().sub(h.position).normalize(),
            ik.knee.clone().sub(ik.hip).normalize(),
          ),
        );
      joints
        .get(side + '_shin')
        .rotation.premultiply(
          new Quaternion().setFromUnitVectors(
            f.position.clone().sub(k.position).normalize(),
            ik.foot.clone().sub(ik.knee).normalize(),
          ),
        );
      joints.get(side + '_shin').position.copy(ik.knee);
      joints.get(side + '_foot').position.copy(f.position);
      chains.push({ side, ...ik });
    }
  return { joints, chains };
}
export function adjustSource(g, row) {
  const { joints } = correctedJoints(g.scene, row),
    bones = g.scene.getObjectsByProperty('isBone', true),
    old = bones.map((b) => [
      b,
      b.position.clone(),
      b.quaternion.clone(),
      b.scale.clone(),
    ]);
  for (const b of bones) {
    const j = joints.get(b.name),
      world = new Matrix4().compose(j.position, j.rotation, b.scale.clone());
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
    for (const [b, p, q, s] of old) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
export async function stationaryVirtual(id, row = null) {
  assert(ids.includes(id));
  const v = await virtualRetarget(id),
    base = v.sample,
    bones = [...v.mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    const original = base(time);
    if (!row) return original;
    const { joints, chains } = correctedJoints(v.source.scene, row),
      desired = new Map();
    for (const c of chains)
      v.minimumReachMargin = Math.min(v.minimumReachMargin, c.reachMargin);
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
      (desired.get(b.parent?.name) ?? b.parent.matrixWorld)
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
function depth(b) {
  return b.parent?.isBone ? 1 + depth(b.parent) : 0;
}
export async function measure(id, v) {
  assert(ids.includes(id));
  const profiles = JSON.parse(
      await readFile('pipeline/character/motion-profiles.json'),
    ),
    contract = contractFor(id, profiles[id]),
    patches = anatomicalPatches(v.mesh, contract),
    edges = meshEdges(v.mesh),
    base = v.sample,
    phases = [];
  assert.equal(contract.paired.length, 0);
  assert.deepEqual(
    contract.rules.map((r) => r.patch),
    id === 'straight-leg-raise'
      ? ['sacrum', 'back']
      : ['back', 'sole:right_foot', 'sole:left_foot'],
  );
  let edgeRatio = 0,
    low = null;
  v.sample = (time) => {
    const points = base(time);
    assert.equal(points.length, 26939);
    assert(points.every((p) => p.toArray().every(Number.isFinite)));
    const frame = Math.round(time * 30),
      vertex = points.reduce(
        (best, p, i) => (p.y < points[best].y ? i : best),
        0,
      ),
      supports = contract.rules.map((r) => {
        const ii = patches[r.patch],
          vertex = ii.reduce((a, b) => (points[a].y < points[b].y ? a : b));
        return { patch: r.patch, vertex, y: points[vertex].y };
      });
    if (!low || points[vertex].y < low.point[1])
      low = { frame, vertex, point: points[vertex].toArray() };
    phases.push({
      frame,
      minimumSkinY: points[vertex].y,
      lowVertex: vertex,
      supports,
      lower: -0.008 - points[vertex].y,
      upper: Math.min(...supports.map((r) => 0.008 - r.y)),
    });
    for (const { pair, rest } of edges)
      edgeRatio = Math.max(
        edgeRatio,
        points[pair[0]].distanceTo(points[pair[1]]) / rest,
      );
    return points;
  };
  const physical = await measureCandidateFloor(id, v);
  // The reused frozen floor predicates include both sliding-bone and skin paths.
  const failures = [...physical.failures];
  if (physical.minimumSkinY < -0.008)
    failures.push('Whole-skin floor penetration');
  for (const s of physical.supports)
    if (s.minimumY < -0.008 || s.maximumY > 0.008)
      failures.push('Physical support ' + s.patch);
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  return {
    ...physical,
    samples: 121,
    edges: edges.length,
    edgeRatio,
    low,
    phases,
    minimumReachMargin: Number.isFinite(v.minimumReachMargin)
      ? v.minimumReachMargin
      : null,
    failures,
  };
}
export function coefficients(z, plus, minus, h = 0.02) {
  const a = (plus + minus - 2 * z) / (2 * (Math.cos(h) - 1)),
    b = (plus - minus) / (2 * Math.sin(h));
  return { a, b, c: z - a };
}
export function angularIntervals({ a, b, c }, minimum) {
  const lo = -0.25,
    hi = 0.25,
    r = Math.hypot(a, b),
    rhs = minimum - c;
  if (r < 1e-12) return c >= minimum ? [[lo, hi]] : [];
  if (rhs > r) return [];
  if (rhs <= -r) return [[lo, hi]];
  const phase = Math.atan2(b, a),
    angle = Math.acos(Math.max(-1, Math.min(1, rhs / r))),
    cuts = [lo, hi];
  for (const sign of [-1, 1])
    for (let n = -2; n <= 2; n++) {
      const x = phase + sign * angle + n * 2 * Math.PI;
      if (x > lo && x < hi) cuts.push(x);
    }
  cuts.sort((x, y) => x - y);
  const result = [];
  for (let i = 1; i < cuts.length; i++) {
    const m = (cuts[i - 1] + cuts[i]) / 2;
    if (a * Math.cos(m) + b * Math.sin(m) + c >= minimum)
      result.push([cuts[i - 1], cuts[i]]);
  }
  return result;
}
function intersect(left, right) {
  const result = [];
  for (const [a, b] of left)
    for (const [c, d] of right)
      if (Math.max(a, c) < Math.min(b, d))
        result.push([Math.max(a, c), Math.min(b, d)]);
  return result;
}
export async function completePitchIntervals(id, original) {
  const h = 0.02,
    vs = [];
  for (const spineX of [0, h, -h])
    vs.push(await stationaryVirtual(id, { id, rootY: 0, spineX }));
  let intervals = [[-0.25, 0.25]],
    constraints = 0,
    limiting = null;
  const backVertex = original.phases[0].supports.find(
      (r) => r.patch === 'back',
    ).vertex,
    ref = coefficients(...vs.map((v) => v.sample(0)[backVertex].y), h),
    difference = (p) => ({ a: p.a - ref.a, b: p.b - ref.b, c: p.c - ref.c });
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = vs.map((v) => v.sample(frame / 30));
      for (let vertex = 0; vertex < 26939; vertex++) {
        const p = coefficients(...points.map((ps) => ps[vertex].y), h),
          allowed = angularIntervals(difference(p), -0.016 + 2 * reserve),
          next = intersect(intervals, allowed);
        constraints++;
        if (JSON.stringify(next) !== JSON.stringify(intervals))
          limiting = { frame, vertex, kind: 'whole-skin/back' };
        intervals = next;
        assert(
          intervals.length,
          'No complete angular floor/support intersection ' +
            JSON.stringify(limiting),
        );
      }
      // One fixed ORIGINAL witness per complete support patch supplies a conservative
      // upper constraint. Full patch minima/drift/sliding predicates are still checked.
      for (const support of original.phases[frame].supports) {
        const p = difference(
            coefficients(...points.map((ps) => ps[support.vertex].y), h),
          ),
          next = intersect(
            intervals,
            angularIntervals({ a: -p.a, b: -p.b, c: -p.c }, 0),
          );
        constraints++;
        intervals = next;
        assert(
          intervals.length,
          'No complete angular support intersection ' +
            JSON.stringify({ frame, support }),
        );
      }
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  return {
    intervals,
    constraints,
    backVertex,
    referenceCoefficients: ref,
    sampleAngle: h,
    lastLimitingConstraint: limiting,
    predictionReserve: reserve,
  };
}
export async function derive(id) {
  const original = await measure(id, await stationaryVirtual(id)),
    originalInterval = original.rootInterval;
  assert(
    originalInterval.lower > originalInterval.upper,
    'Original root conflict absent',
  );
  const angular = await completePitchIntervals(id, original),
    chosen = [...angular.intervals].sort(
      (a, b) => Math.abs((a[0] + a[1]) / 2) - Math.abs((b[0] + b[1]) / 2),
    )[0],
    spineX = (chosen[0] + chosen[1]) / 2,
    pitched = await measure(
      id,
      await stationaryVirtual(id, { id, rootY: 0, spineX }),
    ),
    lower = pitched.rootInterval.lower + reserve,
    upper = pitched.rootInterval.upper - reserve;
  assert(
    lower < upper,
    'No complete pitched whole-skin/support root interval ' +
      JSON.stringify({
        id,
        spineX,
        lower,
        upper,
        low: pitched.low,
        supports: pitched.supports,
      }),
  );
  const rootY = (lower + upper) / 2,
    row = {
      id,
      rootY,
      spineX,
      morphReference: 'original-canonical-before-placement-IK',
    },
    physical = await measure(id, await stationaryVirtual(id, row));
  assert.deepEqual(
    physical.failures,
    [],
    'Complete corrected physical domain failed ' +
      JSON.stringify({
        id,
        rootY,
        spineX,
        low: physical.low,
        supports: physical.supports,
        failures: physical.failures,
      }),
  );
  return {
    ...row,
    construction: 'complete-trigonometric-torso-interval-root-midpoint',
    originalInterval,
    phaseWiseRootFeasible: original.phases.every((p) => p.lower <= p.upper),
    angularConstruction: angular,
    constructionInterval: { lower, upper },
    original,
    physical,
    status: 'virtual-preflight-pass-not-exported',
  };
}
