/** Isolated bench-press torso placement and fixed-domain real-surface contact witness. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  sharedVirtual,
  bodyDatum,
  measureShared,
} from './character-v2-shared-preflight.mjs';
import { sharedDomains } from './character-v2-shared-load-physics.mjs';
import { triangleDistance, validateBarGeometry } from './barbell-qa.mjs';
import {
  coefficients,
  angularIntervals,
} from './character-v2-stationary-back.mjs';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
export const ids = ['barbell-bench-press'];
const datum = new Vector3(0, bodyDatum, 0);
export function shaftSurfaceDistance(point, bar) {
  validateBarGeometry(bar);
  const a = bar.geometry.attributes.position,
    index = bar.geometry.index;
  let gap = Infinity,
    count = 0;
  for (let t = 0; t < index.count; t += 3) {
    const ii = [0, 1, 2].map((k) => index.getX(t + k));
    if (ii.every((i) => i < 24)) {
      const p = ii.map((i) => new Vector3().fromBufferAttribute(a, i));
      gap = Math.min(gap, triangleDistance(...p, point, point));
      count++;
    }
  }
  assert.equal(count, 44, 'Complete finite closed shaft triangles required');
  assert(Number.isFinite(gap));
  return gap;
}
export function chestContact(points, matrix, context, bar) {
  assert.equal(context.id, ids[0]);
  const patch = context.patches.chestFront;
  assert(patch.length > 0);
  const inv = matrix.clone().invert();
  let distance = Infinity,
    witness = -1;
  for (const i of patch) {
    assert(
      context.triangles.some(
        (t) =>
          t.ids.includes(i) &&
          points[t.ids[1]]
            .clone()
            .sub(points[t.ids[0]])
            .cross(points[t.ids[2]].clone().sub(points[t.ids[0]]))
            .lengthSq() > 0,
      ),
      'Contact witness must belong to a nondegenerate actual skin face',
    );
    assert(
      points[i] && Number.isFinite(points[i].x + points[i].y + points[i].z),
    );
    const d = shaftSurfaceDistance(points[i].clone().applyMatrix4(inv), bar);
    if (d < distance) {
      distance = d;
      witness = i;
    }
  }
  return {
    distance,
    witness,
    vertices: patch.length,
    triangles: context.triangles.filter((t) => t.domains.chestFront).length,
  };
}
export function benchJoints(scene, angle, neckAngle = 0) {
  assert(Number.isFinite(neckAngle) && Math.abs(neckAngle) <= 0.25);
  assert(
    Number.isFinite(angle) && Math.abs(angle) <= 0.25,
    'Bounded torso angle required',
  );
  const joints = new Map(
    scene.getObjectsByProperty('isBone', true).map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  const p = joints.get('spine'),
    c = joints.get('chest'),
    q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);
  const shift = c.position
    .clone()
    .sub(p.position)
    .applyQuaternion(q)
    .add(p.position)
    .sub(c.position);
  p.rotation.premultiply(q);
  const chest = scene.getObjectByName('chest');
  for (const b of scene.getObjectsByProperty('isBone', true)) {
    let x = b;
    while (x && x !== chest) x = x.parent;
    if (x === chest) joints.get(b.name).position.add(shift);
  }
  const n = joints.get('neck'),
    head = joints.get('head'),
    nq = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), neckAngle);
  const headShift = head.position
    .clone()
    .sub(n.position)
    .applyQuaternion(nq)
    .add(n.position)
    .sub(head.position);
  n.rotation.premultiply(nq);
  const root = scene.getObjectByName('head');
  for (const b of scene.getObjectsByProperty('isBone', true)) {
    let x = b;
    while (x && x !== root) x = x.parent;
    if (x === root) joints.get(b.name).position.add(headShift);
  }
  return { joints, shift, headShift };
}
function applyJoints(scene, joints) {
  const bones = scene.getObjectsByProperty('isBone', true);
  bones.sort((a, b) => {
    const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
    return depth(a) - depth(b);
  });
  for (const b of bones) {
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
export function adjustSource(g, construction) {
  const bones = g.scene.getObjectsByProperty('isBone', true),
    old = bones.map((b) => [
      b,
      b.position.clone(),
      b.quaternion.clone(),
      b.scale.clone(),
    ]),
    bar = g.scene.getObjectByName('barbell'),
    oldbar = bar.position.clone();
  const { joints, shift } = benchJoints(
    g.scene,
    construction.spineX,
    construction.neckX ?? 0,
  );
  applyJoints(g.scene, joints);
  bar.position.add(shift);
  g.scene.updateMatrixWorld(true);
  return () => {
    for (const [b, p, q, s] of old) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    bar.position.copy(oldbar);
    g.scene.updateMatrixWorld(true);
  };
}
export async function benchVirtual(construction = null) {
  const v = await sharedVirtual(ids[0]);
  if (!construction) return v;
  const base = v.sample,
    bones = [...v.mesh.skeleton.bones].sort((a, b) => {
      const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
      return depth(a) - depth(b);
    }),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  let undo = null;
  const close = v.close;
  v.close = () => {
    undo?.();
    close();
  };
  v.sample = (time) => {
    undo?.();
    base(time);
    const oldSource = v.source.scene
        .getObjectsByProperty('isBone', true)
        .map((b) => [
          b,
          b.position.clone(),
          b.quaternion.clone(),
          b.scale.clone(),
        ]),
      oldBar = v.source.scene.getObjectByName('barbell').position.clone();
    undo = () => {
      for (const [b, p, q, s] of oldSource) {
        b.position.copy(p);
        b.quaternion.copy(q);
        b.scale.copy(s);
      }
      v.source.scene.getObjectByName('barbell').position.copy(oldBar);
      v.source.scene.updateMatrixWorld(true);
    };
    const digits = bones
      .filter((b) => /_(1|2|3)$/.test(b.name))
      .map((b) => [
        b,
        b.position.clone(),
        b.quaternion.clone(),
        b.scale.clone(),
      ]);
    const { joints, shift } = benchJoints(
        v.source.scene,
        construction.spineX,
        construction.neckX ?? 0,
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
    for (const [b, p, q, s] of digits) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    applyJoints(v.source.scene, joints);
    v.source.scene.getObjectByName('barbell').position.add(shift);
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
export async function measure(v) {
  const context = sharedDomains(v.mesh, ids[0]),
    bar = v.actualExport
      ? v.actual.scene.getObjectByName('barbell')
      : v.source.scene.getObjectByName('barbell'),
    base = v.sample;
  assert.deepEqual(
    context.profile.barSurfaceContacts.map((r) => [r.from, r.to]),
    [
      [0, 0],
      [1, 1],
    ],
    'Unchanged bench contact phases required',
  );
  const contact = [];
  v.sample = (t) => {
    const points = base(t);
    if (t === 0 || t === 4) {
      const matrix = bar.matrixWorld.clone();
      if (!v.actualExport) matrix.elements[13] += bodyDatum;
      contact.push({ time: t, ...chestContact(points, matrix, context, bar) });
    }
    return points;
  };
  const result = await measureShared(ids[0], v);
  assert.deepEqual(
    contact.map((r) => r.time),
    [0, 4],
    'Both unchanged endpoint contact phases required',
  );
  const max = Math.max(...contact.map((r) => r.distance));
  result.historicalTriangleContact =
    result.maximumContactGap === Infinity
      ? 'unavailable-zero-fixed-domain-triangles'
      : result.maximumContactGap;
  result.failures = result.failures.filter((f) => f !== 'Bar/pad35mm contact');
  if (max > 0.035)
    result.failures.push(
      'Fixed chest-front vertex/finite closed shaft35mm contact',
    );
  result.maximumContactGap = max;
  result.fixedSurfaceContactWitnesses = contact;
  result.status = result.failures.length
    ? 'pending-not-exportable'
    : 'virtual-preflight-pass-not-exported';
  return result;
}

const intersect = (a, b) =>
  a.flatMap((x) =>
    b
      .map((y) => [Math.max(x[0], y[0]), Math.min(x[1], y[1])])
      .filter((r) => r[0] < r[1]),
  );
function merge(rows) {
  const out = [];
  for (const r of rows.sort((a, b) => a[0] - b[0])) {
    if (out.length && r[0] <= out.at(-1)[1])
      out.at(-1)[1] = Math.max(out.at(-1)[1], r[1]);
    else out.push([...r]);
  }
  return out;
}
export async function deriveTorso() {
  const h = 0.02,
    vs = await Promise.all(
      [0, h, -h].map((spineX) => benchVirtual({ spineX })),
    ),
    context = sharedDomains(vs[0].mesh, ids[0]);
  const [x, y, z, sx, sy, sz] = definitions['flat-bench'].boxes[0],
    box = [
      x - sx / 2,
      x + sx / 2,
      y - sy / 2,
      y + sy / 2,
      z - 0.55 - sz / 2,
      z - 0.55 + sz / 2,
    ],
    reserve = 0.00002;
  let intervals = [[-0.25, 0.25]];
  const phases = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = vs.map((v) => v.sample(frame / 30)),
        rows = [];
      let allowed = [];
      for (const i of context.patches.upperBack) {
        if (
          points[0][i].x < box[0] ||
          points[0][i].x > box[1] ||
          points[0][i].z < box[4] ||
          points[0][i].z > box[5]
        )
          continue;
        const c = coefficients(...points.map((p) => p[i].y), h),
          lo = angularIntervals(c, box[3] - 0.035 + reserve),
          hi = angularIntervals(
            { a: -c.a, b: -c.b, c: -c.c },
            -(box[3] + 0.035 - reserve),
          );
        const ok = intersect(lo, hi);
        allowed.push(...ok);
        rows.push({ vertex: i, coefficients: c, intervals: ok });
      }
      allowed = merge(allowed);
      intervals = intersect(intervals, allowed);
      assert(
        intervals.length,
        'Bounded chest-orientation-preserving support construction empty',
      );
      phases.push({ frame, rows, allowed });
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  const candidates = intervals.flatMap((r) => r);
  candidates.sort((a, b) => Math.abs(a) - Math.abs(b));
  const spineX = candidates[0];
  assert(Math.abs(spineX) <= 0.25);
  return {
    spineX,
    rootY: 0,
    domain: [-0.25, 0.25],
    reserveMeters: reserve,
    intervals,
    phases,
    selection:
      'closest-to-original angle satisfying complete121 fixed upper-back witness interval unions with20micrometre support reserve; final full-domain physical validation required',
    morphReference: 'original-canonical-before-torso-placement',
  };
}

export async function derive() {
  const torso = await deriveTorso(),
    h = 0.02,
    vs = [];
  for (const neckX of [0, h, -h])
    vs.push(await benchVirtual({ ...torso, neckX }));
  const [x, y, z, sx, sy, sz] = definitions['flat-bench'].boxes[5],
    box = [
      x - sx / 2,
      x + sx / 2,
      y - sy / 2,
      y + sy / 2,
      z - 0.55 - sz / 2,
      z - 0.55 + sz / 2,
    ],
    reserve = 0.00002;
  let intervals = [[0, 0.25]];
  const phases = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = vs.map((v) => v.sample(frame / 30)),
        rows = [];
      for (let i = 0; i < points[0].length; i++) {
        const p = points[0][i];
        if (p.x < box[0] || p.x > box[1] || p.z < box[4] || p.z > box[5])
          continue;
        const c = coefficients(...points.map((p) => p[i].y), h),
          allowed = angularIntervals(c, box[3] - 0.015 + reserve);
        const next = intersect(intervals, allowed);
        if (JSON.stringify(next) !== JSON.stringify(intervals))
          rows.push({ vertex: i, coefficients: c, allowed });
        intervals = next;
        assert(
          intervals.length,
          'Bounded head-orientation-preserving neck construction empty',
        );
      }
      phases.push({ frame, rows });
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  const candidates = intervals
      .flatMap((r) => r)
      .sort((a, b) => Math.abs(a) - Math.abs(b)),
    neckX = candidates[0];
  return {
    ...torso,
    neckX,
    neck: {
      intervals,
      phases,
      headPadBox: box,
      penetrationReserveMeters: reserve,
      selection:
        'closest-to-original neck arc satisfying all121 existing head-pad-footprint skin15mm lower-plane constraints with20micrometre reserve; final full-domain validation required',
    },
  };
}
