/** Independent native-body attachment feasibility; no export or promotion. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
import {
  bandIds,
  palmFamily,
  bandVirtual,
  bandEndpoints,
  intervalForGrip,
} from './character-v2-band-preflight.mjs';
import { meshEdges } from './character-v2-virtual-retarget.mjs';
import {
  profiles,
  loadedSoles,
  semanticDomains,
} from './character-v2-loaded-contracts.mjs';
import { bodyDatum, sharedGoals } from './character-v2-shared-preflight.mjs';
import {
  supportPatches,
  penetration,
} from './character-v2-support-contracts.mjs';
import { validateAttachmentEquipment } from './band-attachments-qa.mjs';
import { validateBandGeometry } from './band-qa.mjs';
import { triangleDistance } from './barbell-qa.mjs';
export const attachmentIds = bandIds.filter((id) => !palmFamily.includes(id));
assert.equal(attachmentIds.length, 7);
const shapes = {
  'band-shin-strap': { axis: 1, length: 0.045, inner: [0.145, 0.205] },
  'band-knee-strap': { axis: 1, length: 0.055, inner: [0.174, 0.174] },
  'band-foot-strap': { axis: 2, length: 0.05, inner: [0.125, 0.112] },
};
const vec = (v) => new Vector3(...v);
export function boxDepth(point, box) {
  const d = [0, 1, 2].map(
    (k) => box[k + 3] / 2 - Math.abs(point.getComponent(k) - box[k]),
  );
  return d.every((v) => v > 0) ? Math.min(...d) : 0;
}
export function onBoxSurface(point, boxes) {
  return boxes.some(
    (b) =>
      [0, 1, 2].every(
        (k) => Math.abs(point.getComponent(k) - b[k]) <= b[k + 3] / 2 + 1e-6,
      ) &&
      [0, 1, 2].some(
        (k) =>
          Math.abs(Math.abs(point.getComponent(k) - b[k]) - b[k + 3] / 2) <
          1e-6,
      ),
  );
}
/** Fixed native semantic/anatomical fields, independent of the legacy skinBounds. */
export function attachmentDomains(mesh, spec) {
  const hands = semanticDomains(mesh).hand;
  return spec.map((a) => {
    if (a.bone.endsWith('_hand')) return hands[a.bone.split('_')[0]];
    const out = [],
      p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const weights = {};
      for (let k = 0; k < 4; k++) {
        const w = mesh.geometry.attributes.skinWeight.getComponent(i, k);
        if (w > 0)
          weights[
            mesh.skeleton.bones[
              mesh.geometry.attributes.skinIndex.getComponent(i, k)
            ].name
          ] = w;
      }
      const knee = a.strap.id === 'band-knee-strap';
      if (
        knee
          ? p.getY(i) > 0.43 &&
            p.getY(i) < 0.55 &&
            p.getX(i) < -0.08 &&
            (weights.right_shin ?? 0) + (weights.right_thigh ?? 0) > 0.8
          : a.bone === 'right_foot'
            ? (weights.right_foot ?? 0) > 0.8
            : p.getY(i) > 0.1 &&
              p.getY(i) < 0.5 &&
              (weights.right_shin ?? 0) + (weights.right_foot ?? 0) > 0.8
      )
        out.push(i);
    }
    assert(out.length > 0, 'Missing native anatomical attachment field');
    return out;
  });
}
function triangleBound(ids, points, a, b) {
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
/** Complete triangle/closed-box separation; AABB bounds only skip certified far faces. */
export function triangleBoxDistance(points, box) {
  const lower = Math.hypot(
    ...[0, 1, 2].map((k) =>
      Math.max(
        0,
        box[2 * k] - Math.max(...points.map((p) => p.getComponent(k))),
        Math.min(...points.map((p) => p.getComponent(k))) - box[2 * k + 1],
      ),
    ),
  );
  if (lower > 0.002) return lower;
  if (
    points.some((p) =>
      [0, 1, 2].every(
        (k) =>
          p.getComponent(k) >= box[2 * k] &&
          p.getComponent(k) <= box[2 * k + 1],
      ),
    )
  )
    return 0;
  const corners = Array.from(
    { length: 8 },
    (_, i) => new Vector3(...[0, 1, 2].map((k) => box[2 * k + ((i >> k) & 1)])),
  );
  let distance = Infinity;
  for (let i = 0; i < 8; i++)
    for (let axis = 0; axis < 3; axis++)
      if (!(i & (1 << axis)))
        distance = Math.min(
          distance,
          triangleDistance(...points, corners[i], corners[i | (1 << axis)]),
        );
  for (let axis = 0; axis < 3; axis++)
    for (let side = 0; side < 2; side++) {
      const other = [0, 1, 2].filter((k) => k !== axis),
        base = side << axis,
        a = base,
        b = base | (1 << other[0]),
        c = b | (1 << other[1]),
        d = base | (1 << other[1]);
      for (const face of [
        [a, b, c],
        [a, c, d],
      ])
        for (let edge = 0; edge < 3; edge++)
          distance = Math.min(
            distance,
            triangleDistance(
              ...face.map((i) => corners[i]),
              points[edge],
              points[(edge + 1) % 3],
            ),
          );
    }
  return distance;
}
export async function attachmentPreflight(
  id,
  { rootY = 0, physical = true, virtual } = {},
) {
  assert(attachmentIds.includes(id));
  const v = virtual ?? (await bandVirtual(id)),
    profile = profiles[id],
    spec = profile.elasticBand.attachments;
  assert(spec?.length);
  const patches = attachmentDomains(v.mesh, spec),
    terminal = new Set(patches.flat()),
    edges = meshEdges(v.mesh),
    soles = Object.fromEntries(
      Object.entries(loadedSoles(v.mesh)).filter(([n]) =>
        profile.contacts?.includes(n.split(':')[1]),
      ),
    );
  const index = v.mesh.geometry.index,
    triangles = [];
  for (let i = 0; i < index.count; i += 3) {
    const ids = [0, 1, 2].map((j) => index.getX(i + j));
    triangles.push({ ids, terminal: ids.every((j) => terminal.has(j)) });
  }
  const scene = v.actualExport ? v.actual.scene : v.source.scene;
  const tube = scene.getObjectByName('elastic_band');
  validateBandGeometry(v.source.scene.getObjectByName('elastic_band'));
  for (const [i, a] of spec.entries()) {
    const marker = v.source.scene.getObjectByName('band_distal_' + i),
      bone = v.source.scene.getObjectByName(a.bone);
    assert.equal(marker.parent, bone);
    assert(marker.position.distanceTo(vec(a.local)) < 1e-6);
    if (a.strap) {
      const cuff = v.source.scene.getObjectByName('band_strap_' + i);
      assert.equal(cuff.parent, bone);
      assert(cuff.position.distanceTo(vec(a.strap.center)) < 1e-6);
      validateAttachmentEquipment(new Mesh(cuff.geometry), a.strap.id);
      assert(
        onBoxSurface(
          vec(a.local).sub(vec(a.strap.center)),
          definitions[a.strap.id].boxes,
        ),
      );
    }
  }
  if (spec.length === 2)
    validateAttachmentEquipment(
      new Mesh(v.source.scene.getObjectByName('band_handle').geometry),
      'band-handle',
    );
  const seat = profile.props?.some((p) => p.id === 'bench')
    ? supportPatches(v.mesh, { rules: [{ patch: 'seat' }] }).seat
    : null;
  const props = (profile.props ?? []).map((p) => ({
    ...p,
    boxes: definitions[p.id].boxes.map(([x, y, z, sx, sy, sz]) => [
      x + p.translation[0] - sx / 2,
      x + p.translation[0] + sx / 2,
      y + p.translation[1] - sy / 2,
      y + p.translation[1] + sy / 2,
      z + p.translation[2] - sz / 2,
      z + p.translation[2] + sz / 2,
    ]),
  }));
  const contacts = Object.fromEntries(
    Object.keys(soles).map((n) => [
      n,
      { min: Infinity, max: -Infinity, drift: 0, first: null },
    ]),
  );
  let lower = -0.08,
    upper = 0.08,
    minSkin = Infinity,
    maxEdge = 0,
    maxEndpoint = 0,
    maxCuffGap = 0,
    maxCuffPenetration = 0,
    minBandClearance = Infinity,
    maxHandleGrip = 0,
    maxPalmSurfaceGap = 0,
    minHandleClearance = Infinity,
    maxPropPenetration = 0,
    maxSeatGap = 0,
    minBandY = Infinity,
    minimumAnchorClearance = Infinity,
    minLength = Infinity,
    maxLength = 0;
  const worst = {},
    goals = sharedGoals(v.source.scene, profile);
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v
          .sample(f / 30)
          .map((p) => p.add(new Vector3(0, v.actualExport ? 0 : rootY, 0))),
        ends = bandEndpoints(scene),
        offset = new Vector3(0, bodyDatum + rootY, 0);
      goals.sample(f);
      const floor = Math.min(...points.map((p) => p.y));
      minSkin = Math.min(minSkin, floor);
      lower = Math.max(lower, -0.008 - floor + rootY);
      for (const { pair, rest } of edges)
        maxEdge = Math.max(
          maxEdge,
          points[pair[0]].distanceTo(points[pair[1]]) / rest,
        );
      for (const [name, ids] of Object.entries(soles)) {
        const c = contacts[name],
          gap = Math.min(...ids.map((i) => points[i].y)),
          center = ids
            .reduce((s, i) => s.add(points[i]), new Vector3())
            .multiplyScalar(1 / ids.length);
        c.min = Math.min(c.min, gap);
        c.max = Math.max(c.max, gap);
        c.first ??= center.clone();
        c.drift = Math.max(
          c.drift,
          Math.hypot(center.x - c.first.x, center.z - c.first.z),
        );
        lower = Math.max(lower, -0.008 - gap + rootY);
        upper = Math.min(upper, 0.008 - gap + rootY);
      }
      const markers = spec.map((a, i) => {
        if (v.actualExport)
          return scene
            .getObjectByName('band_distal_' + i)
            .getWorldPosition(new Vector3());
        const bone = v.source.scene.getObjectByName(a.bone);
        return vec(a.local)
          .applyQuaternion(bone.getWorldQuaternion(new Quaternion()))
          .add(bone.getWorldPosition(new Vector3()))
          .add(offset);
      });
      const target =
          markers.length === 2
            ? markers[0].clone().add(markers[1]).multiplyScalar(0.5)
            : markers[0],
        delta = target.clone().sub(ends[1]),
        interval = intervalForGrip(delta, rootY);
      maxEndpoint = Math.max(maxEndpoint, delta.length());
      lower = Math.max(lower, interval.lower);
      upper = Math.min(upper, interval.upper);
      const len = ends[0].distanceTo(ends[1]);
      minLength = Math.min(minLength, len);
      maxLength = Math.max(maxLength, len);
      if (!physical) continue;
      for (const [i, a] of spec.entries())
        if (a.strap) {
          const bone = v.source.scene.getObjectByName(a.bone),
            q = bone.getWorldQuaternion(new Quaternion()),
            center = vec(a.strap.center)
              .applyQuaternion(q)
              .add(bone.getWorldPosition(new Vector3()))
              .add(offset),
            inverse = v.actualExport
              ? scene
                  .getObjectByName('band_strap_' + i)
                  .matrixWorld.clone()
                  .invert()
              : new Matrix4().compose(center, q, new Vector3(1, 1, 1)).invert(),
            shape = shapes[a.strap.id],
            other = [0, 1, 2].filter((k) => k !== shape.axis);
          let gap = Infinity,
            depth = 0;
          for (const j of patches[i]) {
            const p = points[j].clone().applyMatrix4(inverse);
            if (Math.abs(p.getComponent(shape.axis)) <= shape.length / 2 + 0.01)
              gap = Math.min(
                gap,
                Math.abs(
                  Math.min(
                    ...other.map(
                      (axis, k) =>
                        shape.inner[k] / 2 - Math.abs(p.getComponent(axis)),
                    ),
                  ),
                ),
              );
          }
          for (const p of points) {
            const local = p.clone().applyMatrix4(inverse);
            for (const box of definitions[a.strap.id].boxes)
              depth = Math.max(depth, boxDepth(local, box));
          }
          if (gap > maxCuffGap) {
            maxCuffGap = gap;
            worst.cuffGap = { frame: f, attachment: i };
          }
          if (depth > maxCuffPenetration) {
            maxCuffPenetration = depth;
            worst.cuffPenetration = { frame: f, attachment: i };
          }
        }
      if (markers.length === 2) {
        const center = scene
          .getObjectByName('band_handle')
          .getWorldPosition(new Vector3());
        for (const [i, m] of markers.entries())
          maxHandleGrip = Math.max(
            maxHandleGrip,
            m.distanceTo(
              center.clone().add(new Vector3(i === 0 ? 0.065 : -0.065, 0, 0)),
            ),
          );
        const a = center.clone().add(new Vector3(-0.095, 0, 0)),
          b = center.clone().add(new Vector3(0.095, 0, 0));
        for (const tri of triangles)
          if (!tri.terminal) {
            const bound = triangleBound(tri.ids, points, a, b);
            minHandleClearance = Math.min(
              minHandleClearance,
              bound > 0.028
                ? bound - 0.025
                : triangleDistance(...tri.ids.map((i) => points[i]), a, b) -
                    0.025,
            );
          }
      }
      for (const [i, a] of spec.entries())
        if (a.bone.endsWith('_hand')) {
          const target =
            spec.length === 2
              ? scene
                  .getObjectByName('band_handle')
                  .getWorldPosition(new Vector3())
              : ends[1];
          const direction = ends[1].clone().sub(ends[0]).normalize();
          let gap = Infinity;
          for (const j of patches[i]) {
            const p = points[j].clone().sub(target);
            if (spec.length === 2) {
              const q = [
                Math.abs(p.x) - 0.095,
                Math.abs(p.y) - 0.0175,
                Math.abs(p.z) - 0.0175,
              ];
              gap = Math.min(
                gap,
                Math.abs(
                  Math.hypot(...q.map((x) => Math.max(0, x))) +
                    Math.min(Math.max(...q), 0),
                ),
              );
            } else {
              const t = Math.max(-0.01, Math.min(0.01, p.dot(direction)));
              gap = Math.min(
                gap,
                Math.abs(p.addScaledVector(direction, -t).length() - 0.009),
              );
            }
          }
          maxPalmSurfaceGap = Math.max(maxPalmSurfaceGap, gap);
        }
      const direction = ends[1].clone().sub(ends[0]).normalize();
      for (const tri of triangles) {
        const a = ends[0],
          b = ends[1].clone();
        if (tri.terminal)
          b.addScaledVector(direction, spec.length === 2 ? -0.16 : -0.1);
        const bound = triangleBound(tri.ids, points, a, b);
        if (bound > 0.012) {
          minBandClearance = Math.min(minBandClearance, bound - 0.009);
          continue;
        }
        const gap =
          triangleDistance(...tri.ids.map((i) => points[i]), a, b) - 0.009;
        if (gap < minBandClearance) {
          minBandClearance = gap;
          worst.band = { frame: f, vertices: tri.ids, terminal: tri.terminal };
        }
      }
      tube.skeleton.update();
      for (let i = 0; i < 72; i++)
        minBandY = Math.min(
          minBandY,
          tube
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(tube.matrixWorld).y,
        );
      const anchor = props.find((p) => p.id === 'band-anchor');
      for (const tri of triangles)
        for (const box of anchor.boxes)
          minimumAnchorClearance = Math.min(
            minimumAnchorClearance,
            triangleBoxDistance(
              tri.ids.map((i) => points[i]),
              box,
            ),
          );
      for (const p of points)
        for (const prop of props)
          for (const box of prop.boxes)
            maxPropPenetration = Math.max(
              maxPropPenetration,
              penetration(p, box),
            );
      if (seat) {
        const top = props.find((p) => p.id === 'bench').boxes[0],
          candidates = seat
            .map((i) => points[i])
            .filter(
              (p) =>
                p.x >= top[0] &&
                p.x <= top[1] &&
                p.z >= top[4] &&
                p.z <= top[5],
            );
        maxSeatGap = Math.max(
          maxSeatGap,
          candidates.length
            ? Math.abs(Math.min(...candidates.map((p) => p.y - top[3])))
            : Infinity,
        );
      }
    }
  } finally {
    v.close();
  }
  const failures = [...goals.finish().failures];
  if (maxEdge > 6) failures.push('whole-mesh 6x');
  if (minSkin < -0.008) failures.push('whole-skin floor8mm');
  if (maxEndpoint > 0.002) failures.push('fixed endpoint2mm');
  if (lower > upper) failures.push('empty complete root interval');
  for (const [n, c] of Object.entries(contacts)) {
    delete c.first;
    if (c.min < -0.008 || c.max > 0.008 || c.drift > 0.008)
      failures.push('fixed sole8mm ' + n);
  }
  if (physical) {
    if (maxCuffGap > 0.025) failures.push('cuff gap25mm');
    if (maxCuffPenetration > 0.003) failures.push('cuff penetration3mm');
    if (minBandClearance < -0.003) failures.push('band/body clearance3mm');
    if (maxHandleGrip > 0.002) failures.push('two-hand grip2mm');
    if (maxPalmSurfaceGap > 0.002) failures.push('actual palm surface2mm');
    if (minHandleClearance < -0.003) failures.push('handle/body clearance3mm');
    if (minBandY < -0.001) failures.push('band floor1mm');
    if (minimumAnchorClearance < 0.002)
      failures.push('anchor whole-skin separation2mm');
    if (maxPropPenetration > 0.015) failures.push('fixed prop penetration15mm');
    if (maxSeatGap > 0.035) failures.push('finite seat35mm');
  }
  const band = profile.elasticBand;
  if (
    minLength / band.restLength < band.minStretch ||
    maxLength / band.restLength > band.maxStretch ||
    maxLength - minLength < band.minExcursion
  )
    failures.push('original stretch/excursion');
  return {
    id,
    status: failures.length
      ? 'preflight-rejected'
      : 'virtual-pass-not-exported',
    rootY,
    physical,
    rootInterval: { lower, upper, feasible: lower <= upper },
    minimumSkinY: minSkin,
    maximumEdgeRatio: maxEdge,
    maximumEndpointDrift: maxEndpoint,
    maximumCuffGap: Number.isFinite(maxCuffGap) ? maxCuffGap : null,
    cuffPatchIntersectionPresent: Number.isFinite(maxCuffGap),
    maximumCuffPenetration: maxCuffPenetration,
    minimumBandClearance: Number.isFinite(minBandClearance)
      ? minBandClearance
      : null,
    maximumHandleGrip: maxHandleGrip,
    maximumPalmSurfaceGap: maxPalmSurfaceGap,
    minimumHandleClearance: Number.isFinite(minHandleClearance)
      ? minHandleClearance
      : null,
    minimumAnchorClearance: Number.isFinite(minimumAnchorClearance)
      ? minimumAnchorClearance
      : null,
    maximumPropPenetration: maxPropPenetration,
    maximumSeatGap: maxSeatGap,
    minimumBandY: Number.isFinite(minBandY) ? minBandY : null,
    bandLengthRange: [minLength, maxLength],
    contacts,
    worst,
    failures,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  for (const id of attachmentIds) {
    const initial = await attachmentPreflight(id, { physical: false });
    console.log(JSON.stringify({ stage: 'root-interval', ...initial }));
    if (initial.rootInterval.feasible) {
      const rootY =
        (initial.rootInterval.lower + initial.rootInterval.upper) / 2;
      console.log(
        JSON.stringify({
          stage: 'complete-physical',
          ...(await attachmentPreflight(id, { rootY })),
        }),
      );
    }
  }
}
