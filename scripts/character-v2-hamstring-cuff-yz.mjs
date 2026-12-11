/** Complete positive-area contact regions minus penetration rectangles; no offset search. */
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
import { profiles } from './character-v2-loaded-contracts.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import {
  attachmentDomains,
  attachmentPreflight,
} from './character-v2-band-attachments-preflight.mjs';
import { bodyDatum } from './character-v2-shared-preflight.mjs';
import { cuffId, unionIntervals } from './character-v2-hamstring-cuff.mjs';
export const markerRectangle = [-0.0225, 0.0225, -0.115, 0.115];
const valid = (r) => r[0] < r[1] && r[2] < r[3];
export function rectangleIntersection(a, b) {
  return [
    Math.max(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.min(a[3], b[3]),
  ];
}
export function rectangleUnion(rectangles) {
  assert(
    rectangles.every((r) => r.length === 4 && r.every(Number.isFinite)),
    'Finite rectangles required',
  );
  const input = rectangles.filter(valid),
    ys = [...new Set(input.flatMap((r) => r.slice(0, 2)))].sort(
      (a, b) => a - b,
    ),
    result = [];
  let previous = new Map();
  for (let k = 0; k + 1 < ys.length; k++) {
    const a = ys[k],
      b = ys[k + 1],
      zs = unionIntervals(
        input.filter((r) => r[0] <= a && r[1] >= b).map((r) => r.slice(2)),
      ),
      next = new Map();
    for (const [lo, hi] of zs) {
      const key = lo + ':' + hi,
        prior = previous.get(key);
      if (prior && prior[1] === a) {
        prior[1] = b;
        next.set(key, prior);
      } else {
        const r = [a, b, lo, hi];
        result.push(r);
        next.set(key, r);
      }
    }
    previous = next;
  }
  return result.sort(
    (a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3],
  );
}
export function intersectRegions(a, b) {
  return rectangleUnion(
    a.flatMap((x) => b.map((y) => rectangleIntersection(x, y)).filter(valid)),
  );
}
export function subtractRectangles(region, forbidden) {
  let result = region;
  for (const cut of forbidden) {
    result = result.flatMap((r) => {
      const x = rectangleIntersection(r, cut);
      if (!valid(x)) return [r];
      return [
        [r[0], x[0], r[2], r[3]],
        [x[1], r[1], r[2], r[3]],
        [x[0], x[1], r[2], x[2]],
        [x[0], x[1], x[3], r[3]],
      ].filter(valid);
    });
    assert(result.length < 20000, 'Bounded rectangle representation exceeded');
  }
  return rectangleUnion(result);
}
export function phaseCuffRegions(local, domain) {
  const center = profiles[cuffId].elasticBand.attachments[0].strap.center,
    contact = [],
    forbidden = [];
  for (const i of domain) {
    const p = local[i],
      dx = 0.145 / 2 - Math.abs(p.x - center[0]);
    if (dx < -0.025) continue;
    const y = [p.y - center[1] - 0.0325, p.y - center[1] + 0.0325],
      z = p.z - center[2];
    const intervals =
      dx <= 0.025
        ? [[z - 0.1275, z + 0.1275]]
        : [
            [z - 0.1275, z - 0.0775],
            [z + 0.0775, z + 0.1275],
          ];
    for (const [lo, hi] of intervals) {
      const r = rectangleIntersection([y[0], y[1], lo, hi], markerRectangle);
      if (valid(r)) contact.push(r);
    }
  }
  for (const p of local)
    for (const box of definitions['band-shin-strap'].boxes) {
      const dx = box[3] / 2 - Math.abs(p.x - center[0] - box[0]);
      if (dx <= 0.003) continue;
      const y = p.y - center[1] - box[1],
        z = p.z - center[2] - box[2],
        hy = box[4] / 2 - 0.003,
        hz = box[5] / 2 - 0.003;
      const r = rectangleIntersection(
        [y - hy, y + hy, z - hz, z + hz],
        markerRectangle,
      );
      if (valid(r)) forbidden.push(r);
    }
  return {
    contact: rectangleUnion(contact),
    forbidden: rectangleUnion(forbidden),
  };
}
export async function deriveCuffYZ() {
  const original = await attachmentPreflight(cuffId, { physical: false });
  assert(original.rootInterval.feasible);
  const rootY = (original.rootInterval.lower + original.rootInterval.upper) / 2;
  const v = await bandVirtual(cuffId),
    spec = profiles[cuffId].elasticBand.attachments,
    domain = attachmentDomains(v.mesh, spec)[0];
  assert.equal(domain.length, 979);
  const shape = definitions['band-shin-strap'];
  assert.deepEqual(shape.dimensions, [0.17, 0.045, 0.23]);
  assert.equal(spec[0].local[0], -0.085);
  assert.equal(spec[0].local[1], spec[0].strap.center[1]);
  assert.equal(spec[0].local[2], spec[0].strap.center[2]);
  let region = [markerRectangle];
  const phases = [];
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30),
        bone = v.source.scene.getObjectByName('right_shin'),
        origin = bone
          .getWorldPosition(new Vector3())
          .add(new Vector3(0, bodyDatum + rootY, 0)),
        inverse = bone.getWorldQuaternion(new Quaternion()).invert(),
        local = points.map((p) =>
          p
            .clone()
            .add(new Vector3(0, rootY, 0))
            .sub(origin)
            .applyQuaternion(inverse),
        );
      const phase = phaseCuffRegions(local, domain);
      region = subtractRectangles(
        intersectRegions(region, phase.contact),
        phase.forbidden,
      );
      phases.push({
        frame: f,
        ...phase,
        cumulative: region.map((r) => [...r]),
      });
    }
  } finally {
    v.close();
  }
  const ranked = region
    .map((r) => ({
      rectangle: r,
      radius: Math.min(r[1] - r[0], r[3] - r[2]) / 2,
      area: (r[1] - r[0]) * (r[3] - r[2]),
    }))
    .sort((a, b) => b.radius - a.radius || b.area - a.area);
  const chosen = ranked[0];
  return {
    id: cuffId,
    construction:
      'complete-121-contact-rectangle-unions-minus-whole-skin-penetration',
    rootY,
    rootDerivation: original.rootInterval,
    markerRectangle,
    domainVertices: domain.length,
    regions: region,
    phases,
    positiveAreaBoundaryPolicy:
      'Exact positive-area cells; measure-zero event boundaries are not exported.',
    feasible: !!chosen,
    cuffDelta: chosen
      ? [
          (chosen.rectangle[0] + chosen.rectangle[1]) / 2,
          (chosen.rectangle[2] + chosen.rectangle[3]) / 2,
        ]
      : null,
    chosenRectangle: chosen ?? null,
    originalSourceMarkerBandUnchanged: true,
  };
}
export async function measureCuffYZ(construction) {
  const { rootY, cuffDelta } = construction;
  assert(cuffDelta?.length === 2 && cuffDelta.every(Number.isFinite));
  const [dy, dz] = cuffDelta;
  assert(
    Math.abs(dy) <= 0.0225 && Math.abs(dz) <= 0.115,
    'Marker left physical cuff wall',
  );
  const original = await attachmentPreflight(cuffId, { rootY }),
    v = await bandVirtual(cuffId),
    spec = profiles[cuffId].elasticBand.attachments[0],
    domain = attachmentDomains(v.mesh, [spec])[0],
    center = new Vector3(...spec.strap.center).add(new Vector3(0, dy, dz));
  const marker = new Vector3(...spec.local).sub(center),
    boxes = definitions['band-shin-strap'].boxes;
  const { boxDepth, onBoxSurface } =
    await import('./character-v2-band-attachments-preflight.mjs');
  assert(
    onBoxSurface(marker, boxes),
    'Original marker is not on corrected physical cuff surface',
  );
  let maximumCuffGap = 0,
    maximumCuffPenetration = 0;
  let worstGap = null,
    worstPenetration = null;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30),
        bone = v.source.scene.getObjectByName(spec.bone),
        origin = bone
          .getWorldPosition(new Vector3())
          .add(new Vector3(0, bodyDatum + rootY, 0)),
        q = bone.getWorldQuaternion(new Quaternion()),
        inverse = q.clone().invert();
      const local = points.map((p) =>
        p
          .clone()
          .add(new Vector3(0, rootY, 0))
          .sub(origin)
          .applyQuaternion(inverse)
          .sub(center),
      );
      let gap = Infinity;
      for (const i of domain) {
        const p = local[i];
        if (Math.abs(p.y) <= 0.0325)
          gap = Math.min(
            gap,
            Math.abs(
              Math.min(0.145 / 2 - Math.abs(p.x), 0.205 / 2 - Math.abs(p.z)),
            ),
          );
      }
      if (gap > maximumCuffGap) {
        maximumCuffGap = gap;
        worstGap = { frame: f };
      }
      for (const [i, p] of local.entries())
        for (const box of boxes) {
          const depth = boxDepth(p, box);
          if (depth > maximumCuffPenetration) {
            maximumCuffPenetration = depth;
            worstPenetration = { frame: f, vertex: i };
          }
        }
    }
  } finally {
    v.close();
  }
  const failures = original.failures.filter(
    (f) => !['cuff gap25mm', 'cuff penetration3mm'].includes(f),
  );
  if (maximumCuffGap > 0.025) failures.push('cuff gap25mm');
  if (maximumCuffPenetration > 0.003) failures.push('cuff penetration3mm');
  return {
    ...original,
    status: failures.length
      ? 'preflight-rejected'
      : 'virtual-pass-not-exported',
    maximumCuffGap,
    maximumCuffPenetration,
    correctedCuffCenter: center.toArray(),
    originalMarkerUnchanged: true,
    originalTubeEndpointsUnchanged: true,
    originalOtherPredicates: original,
    worstCorrectedCuff: { gap: worstGap, penetration: worstPenetration },
    failures,
  };
}
