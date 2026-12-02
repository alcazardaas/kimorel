/** Fixed-frame and rolling-wheel contracts on native v2 domains, never v1 human indices. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { loadedVirtual } from './character-v2-loaded-virtual.mjs';
import { meshEdges } from './character-v2-virtual-retarget.mjs';
import { supportPatches } from './character-v2-support-contracts.mjs';
import { semanticDomains, profiles } from './character-v2-loaded-contracts.mjs';
import { sharedGoals, bodyDatum } from './character-v2-shared-preflight.mjs';
import { triangleDistance } from './barbell-qa.mjs';
import {
  validateWheelGeometry,
  validateFinalPropTopology,
} from './final-motion-qa.mjs';
export const finalSupportIds = Object.keys(profiles)
  .filter((id) => profiles[id].hangingSupport || profiles[id].wheelSupport)
  .sort();
assert.equal(finalSupportIds.length, 5);
export const elasticIds = Object.keys(profiles)
  .filter((id) => profiles[id].elasticBand)
  .sort();
assert.equal(elasticIds.length, 13);
const offset = (side) =>
  new Vector3(side === 'left' ? 0.02 : -0.02, -0.055, 0.005);
export function supportDomains(mesh, id) {
  const semantic = semanticDomains(mesh),
    p = profiles[id],
    rules = [];
  if (id === 'inverted-row')
    for (const s of ['left', 'right'])
      rules.push({ patch: 'sole:' + s + '_foot' });
  if (p.wheelSupport)
    for (const s of ['left', 'right'])
      rules.push(
        { patch: 'patella:' + s + '_shin' },
        { patch: 'dorsalFoot:' + s + '_foot' },
      );
  const patches = supportPatches(mesh, { rules }),
    index = mesh.geometry.index,
    hand = new Set([...semantic.hand.left, ...semantic.hand.right]);
  const triangles = [];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [0, 1, 2].map((k) => index.getX(i + k));
    triangles.push({ ids, hand: ids.every((i) => hand.has(i)) });
  }
  return { ...semantic, patches, triangles };
}
function triangleLowerBound(ids, points, a, b) {
  // Distance between AABBs is a lower bound, so only near triangles need exact distance.
  return Math.hypot(
    ...[0, 1, 2].map((k) =>
      Math.max(
        0,
        Math.min(a.getComponent(k), b.getComponent(k)) -
          Math.max(...ids.map((i) => points[i].getComponent(k))),
        Math.min(...ids.map((i) => points[i].getComponent(k))) -
          Math.max(a.getComponent(k), b.getComponent(k)),
      ),
    ),
  );
}
export function supportTargets(profile, source) {
  if (profile.hangingSupport) {
    const s = profile.hangingSupport;
    return ['left', 'right'].map(
      (side) => new Vector3((side === 'left' ? 1 : -1) * s.span, s.height, s.z),
    );
  }
  const wheel = source.getObjectByName('ab_wheel');
  assert(wheel, 'Missing original wheel');
  return ['left', 'right'].map((side) =>
    new Vector3((side === 'left' ? 1 : -1) * 0.18, 0, 0).applyMatrix4(
      wheel.matrixWorld,
    ),
  );
}
export async function measureFinalSupport(id, v, { rootY = 0 } = {}) {
  const profile = profiles[id],
    domains = supportDomains(v.mesh, id),
    edges = meshEdges(v.mesh),
    goals = sharedGoals(
      v.actualExport ? v.actual.scene : v.source.scene,
      profile,
    );
  const original = v.source.scene;
  if (profile.wheelSupport)
    validateWheelGeometry(original.getObjectByName('ab_wheel'));
  for (const p of profile.props ?? [])
    validateFinalPropTopology(
      original.getObjectByName('equipment_' + p.id),
      p.id,
    );
  let lower = -0.08,
    upper = 0.08,
    minSkin = Infinity,
    maxEdge = 0,
    worstEdge = null,
    maxGrip = 0,
    maxPalm = 0,
    minShaft = Infinity,
    minFoot = Infinity,
    maxWheelPenetration = 0,
    maxRollingError = 0,
    minWheelGround = Infinity,
    maxWheelGround = -Infinity,
    maximumGroundPatchPlanarDrift = 0;
  const supports = Object.fromEntries(
    Object.keys(domains.patches).map((n) => [
      n,
      { min: Infinity, max: -Infinity },
    ]),
  );
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v
          .sample(f / 30)
          .map((p) =>
            p.clone().add(new Vector3(0, v.actualExport ? 0 : rootY, 0)),
          ),
        targets = supportTargets(
          profile,
          v.actualExport ? v.actual.scene : original,
        );
      goals.sample(f);
      const minimum = Math.min(...points.map((p) => p.y));
      minSkin = Math.min(minSkin, minimum);
      lower = Math.max(lower, -0.008 - minimum + rootY);
      for (const { pair, rest } of edges) {
        const r = points[pair[0]].distanceTo(points[pair[1]]) / rest;
        if (r > maxEdge) {
          maxEdge = r;
          worstEdge = {
            vertices: pair,
            time: f / 30,
            restMeters: rest,
            posedMeters: r * rest,
          };
        }
      }
      for (const [name, ids] of Object.entries(domains.patches)) {
        const gap = Math.min(...ids.map((i) => points[i].y));
        supports[name].min = Math.min(supports[name].min, gap);
        supports[name].max = Math.max(supports[name].max, gap);
        lower = Math.max(lower, -0.008 - gap + rootY);
        upper = Math.min(upper, 0.008 - gap + rootY);
        const center = ids
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ids.length);
        const support = supports[name];
        if (!support.first) support.first = center.clone();
        maximumGroundPatchPlanarDrift = Math.max(
          maximumGroundPatchPlanarDrift,
          Math.hypot(center.x - support.first.x, center.z - support.first.z),
        );
      }
      for (const [k, side] of ['left', 'right'].entries()) {
        const h = original.getObjectByName(side + '_hand'),
          marker = v.actualExport
            ? v.actual.scene
                .getObjectByName(side + '_hand_support_grip')
                .getWorldPosition(new Vector3())
            : offset(side)
                .applyQuaternion(h.getWorldQuaternion(new Quaternion()))
                .add(h.getWorldPosition(new Vector3()))
                .add(new Vector3(0, bodyDatum + rootY, 0));
        const delta = marker.clone().sub(targets[k]),
          radicand = 0.002 ** 2 - delta.x ** 2 - delta.z ** 2;
        maxGrip = Math.max(maxGrip, delta.length());
        if (radicand < 0) {
          lower = Infinity;
          upper = -Infinity;
        } else {
          const half = Math.sqrt(radicand);
          lower = Math.max(lower, -half - delta.y + rootY);
          upper = Math.min(upper, half - delta.y + rootY);
        }
        maxPalm = Math.max(
          maxPalm,
          Math.min(
            ...domains.hand[side].map((i) => points[i].distanceTo(targets[k])),
          ),
        );
      }
      const hanging = profile.hangingSupport;
      if (hanging?.prop === 'hanging-frame') {
        for (const side of ['left', 'right']) {
          const neutral = v.mesh.geometry.attributes.position,
            sole = domains.hand[side];
          void sole;
          for (let i = 0; i < points.length; i++)
            if (neutral.getY(i) < 0.035) {
              minFoot = Math.min(minFoot, points[i].y);
              lower = Math.max(lower, 0.12 - points[i].y + rootY);
            }
        }
      }
      const wheel = profile.wheelSupport
        ? (v.actualExport ? v.actual.scene : original).getObjectByName(
            'ab_wheel',
          )
        : null;
      const a = hanging
          ? new Vector3(-0.95, hanging.height, hanging.z)
          : new Vector3(-0.25, 0.18, wheel.position.z),
        b = hanging
          ? new Vector3(0.95, hanging.height, hanging.z)
          : new Vector3(0.25, 0.18, wheel.position.z),
        radius = hanging ? Math.SQRT2 * 0.014 : 0.018;
      for (const { ids, hand } of domains.triangles) {
        if (hand) {
          const center = ids
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / 3);
          if (targets.some((t) => center.distanceTo(t) < 0.12)) continue;
        }
        const bound = triangleLowerBound(ids, points, a, b);
        const d =
          (bound > radius + 0.05
            ? bound
            : triangleDistance(...ids.map((i) => points[i]), a, b)) - radius;
        minShaft = Math.min(minShaft, d);
      }
      if (wheel) {
        const expected = new Quaternion().setFromAxisAngle(
          new Vector3(1, 0, 0),
          (wheel.position.z - 0.32) / 0.18,
        );
        maxRollingError = Math.max(
          maxRollingError,
          wheel.quaternion.angleTo(expected),
        );
        assert(
          Math.abs(wheel.position.x) < 1e-6 &&
            Math.abs(wheel.position.y - 0.18) < 1e-6,
          'Rolling axle left original floor plane',
        );
        const a = wheel.geometry.attributes.position;
        let ground = Infinity;
        for (let i = 0; i < a.count; i++)
          ground = Math.min(
            ground,
            new Vector3()
              .fromBufferAttribute(a, i)
              .applyMatrix4(wheel.matrixWorld).y,
          );
        minWheelGround = Math.min(minWheelGround, ground);
        maxWheelGround = Math.max(maxWheelGround, ground);
        const inv = new Matrix4().copy(wheel.matrixWorld).invert(),
          hands = new Set([...domains.hand.left, ...domains.hand.right]);
        for (let i = 0; i < points.length; i++)
          if (!hands.has(i)) {
            const q = points[i].clone().applyMatrix4(inv);
            if (Math.abs(q.x) < 0.035)
              maxWheelPenetration = Math.max(
                maxWheelPenetration,
                0.18 - Math.hypot(q.y, q.z),
              );
          }
      }
    }
  } finally {
    v.close();
  }
  const g = goals.finish(),
    failures = [...g.failures];
  if (maxEdge > 6) failures.push('whole-mesh 6x deformation');
  if (minSkin < -0.008) failures.push('whole-skin floor penetration');
  if (maxGrip > 0.002) failures.push('fixed physical grip 2mm');
  if (maxPalm > 0.035) failures.push('physical palm contact 35mm');
  if (minShaft < -0.003) failures.push('physical support shaft clearance');
  if (maximumGroundPatchPlanarDrift > 0.008)
    failures.push('fixed floor patch planar drift');
  for (const s of Object.values(supports)) delete s.first;
  if (minFoot < 0.12) failures.push('suspended foot clearance');
  for (const [n, s] of Object.entries(supports))
    if (s.min < -0.008 || s.max > 0.008)
      failures.push('fixed floor patch ' + n);
  if (
    profile.wheelSupport &&
    (maxRollingError > 0.002 ||
      minWheelGround < -0.001 ||
      maxWheelGround > 0.008 ||
      maxWheelPenetration > 0.003)
  )
    failures.push('rolling wheel floor/no-slip/body clearance');
  return {
    id,
    status: failures.length
      ? 'preflight-rejected'
      : 'virtual-preflight-pass-not-exported',
    rootY,
    rootInterval: { lower, upper, feasible: lower <= upper },
    minimumSkinY: minSkin,
    edgeRatio: maxEdge,
    worstEdge,
    maximumGripDrift: maxGrip,
    maximumPalmGap: maxPalm,
    minimumShaftClearance: minShaft,
    minimumSuspendedFootY: Number.isFinite(minFoot) ? minFoot : null,
    supports,
    maximumGroundPatchPlanarDrift,
    maximumWheelPenetration: maxWheelPenetration,
    maximumRollingError: maxRollingError,
    minimumWheelGround: Number.isFinite(minWheelGround) ? minWheelGround : null,
    maximumWheelGround: Number.isFinite(maxWheelGround) ? maxWheelGround : null,
    authoredGoals: g.goals,
    failures,
  };
}
export async function preflightFinalSupport(id, options) {
  return measureFinalSupport(id, await loadedVirtual(id), options);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = Number(process.argv[2] ?? 0);
  for (const id of finalSupportIds)
    console.log(
      JSON.stringify(await preflightFinalSupport(id, { rootY: root })),
    );
}
