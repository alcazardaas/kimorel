/** Constant source retarget offsets and exact original WORLD endpoint IK; no export. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { measureCandidateFloor } from './character-v2-shoulder-candidate-floor.mjs';
import { coefficients } from './character-v2-stationary-back.mjs';
import { angularIntervals } from './character-v2-upper-back-feasibility.mjs';
export const id = 'glute-bridge';
export const ids = [id];
export const reserve = 0.00002;
const datum = new Vector3(0, -0.008360867388546467, 0),
  axis = new Vector3(1, 0, 0);
const intersect = (a, b) =>
  a.flatMap((x) =>
    b
      .map((y) => [Math.max(x[0], y[0]), Math.min(x[1], y[1])])
      .filter((z) => z[0] < z[1]),
  );
function depth(b) {
  return b.parent?.isBone ? 1 + depth(b.parent) : 0;
}
function isBelow(b, ancestor) {
  for (let p = b; p; p = p.parent) if (p === ancestor) return true;
  return false;
}
export function pinnedJoint(a, e, w, shoulder, preferred) {
  const l1 = a.distanceTo(e),
    l2 = e.distanceTo(w),
    d = w.clone().sub(shoulder),
    distance = d.length(),
    margin = l1 + l2 - distance;
  assert(
    distance > Math.abs(l1 - l2) && margin > 0,
    'Original endpoint IK unreachable ' +
      JSON.stringify({ distance, l1, l2, margin }),
  );
  const along = d.multiplyScalar(1 / distance),
    height = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance),
    radius = Math.sqrt(Math.max(0, l1 * l1 - height * height));
  const bend = preferred.clone().sub(shoulder);
  bend.addScaledVector(along, -bend.dot(along));
  assert(bend.length() > 1e-10, 'Degenerate original endpoint bend plane');
  return {
    point: shoulder
      .clone()
      .addScaledVector(along, height)
      .addScaledVector(bend.normalize(), radius),
    reachMargin: margin,
  };
}
export function correctedJoints(scene, row, { pinEndpoints = true } = {}) {
  assert(Number.isFinite(row.rootY) && Math.abs(row.rootY) < 0.08);
  assert(
    [row.chestX, row.neckX].every(
      (x) => Number.isFinite(x) && Math.abs(x) <= Math.PI / 2,
    ),
  );
  const bones = scene.getObjectsByProperty('isBone', true),
    original = new Map(
      bones.map((b) => [
        b.name,
        {
          position: b.getWorldPosition(new Vector3()),
          rotation: b.getWorldQuaternion(new Quaternion()),
        },
      ]),
    );
  const joints = new Map(
    [...original].map(([n, j]) => [
      n,
      { position: j.position.clone(), rotation: j.rotation.clone() },
    ]),
  );
  assert(
    Array.isArray(row.pivot) &&
      row.pivot.length === 3 &&
      row.pivot.every(Number.isFinite),
  );
  const cp = new Vector3(...row.pivot),
    cq = new Quaternion().setFromAxisAngle(axis, row.chestX),
    nq = new Quaternion().setFromAxisAngle(axis, row.neckX);
  for (const b of bones) {
    const j = joints.get(b.name);
    j.position.sub(cp).applyQuaternion(cq).add(cp);
    j.rotation.premultiply(cq);
  }
  const neck = joints.get('neck');
  neck.rotation.copy(original.get('neck').rotation).premultiply(nq);
  const newHead = original
    .get('head')
    .position.clone()
    .sub(original.get('neck').position)
    .applyQuaternion(nq)
    .add(neck.position);
  const headBone = scene.getObjectByName('head');
  for (const b of bones)
    if (isBelow(b, headBone)) {
      const old = original.get(b.name),
        j = joints.get(b.name);
      j.position
        .copy(old.position)
        .sub(original.get('head').position)
        .add(newHead);
      j.rotation.copy(old.rotation);
    }
  for (const j of joints.values()) j.position.y += row.rootY;
  const chains = [];
  if (pinEndpoints)
    for (const side of ['left', 'right'])
      for (const names of [
        ['upper_arm', 'forearm', 'hand'],
        ['thigh', 'shin', 'foot'],
      ]) {
        const [an, en, wn] = names.map((n) => side + '_' + n),
          a = original.get(an),
          e = original.get(en),
          w = original.get(wn),
          s = joints.get(an).position;
        const ik = pinnedJoint(
          a.position,
          e.position,
          w.position,
          s,
          joints.get(en).position,
        );
        joints
          .get(an)
          .rotation.copy(a.rotation)
          .premultiply(
            new Quaternion().setFromUnitVectors(
              e.position.clone().sub(a.position).normalize(),
              ik.point.clone().sub(s).normalize(),
            ),
          );
        joints
          .get(en)
          .rotation.copy(e.rotation)
          .premultiply(
            new Quaternion().setFromUnitVectors(
              w.position.clone().sub(e.position).normalize(),
              w.position.clone().sub(ik.point).normalize(),
            ),
          );
        joints.get(en).position.copy(ik.point);
        const endpoint = scene.getObjectByName(wn);
        for (const b of bones)
          if (isBelow(b, endpoint)) {
            const old = original.get(b.name),
              j = joints.get(b.name);
            j.position.copy(old.position);
            j.rotation.copy(old.rotation);
          }
        chains.push({
          side,
          chain: names.join('/'),
          reachMargin: ik.reachMargin,
        });
      }
  return { joints, chains };
}
function applyJoints(scene, joints) {
  for (const b of scene
    .getObjectsByProperty('isBone', true)
    .sort((a, b) => depth(a) - depth(b))) {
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
}
export function adjustSource(g, row) {
  const old = g.scene
    .getObjectsByProperty('isBone', true)
    .map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  applyJoints(g.scene, correctedJoints(g.scene, row).joints);
  return () => {
    for (const [b, p, q, s] of old) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
export async function gluteVirtual(row = null, options = {}) {
  const v = await virtualRetarget(id);
  if (!row) return v;
  const base = v.sample,
    bones = [...v.mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  base(0);
  row = {
    ...row,
    pivot:
      row.pivot ??
      v.source.scene
        .getObjectByName('chest')
        .getWorldPosition(new Vector3())
        .toArray(),
  };
  v.placementPivot = row.pivot;
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    base(time);
    const { joints, chains } = correctedJoints(v.source.scene, row, options),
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
export async function measure(v) {
  const base = v.sample,
    edges = meshEdges(v.mesh);
  let edgeRatio = 0;
  v.sample = (t) => {
    const points = base(t);
    for (const { pair, rest } of edges)
      edgeRatio = Math.max(
        edgeRatio,
        points[pair[0]].distanceTo(points[pair[1]]) / rest,
      );
    return points;
  };
  const physical = await measureCandidateFloor(id, v),
    failures = [...physical.failures];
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
    minimumReachMargin: Number.isFinite(v.minimumReachMargin)
      ? v.minimumReachMargin
      : null,
    failures,
    status: failures.length
      ? 'construction-rejected-not-exportable'
      : 'virtual-preflight-pass-not-exported',
  };
}
function fixedTorso(mesh) {
  const a = mesh.geometry.attributes,
    result = [];
  for (let i = 0; i < 26939; i++) {
    let limb = false;
    for (let k = 0; k < 4; k++)
      if (
        a.skinWeight.getComponent(i, k) > 0 &&
        /^(left|right)_(upper_arm|forearm|hand|thigh|shin|foot|thumb|index|middle|ring|little)/.test(
          mesh.skeleton.bones[a.skinIndex.getComponent(i, k)].name,
        )
      )
        limb = true;
    if (!limb) result.push(i);
  }
  return result;
}
function maximize(c) {
  const p = Math.atan2(c.b, c.a),
    candidates = [-Math.PI / 2, Math.PI / 2];
  if (p >= -Math.PI / 2 && p <= Math.PI / 2) candidates.push(p);
  return candidates.sort(
    (a, b) =>
      c.a * Math.cos(b) +
      c.b * Math.sin(b) -
      (c.a * Math.cos(a) + c.b * Math.sin(a)),
  )[0];
}
export async function derive() {
  const original = await measure(await gluteVirtual()),
    h = 0.02,
    neck = [];
  for (const neckX of [0, h, -h])
    neck.push(
      await gluteVirtual(
        { rootY: 0, chestX: 0, neckX },
        { pinEndpoints: false },
      ),
    );
  let reference, critical, neckX, neckPair;
  const fixed = fixedTorso(neck[0].mesh),
    patch = anatomicalPatches(
      neck[0].mesh,
      contractFor(id, profiles[id]),
    ).upperBack;
  try {
    const p = neck.map((v) => v.sample(0));
    reference = patch.reduce((a, b) => (p[0][a].y < p[0][b].y ? a : b));
    critical = fixed.reduce((a, b) => (p[0][a].y < p[0][b].y ? a : b));
    neckPair = coefficients(
      ...p.map((ps) => ps[critical].y - ps[reference].y),
      h,
    );
    neckX = maximize(neckPair);
  } finally {
    neck.forEach((v) => v.close());
  }
  const vs = [];
  for (const chestX of [0, h, -h])
    vs.push(
      await gluteVirtual({ rootY: 0, chestX, neckX }, { pinEndpoints: false }),
    );
  const phases = [],
    data = new Float64Array(121 * fixed.length * 3);
  let ref,
    driftBound = 0;
  try {
    for (let f = 0; f <= 120; f++) {
      const ps = vs.map((v) => v.sample(f / 30)),
        r = coefficients(...ps.map((p) => p[reference].y), h);
      ref ??= r;
      driftBound = Math.max(
        driftBound,
        Math.abs(r.c - ref.c) + Math.hypot(r.a - ref.a, r.b - ref.b),
      );
      phases.push({ frame: f, referenceCoefficients: r });
      for (let j = 0; j < fixed.length; j++) {
        const c = coefficients(...ps.map((p) => p[fixed[j]].y), h),
          offset = (f * fixed.length + j) * 3;
        data[offset] = c.a;
        data[offset + 1] = c.b;
        data[offset + 2] = c.c;
      }
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  let intervals = [[-Math.PI / 2, Math.PI / 2]],
    last = null;
  intervals = intersect(intervals, angularIntervals(ref, -0.072 - driftBound));
  intervals = intersect(
    intervals,
    angularIntervals(
      { a: -ref.a, b: -ref.b, c: -ref.c },
      -0.088 + 2 * reserve + driftBound,
    ),
  );
  for (let f = 0; f <= 120; f++)
    for (let j = 0; j < fixed.length; j++) {
      const o = (f * fixed.length + j) * 3,
        c = {
          a: data[o] - ref.a,
          b: data[o + 1] - ref.b,
          c: data[o + 2] - ref.c,
        },
        next = intersect(
          intervals,
          angularIntervals(c, -0.016 + 2 * reserve + driftBound),
        );
      if (JSON.stringify(next) !== JSON.stringify(intervals))
        last = { frame: f, vertex: fixed[j], coefficients: c };
      intervals = next;
      assert(
        intervals.length,
        'Bounded chest/neck/root fixed-torso intersection empty ' +
          JSON.stringify({ neckX, reference, critical, driftBound, last }),
      );
    }
  const chestX = intervals.some(([a, b]) => a <= 0 && b >= 0)
    ? 0
    : [...intervals.flat()].sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  const rootY =
      0.008 -
      reserve -
      driftBound -
      (ref.a * Math.cos(chestX) + ref.b * Math.sin(chestX) + ref.c),
    row = { rootY, chestX, neckX, pivot: vs[0].placementPivot };
  const physical = await measure(await gluteVirtual(row));
  return {
    id,
    ...row,
    construction:
      'constant-rigid-world-placement-neck-offset-original-endpoint-IK-complete121-harmonic-torso',
    morphReference: 'original-canonical-before-retarget-endpoint-IK',
    constructionEvidence: {
      reference,
      critical,
      neckPair,
      neckSelection:
        'analytic maximum separation of original lowest fixed-torso surface and original lowest upperBack witness atphase0; not minimum offset/anatomy approval',
      referenceCoefficients: ref,
      diagnosticGlobalMotionBound: driftBound,
      phaseEnvelopeReserve: reserve,
      reserveMeters: reserve,
      intervals,
      phases,
      fixedTorsoVertices: fixed.length,
      lastConstraint: last,
    },
    original,
    physical,
    status: physical.failures.length
      ? 'construction-rejected-not-exportable'
      : 'virtual-preflight-pass-not-exported',
  };
}
