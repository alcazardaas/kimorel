/** All26 body/equipment diagnostics; only complete standing-dumbbell contracts may advance. */
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import {
  loadedVirtual,
  dumbbellTransform,
} from './character-v2-loaded-virtual.mjs';
import { meshEdges } from './character-v2-virtual-retarget.mjs';
import { profileGoals } from './character-v2-profile-goals.mjs';
import {
  loadedIds,
  standingDumbbellIds,
  profiles,
  semanticDomains,
  measureDumbbells,
  loadedSoles,
  polyDepth,
} from './character-v2-loaded-contracts.mjs';
export async function measureLoaded(id, v) {
  const p = profiles[id],
    domains = semanticDomains(v.mesh),
    edges = meshEdges(v.mesh),
    soles = loadedSoles(v.mesh),
    goals = profileGoals(v.actual.scene, {
      ...p,
      jointTravel: (p.jointTravel ?? []).filter((g) =>
        v.actual.scene.getObjectByName(g.bone),
      ),
    });
  let worstEdge = null,
    worstBodyContact = null;
  let minimumSkinY = Infinity,
    edgeRatio = 0,
    maximumGripGap = 0,
    minimumHeadClearance = Infinity,
    maximumBodyPenetration = 0,
    maximumSolePlanarDrift = 0,
    maximumSharedLoadPenetration = 0;
  const support = Object.fromEntries(
    Object.keys(soles).map((n) => [
      n,
      { minimumY: Infinity, maximumY: -Infinity, first: null },
    ]),
  );
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      goals.sample(f);
      minimumSkinY = Math.min(minimumSkinY, ...points.map((p) => p.y));
      for (const { pair, rest } of edges) {
        const ratio = points[pair[0]].distanceTo(points[pair[1]]) / rest;
        if (ratio > edgeRatio) {
          edgeRatio = ratio;
          worstEdge = {
            vertices: pair,
            time: f / 30,
            restMeters: rest,
            posedMeters: ratio * rest,
          };
        }
      }
      for (const [n, ids] of Object.entries(soles)) {
        const gap = Math.min(...ids.map((i) => points[i].y)),
          s = support[n];
        s.minimumY = Math.min(s.minimumY, gap);
        s.maximumY = Math.max(s.maximumY, gap);
        const center = ids
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ids.length);
        if (!s.first) s.first = center.clone();
        maximumSolePlanarDrift = Math.max(
          maximumSolePlanarDrift,
          Math.hypot(center.x - s.first.x, center.z - s.first.z),
        );
      }
      if (p.equipment) {
        const transforms = Object.fromEntries(
            (p.equipmentHands ?? ['left', 'right']).map((s) => [
              s,
              dumbbellTransform(v.source.scene, s),
            ]),
          ),
          m = measureDumbbells(points, transforms, domains);
        maximumGripGap = Math.max(maximumGripGap, m.maximumGripGap);
        minimumHeadClearance = Math.min(
          minimumHeadClearance,
          m.minimumHeadClearance,
        );
        if (m.maximumBodyPenetration > maximumBodyPenetration) {
          maximumBodyPenetration = m.maximumBodyPenetration;
          worstBodyContact = { ...m.worstBodyContact, time: f / 30 };
        }
      } else {
        const load = v.source.scene.getObjectByName(
            p.sharedBar ? 'barbell' : 'landmine',
          ),
          inverse = load.matrixWorld.clone().invert();
        const segments = p.sharedBar
          ? [
              [-0.75, 0.75, 0.012],
              [-0.67, -0.62, 0.16],
              [0.62, 0.67, 0.16],
            ]
          : [
              [0, 1.8, 0.012],
              [1.4, 1.45, 0.13],
            ];
        const hands = new Set([...domains.hand.left, ...domains.hand.right]);
        for (let i = 0; i < points.length; i++)
          if (!hands.has(i))
            maximumSharedLoadPenetration = Math.max(
              maximumSharedLoadPenetration,
              polyDepth(points[i].clone().applyMatrix4(inverse), segments),
            );
      }
    }
  } finally {
    v.close();
  }
  const authored = goals.finish(),
    failures = [...authored.failures];
  if (minimumSkinY < -0.008) failures.push('Whole-skin floor penetration');
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  if (p.equipment) {
    if (!(maximumGripGap < 0.008))
      failures.push('Actual semantic hand/handle8mm gap');
    if (!(minimumHeadClearance > 0.002))
      failures.push('Original2mm head clearance');
    if (maximumBodyPenetration > 0.015)
      failures.push('Original15mm dumbbell/body penetration');
  }
  if (standingDumbbellIds.includes(id)) {
    if (maximumSolePlanarDrift > 0.008)
      failures.push('Fixed sole planar drift');
    for (const [n, s] of Object.entries(support))
      if (
        s.minimumY < -0.008 ||
        s.maximumY > 0.008 ||
        s.maximumY - s.minimumY >= 0.008
      )
        failures.push(n + ' fixed floor support');
  } else
    failures.push(
      p.sharedBar
        ? 'Pending independent two-palm/shaft/collar/pad/floor-phase contracts'
        : p.landminePivot
          ? 'Pending fixed-pivot/distal-palm/shaft/plate contracts'
          : 'Pending independent supine bench/head support or side-paired physical surface contracts',
    );
  for (const s of Object.values(support)) delete s.first;
  return {
    id,
    family: p.sharedBar
      ? 'shared-bar'
      : p.landminePivot
        ? 'landmine'
        : standingDumbbellIds.includes(id)
          ? 'standing-dumbbell'
          : 'supported-dumbbell',
    status: failures.length
      ? 'pending-not-exportable'
      : 'virtual-preflight-pass-not-exported',
    minimumSkinY,
    edgeRatio,
    worstEdge,
    worstBodyContact,
    maximumGripGap: p.equipment ? maximumGripGap : null,
    minimumHeadClearance: p.equipment ? minimumHeadClearance : null,
    maximumBodyPenetration: p.equipment ? maximumBodyPenetration : null,
    maximumSharedLoadPenetration: p.equipment
      ? null
      : maximumSharedLoadPenetration,
    maximumSolePlanarDrift,
    supports: support,
    authoredGoals: authored.goals,
    failures,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const id of loadedIds) {
    try {
      console.log(JSON.stringify(await preflightLoaded(id)));
    } catch (e) {
      console.log(
        JSON.stringify({ id, status: 'preflight-error', error: e.message }),
      );
    }
  }

export async function preflightLoaded(id) {
  return measureLoaded(id, await loadedVirtual(id));
}
