/** Read-only all-five physical preflight. Virtual evidence is never an export. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import {
  loadedVirtual,
  dumbbellTransform,
} from './character-v2-loaded-virtual.mjs';
import { meshEdges } from './character-v2-virtual-retarget.mjs';
import {
  profiles,
  measureDumbbells,
} from './character-v2-loaded-contracts.mjs';
import { profileGoals } from './character-v2-profile-goals.mjs';
import { penetration } from './character-v2-support-contracts.mjs';
import {
  supportedLoadIds,
  supportedContract,
  supportedDomains,
  pairedSurfaceGap,
  rootInterval,
} from './character-v2-supported-loads-contracts.mjs';
export async function measureSupportedLoad(id, v) {
  const contract = supportedContract(id),
    domains = supportedDomains(v.mesh, contract),
    edges = meshEdges(v.mesh),
    p = profiles[id];
  const goals = profileGoals(v.source.scene, p),
    supports = contract.rules.map((rule) => ({
      ...rule,
      min: Infinity,
      max: -Infinity,
      planarDrift: 0,
      first: null,
      vertices: domains.patches[rule.patch].length,
    }));
  let minimumSkinY = Infinity,
    edgeRatio = 0,
    worstEdge = null,
    maximumGripGap = 0,
    minimumHeadClearance = Infinity,
    maximumBodyPenetration = 0,
    worstBodyContact = null,
    maximumPropPenetration = 0,
    maximumPairedBoneError = 0,
    maximumPairedSurfaceGap = 0,
    maximumPairedSurfaceDrift = 0,
    maximumSupportOverhang = 0;
  const pairFirst = new Map();
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = v.sample(frame / 30);
      goals.sample(frame);
      minimumSkinY = Math.min(minimumSkinY, ...points.map((p) => p.y));
      for (const { pair, rest } of edges) {
        const ratio = points[pair[0]].distanceTo(points[pair[1]]) / rest;
        if (ratio > edgeRatio) {
          edgeRatio = ratio;
          worstEdge = {
            vertices: pair,
            time: frame / 30,
            restMeters: rest,
            posedMeters: ratio * rest,
          };
        }
      }
      const transforms = Object.fromEntries(
        (p.equipmentHands ?? ['left', 'right']).map((side) => [
          side,
          v.actualExport
            ? v.actual.scene
                .getObjectByName(side + '_hand_dumbbell')
                .matrixWorld.clone()
            : dumbbellTransform(v.source.scene, side),
        ]),
      );
      const m = measureDumbbells(points, transforms, domains);
      maximumGripGap = Math.max(maximumGripGap, m.maximumGripGap);
      minimumHeadClearance = Math.min(
        minimumHeadClearance,
        m.minimumHeadClearance,
      );
      if (m.maximumBodyPenetration > maximumBodyPenetration) {
        maximumBodyPenetration = m.maximumBodyPenetration;
        worstBodyContact = { ...m.worstBodyContact, time: frame / 30 };
      }
      for (const s of supports) {
        if (frame / 120 < s.from || frame / 120 > s.to) continue;
        const ids = domains.patches[s.patch],
          low = Math.min(...ids.map((i) => points[i].y));
        s.min = Math.min(s.min, low);
        s.max = Math.max(s.max, low);
        const center = ids
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ids.length);
        if (!s.first) s.first = center.clone();
        s.planarDrift = Math.max(
          s.planarDrift,
          Math.hypot(center.x - s.first.x, center.z - s.first.z),
        );
        if (s.bounds) {
          // A support witness must be on the actual finite face, not its infinite plane.
          const witnesses = ids.filter(
            (i) => Math.abs(points[i].y - low) < 0.001,
          );
          for (const i of witnesses)
            maximumSupportOverhang = Math.max(
              maximumSupportOverhang,
              s.bounds[0] - points[i].x,
              points[i].x - s.bounds[1],
              s.bounds[4] - points[i].z,
              points[i].z - s.bounds[5],
            );
        }
      }
      for (const prop of contract.props)
        for (const box of prop.boxes)
          for (const point of points)
            maximumPropPenetration = Math.max(
              maximumPropPenetration,
              penetration(point, box),
            );
      for (const pair of domains.paired) {
        const a = v.actual.scene
            .getObjectByName(pair.a)
            .getWorldPosition(new Vector3()),
          b = v.actual.scene
            .getObjectByName(pair.b)
            .getWorldPosition(new Vector3());
        maximumPairedBoneError = Math.max(
          maximumPairedBoneError,
          b.sub(a).distanceTo(new Vector3(...pair.offset)),
        );
        const gap = pairedSurfaceGap(points, pair.aSkin, pair.bSkin);
        maximumPairedSurfaceGap = Math.max(maximumPairedSurfaceGap, gap);
        if (frame === 0) pairFirst.set(pair, gap);
        maximumPairedSurfaceDrift = Math.max(
          maximumPairedSurfaceDrift,
          Math.abs(gap - pairFirst.get(pair)),
        );
      }
    }
  } finally {
    v.close();
  }
  const authored = goals.finish(),
    failures = [...authored.failures];
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  if (minimumSkinY < -0.008) failures.push('Whole-skin 8mm floor penetration');
  if (maximumGripGap > 0.008) failures.push('Actual hand/handle 8mm gap');
  if (minimumHeadClearance < 0.002)
    failures.push('Original 2mm head clearance');
  if (maximumBodyPenetration > 0.015)
    failures.push('Original 15mm dumbbell/body penetration');
  if (maximumPropPenetration > 0.015)
    failures.push('Original 15mm support/body penetration');
  if (maximumSupportOverhang > 0)
    failures.push('Physical support face footprint');
  if (
    maximumPairedBoneError > 0.005 ||
    maximumPairedSurfaceGap > 0.005 ||
    maximumPairedSurfaceDrift > 0.005
  )
    failures.push('Paired bone and actual foot surfaces 5mm');
  for (const s of supports) {
    delete s.first;
    if (s.min < s.plane - s.tolerance || s.max > s.plane + s.tolerance)
      failures.push(s.patch + ' fixed physical support');
    if (s.max - s.min >= 0.008 || s.planarDrift > 0.008)
      failures.push(s.patch + ' fixed patch sliding/drift');
  }
  assert.equal(
    contract.sliding.length,
    0,
    'New sliding contract needs explicit support',
  );
  return {
    id,
    status: failures.length
      ? 'preflight-rejected'
      : 'virtual-preflight-pass-not-exported',
    samples: 121,
    edges: edges.length,
    minimumSkinY,
    edgeRatio,
    worstEdge,
    maximumGripGap,
    minimumHeadClearance,
    maximumBodyPenetration,
    worstBodyContact,
    maximumPropPenetration,
    maximumSupportOverhang,
    maximumPairedBoneError,
    maximumPairedSurfaceGap,
    maximumPairedSurfaceDrift,
    supports,
    rootInterval: rootInterval(minimumSkinY, supports),
    authoredGoals: authored.goals,
    failures,
  };
}
export async function preflightSupportedLoad(id) {
  return measureSupportedLoad(id, await loadedVirtual(id));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const id of supportedLoadIds)
    console.log(JSON.stringify(await preflightSupportedLoad(id)));
