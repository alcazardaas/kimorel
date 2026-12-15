/** Isolated floor-press placement: original grips, finite dumbbells and fixed domains. */
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  loadedVirtual,
  dumbbellTransform,
} from './character-v2-loaded-virtual.mjs';
import {
  semanticDomains,
  dumbbellSegments,
} from './character-v2-loaded-contracts.mjs';
import {
  supportedContract,
  supportedDomains,
} from './character-v2-supported-loads-contracts.mjs';
import { measureSupportedLoad } from './character-v2-supported-loads-preflight.mjs';
import { benchJoints } from './character-v2-bench-press.mjs';
import {
  coefficients,
  angularIntervals,
} from './character-v2-stationary-back.mjs';
export const id = 'dumbbell-floor-press';
export const ids = [id];
export const reserve = 0.00002;
const datum = new Vector3(0, -0.008360867388546467, 0);
export const intersect = (a, b) =>
  a.flatMap((x) =>
    b
      .map((y) => [Math.max(x[0], y[0]), Math.min(x[1], y[1])])
      .filter((z) => z[0] < z[1]),
  );
export function merge(rows) {
  const out = [];
  for (const r of rows.sort((a, b) => a[0] - b[0])) {
    if (out.length && r[0] <= out.at(-1)[1])
      out.at(-1)[1] = Math.max(out.at(-1)[1], r[1]);
    else out.push([...r]);
  }
  return out;
}
export function complement(rows) {
  let out = [[-Math.PI, Math.PI]];
  for (const [lo, hi] of merge(rows))
    out = out.flatMap(([a, b]) =>
      b <= lo || a >= hi
        ? [[a, b]]
        : [
            [a, Math.min(b, lo)],
            [Math.max(a, hi), b],
          ].filter((x) => x[0] < x[1]),
    );
  return out;
}
/** Exact half-space angular intervals; no angle grid or success search. */
export function circleIntervals({ a, b, c }, minimum) {
  const r = Math.hypot(a, b),
    rhs = minimum - c;
  if (r < 1e-12) return c > minimum ? [[-Math.PI, Math.PI]] : [];
  if (rhs >= r) return [];
  if (rhs <= -r) return [[-Math.PI, Math.PI]];
  const phase = Math.atan2(b, a),
    angle = Math.acos(rhs / r),
    cuts = [-Math.PI, Math.PI];
  for (const sign of [-1, 1])
    for (let n = -2; n <= 2; n++) {
      const x = phase + sign * angle + n * 2 * Math.PI;
      if (x > -Math.PI && x < Math.PI) cuts.push(x);
    }
  cuts.sort((a, b) => a - b);
  return cuts
    .slice(1)
    .map((x, i) => [cuts[i], x])
    .filter(
      ([x, y]) =>
        a * Math.cos((x + y) / 2) + b * Math.sin((x + y) / 2) + c > minimum,
    );
}
export function floorPressJoints(scene, row = {}) {
  const { joints, shift, headShift } = benchJoints(
    scene,
    row.spineX ?? 0,
    row.neckX ?? 0,
  );
  for (const side of ['left', 'right']) {
    const angle = row.armPlane?.[side] ?? 0;
    assert(Number.isFinite(angle) && Math.abs(angle) <= Math.PI);
    const a = joints.get(side + '_upper_arm'),
      e = joints.get(side + '_forearm'),
      h = joints.get(side + '_hand');
    const axis = h.position.clone().sub(a.position).normalize(),
      q = new Quaternion().setFromAxisAngle(axis, angle);
    e.position.sub(a.position).applyQuaternion(q).add(a.position);
    a.rotation.premultiply(q);
    e.rotation.premultiply(q);
  }
  const rootY = row.rootY ?? 0;
  assert(Number.isFinite(rootY) && Math.abs(rootY) < 0.08);
  for (const j of joints.values()) j.position.y += rootY;
  return { joints, shift, headShift };
}
function applyJoints(scene, joints) {
  const depth = (b) => (b.parent?.isBone ? 1 + depth(b.parent) : 0);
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
  applyJoints(g.scene, floorPressJoints(g.scene, row).joints);
  return () => {
    for (const [b, p, q, s] of old) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
export async function floorPressVirtual(row = null) {
  const v = await loadedVirtual(id);
  if (!row) return v;
  const base = v.sample,
    close = v.close,
    depth = (b) => (b.parent?.isBone ? 1 + depth(b.parent) : 0);
  const bones = [...v.mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  let undo = null;
  v.close = () => {
    undo?.();
    close();
  };
  v.sample = (time) => {
    undo?.();
    base(time);
    const digits = bones
      .filter((b) => /_(1|2|3)$/.test(b.name))
      .map((b) => [
        b,
        b.position.clone(),
        b.quaternion.clone(),
        b.scale.clone(),
      ]);
    const { joints } = floorPressJoints(v.source.scene, row),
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
      (desired.get(b.parent?.name) ?? b.parent.matrixWorld)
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
    undo = adjustSource(v.source, row);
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
export const measure = (v) => measureSupportedLoad(id, v);
function nearestInterior(intervals) {
  assert(intervals.length, 'Empty constructive intersection');
  const [a, b] = [...intervals].sort(
    (x, y) =>
      Math.min(Math.abs(x[0]), Math.abs(x[1])) -
      Math.min(Math.abs(y[0]), Math.abs(y[1])),
  )[0];
  return (a + b) / 2;
}
/** Same fixed source and all original positive weights; only declared arm planes vary. */
export async function deriveArmPlanes() {
  const vs = [];
  for (const armPlane of [
    {},
    { left: Math.PI / 2 },
    { left: -Math.PI / 2 },
    { right: Math.PI / 2 },
    { right: -Math.PI / 2 },
  ])
    vs.push(await floorPressVirtual({ armPlane }));
  const domains = semanticDomains(vs[0].mesh),
    own = Object.fromEntries(
      ['left', 'right'].map((s) => [s, new Set(domains.hand[s])]),
    );
  const all = { left: [[-Math.PI, Math.PI]], right: [[-Math.PI, Math.PI]] },
    phases = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const snapshots = vs.map((v) => v.sample(frame / 30)),
        phase = { frame };
      for (const side of ['left', 'right']) {
        const inverse = dumbbellTransform(vs[0].source.scene, side).invert(),
          selected = side === 'left' ? [0, 1, 2] : [0, 3, 4],
          local = selected.map((n) =>
            snapshots[n].map((p) => p.clone().applyMatrix4(inverse)),
          ),
          forbidden = [];
        for (let i = 0; i < 26939; i++)
          if (!own[side].has(i)) {
            const [z, p, m] = local.map((ps) => ps[i]),
              c = p.clone().add(m).multiplyScalar(0.5),
              a = z.clone().sub(c),
              b = p.clone().sub(m).multiplyScalar(0.5);
            for (const [lo, hi, r] of dumbbellSegments) {
              const planes = [
                [1, 0, 0, -lo],
                [-1, 0, 0, hi],
              ];
              for (let j = 0; j < 12; j++) {
                const t = ((j + 0.5) * Math.PI) / 6;
                planes.push([
                  0,
                  -Math.cos(t),
                  -Math.sin(t),
                  r * Math.cos(Math.PI / 12),
                ]);
              }
              let intervals = [[-Math.PI, Math.PI]];
              for (const [x, y, z, k] of planes) {
                intervals = intersect(
                  intervals,
                  circleIntervals(
                    {
                      a: x * a.x + y * a.y + z * a.z,
                      b: x * b.x + y * b.y + z * b.z,
                      c: x * c.x + y * c.y + z * c.z + k,
                    },
                    0.015 - reserve,
                  ),
                );
                if (!intervals.length) break;
              }
              forbidden.push(...intervals);
            }
          }
        phase[side] = complement(forbidden);
        all[side] = intersect(all[side], phase[side]);
        assert(
          all[side].length,
          'Complete121 original-endpoint arm-plane intersection empty ' +
            JSON.stringify({ frame, side, phase: phase[side] }),
        );
      }
      phases.push(phase);
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  return {
    armPlane: Object.fromEntries(
      ['left', 'right'].map((s) => [s, nearestInterior(all[s])]),
    ),
    intervals: all,
    phases,
    reserveMeters: reserve,
    construction:
      'complete121-closed12sided-polyhedron-halfspace-angle-intersection-original-endpoints',
  };
}
export async function derive() {
  const original = await measure(await floorPressVirtual()),
    arms = await deriveArmPlanes();
  const rootY = -0.008 - original.minimumSkinY + reserve,
    h = 0.02,
    vs = [];
  for (const spineX of [0, h, -h])
    vs.push(
      await floorPressVirtual({ armPlane: arms.armPlane, rootY, spineX }),
    );
  const domains = supportedDomains(vs[0].mesh, supportedContract(id));
  let intervals = [[-0.25, 0.25]];
  const torsoPhases = [];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = vs.map((v) => v.sample(frame / 30));
      let allowed = [];
      for (const i of domains.patches.back) {
        const c = coefficients(...points.map((ps) => ps[i].y), h);
        allowed.push(
          ...intersect(
            angularIntervals(c, -0.008 + reserve),
            angularIntervals({ a: -c.a, b: -c.b, c: -c.c }, -0.008 + reserve),
          ),
        );
      }
      allowed = merge(allowed);
      intervals = intersect(intervals, allowed);
      torsoPhases.push({ frame, allowed });
      assert(
        intervals.length,
        'Complete121 fixed back support torso interval empty',
      );
    }
  } finally {
    vs.forEach((v) => v.close());
  }
  const spineX = [...intervals.flat()].sort(
      (a, b) => Math.abs(a) - Math.abs(b),
    )[0],
    row = { rootY, spineX, armPlane: arms.armPlane },
    ns = [];
  for (const neckX of [0, h, -h])
    ns.push(await floorPressVirtual({ ...row, neckX }));
  let neckIntervals = [[-0.25, 0.25]];
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = ns.map((v) => v.sample(frame / 30));
      for (let i = 0; i < 26939; i++) {
        neckIntervals = intersect(
          neckIntervals,
          angularIntervals(
            coefficients(...points.map((ps) => ps[i].y), h),
            -0.008 + reserve,
          ),
        );
        assert(
          neckIntervals.length,
          'Complete121 whole-skin neck/floor intersection empty ' +
            JSON.stringify({ frame, vertex: i }),
        );
      }
    }
  } finally {
    ns.forEach((v) => v.close());
  }
  row.neckX = neckIntervals.some(([a, b]) => a <= 0 && b >= 0)
    ? 0
    : [...neckIntervals.flat()].sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  const physical = await measure(await floorPressVirtual(row));
  return {
    id,
    ...row,
    arms,
    torso: { intervals, phases: torsoPhases },
    neckIntervals,
    original,
    physical,
    status: physical.failures.length
      ? 'construction-rejected-not-exportable'
      : 'virtual-preflight-pass-not-exported',
    morphReference: 'original-canonical-before-placement-arm-plane',
  };
}
