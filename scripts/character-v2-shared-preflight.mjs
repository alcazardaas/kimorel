/** Whole-candidate shared-load preflight on unchanged body and declared constant root. */
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import { loadedVirtual } from './character-v2-loaded-virtual.mjs';
import { meshEdges } from './character-v2-virtual-retarget.mjs';
import { profileGoals } from './character-v2-profile-goals.mjs';
import { validateBarGeometry } from './barbell-qa.mjs';
import { validateLandmineGeometry } from './landmine-qa.mjs';
import {
  sharedIds,
  sharedDomains,
  sharedFrame,
} from './character-v2-shared-load-physics.mjs';
export const bodyDatum = -0.008360867388546467;
export function sharedGoals(scene, profile) {
  const rig = profileGoals(scene, {
    ...profile,
    jointTravel: (profile.jointTravel ?? []).filter(
      (g) => scene.getObjectByName(g.bone)?.isBone,
    ),
  });
  const equipment = (profile.jointTravel ?? [])
    .filter((g) => !scene.getObjectByName(g.bone)?.isBone)
    .map((g) => ({ ...g, mode: 'travel', maximum: 0, first: null }));
  return {
    sample(frame) {
      rig.sample(frame);
      for (const g of equipment) {
        const object = scene.getObjectByName(g.bone);
        if (!object) throw new Error('Missing physical goal object ' + g.bone);
        const value = object
          .getWorldPosition(new Vector3())
          .getComponent(g.axis);
        if (frame === 0) g.first = value;
        g.maximum = Math.max(g.maximum, Math.abs(value - g.first));
      }
    },
    finish() {
      const r = rig.finish();
      for (const g of equipment) {
        if (g.maximum < g.minMeters || g.maximum > g.maxMeters)
          r.failures.push('Authored physical-object travel ' + g.bone);
        delete g.first;
      }
      return { goals: [...r.goals, ...equipment], failures: r.failures };
    },
  };
}

export async function sharedVirtual(id) {
  const v = await loadedVirtual(id);
  if (id.startsWith('landmine-')) {
    const rest = v.actual.scene
        .getObjectsByProperty('isBone', true)
        .filter((b) => /^left_.*_(1|2|3)$/.test(b.name))
        .map((b) => ({
          bone: b,
          position: b.position.clone(),
          quaternion: b.quaternion.clone(),
          scale: b.scale.clone(),
        })),
      base = v.sample;
    v.sample = (t) => {
      base(t);
      for (const r of rest) {
        r.bone.position.copy(r.position);
        r.bone.quaternion.copy(r.quaternion);
        r.bone.scale.copy(r.scale);
      }
      v.actual.scene.updateMatrixWorld(true);
      v.mesh.skeleton.update();
      return Array.from({ length: 26939 }, (_, i) =>
        v.mesh
          .getVertexPosition(i, new Vector3())
          .applyMatrix4(v.mesh.matrixWorld),
      );
    };
  }
  return v;
}
export async function measureShared(id, v, { rootY = 0 } = {}) {
  const context = sharedDomains(v.mesh, id),
    p = context.profile,
    edges = meshEdges(v.mesh),
    sourceLoad = v.source.scene.getObjectByName(
      p.landminePivot ? 'landmine' : 'barbell',
    ),
    goals = sharedGoals(v.actualExport ? v.actual.scene : v.source.scene, p);
  if (p.landminePivot) validateLandmineGeometry(sourceLoad);
  else validateBarGeometry(sourceLoad);
  let minimumSkinY = Infinity,
    edgeRatio = 0,
    worstEdge = null,
    maximumGripDrift = 0,
    maximumHandGap = 0,
    minimumShaftClearance = Infinity,
    minimumPlateClearance = Infinity,
    minimumPadClearance = Infinity,
    maximumContactGap = 0,
    maximumSupportGap = 0,
    maximumPropPenetration = 0,
    minimumLoadGround = Infinity,
    maximumFloorPhaseError = 0,
    maximumSolePlanarDrift = 0;
  let lower = -0.08,
    upper = 0.08;
  const supports = Object.fromEntries(
    ['left', 'right'].map((s) => [
      s,
      { minimumY: Infinity, maximumY: -Infinity, first: null },
    ]),
  );
  try {
    for (let f = 0; f <= 120; f++) {
      const phase = f / 120,
        points = v
          .sample(f / 30)
          .map((point) =>
            point.clone().add(new Vector3(0, v.actualExport ? 0 : rootY, 0)),
          );
      goals.sample(f);
      minimumSkinY = Math.min(minimumSkinY, ...points.map((p) => p.y));
      lower = Math.max(
        lower,
        -0.008 - Math.min(...points.map((p) => p.y)) + rootY,
      );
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
      for (const side of ['left', 'right']) {
        const ids = context.patches['sole:' + side + '_foot'],
          gap = Math.min(...ids.map((i) => points[i].y)),
          s = supports[side];
        s.minimumY = Math.min(s.minimumY, gap);
        s.maximumY = Math.max(s.maximumY, gap);
        lower = Math.max(lower, -0.008 - gap + rootY);
        upper = Math.min(upper, 0.008 - gap + rootY);
        const center = ids
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ids.length);
        if (!s.first) s.first = center.clone();
        maximumSolePlanarDrift = Math.max(
          maximumSolePlanarDrift,
          Math.hypot(center.x - s.first.x, center.z - s.first.z),
        );
      }
      const physicalLoad = v.actualExport
        ? v.actual.scene.getObjectByName(
            p.landminePivot ? 'landmine' : 'barbell',
          )
        : sourceLoad;
      const matrix = physicalLoad.matrixWorld.clone();
      if (!v.actualExport && !p.landminePivot)
        matrix.elements[13] += bodyDatum + rootY;
      v.updateContext?.(context);
      for (const side of p.landminePivot ? ['right'] : ['left', 'right']) {
        const markerScene = v.actualExport ? v.actual.scene : v.source.scene;
        const hand = markerScene.getObjectByName(
            side + '_hand_' + (p.landminePivot ? 'landmine_grip' : 'bar_grip'),
          ),
          grip = markerScene.getObjectByName(
            p.landminePivot ? 'landmine_distal_grip' : side + '_bar_grip',
          );
        const palm = hand
            .getWorldPosition(new Vector3())
            .add(new Vector3(0, v.actualExport ? 0 : bodyDatum + rootY, 0)),
          target = grip.getWorldPosition(new Vector3());
        if (!v.actualExport && !p.landminePivot) target.y += bodyDatum + rootY;
        maximumGripDrift = Math.max(maximumGripDrift, palm.distanceTo(target));
        if (p.landminePivot) {
          const error = palm.clone().sub(target);
          error.y -= rootY;
          const square = 0.005 * 0.005 - error.x * error.x - error.z * error.z;
          if (square < 0) {
            lower = Infinity;
            upper = -Infinity;
          } else {
            const reach = Math.sqrt(square);
            lower = Math.max(lower, -error.y - reach);
            upper = Math.min(upper, -error.y + reach);
          }
        }
      }
      const physical = sharedFrame(points, matrix, context, phase);
      maximumHandGap = Math.max(maximumHandGap, physical.maximumHandGap);
      minimumShaftClearance = Math.min(
        minimumShaftClearance,
        physical.minimumShaftClearance,
      );
      minimumPlateClearance = Math.min(
        minimumPlateClearance,
        physical.minimumPlateClearance,
      );
      if (p.barPad)
        minimumPadClearance = Math.min(
          minimumPadClearance,
          physical.minimumPadClearance,
        );
      maximumSupportGap = Math.max(
        maximumSupportGap,
        physical.maximumSupportGap,
      );
      maximumPropPenetration = Math.max(
        maximumPropPenetration,
        physical.maximumPropPenetration,
      );
      if (
        (p.barSurfaceContacts ?? []).some(
          (c) => phase >= c.from && phase <= c.to,
        )
      )
        maximumContactGap = Math.max(
          maximumContactGap,
          ...Object.values(physical.contacts),
        );
      if (p.landminePivot) {
        const position = physicalLoad.geometry.attributes.position;
        for (let i = 0; i < position.count; i++)
          minimumLoadGround = Math.min(
            minimumLoadGround,
            new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix)
              .y,
          );
      } else {
        const bottom = matrix.elements[13] - 0.16;
        minimumLoadGround = Math.min(minimumLoadGround, bottom);
        lower = Math.max(lower, -0.005 - bottom + rootY);
        for (const rule of p.barFloorPhases ?? [])
          if (phase >= rule.from && phase <= rule.to) {
            maximumFloorPhaseError = Math.max(
              maximumFloorPhaseError,
              Math.abs(bottom - rule.height),
            );
            lower = Math.max(lower, rule.height - 0.005 - bottom + rootY);
            upper = Math.min(upper, rule.height + 0.005 - bottom + rootY);
          }
      }
    }
  } finally {
    v.close();
  }
  const authored = goals.finish(),
    failures = [...authored.failures];
  if (minimumSkinY < -0.008) failures.push('Whole-skin floor penetration');
  if (edgeRatio > 6) failures.push('Whole-mesh6x deformation');
  if (maximumGripDrift > 0.005) failures.push('Physical grip marker5mm drift');
  if (maximumHandGap >= 0.008) failures.push('Actual hand/shaft8mm gap');
  if (minimumShaftClearance < -0.003)
    failures.push('Non-grip shaft/head3mm clearance');
  if (minimumPlateClearance < (p.landminePivot ? -0.003 : 0.015))
    failures.push(
      p.landminePivot
        ? 'Landmine plate3mm clearance'
        : 'Bar plate horizontal15mm clearance',
    );
  if (p.barPad && minimumPadClearance < -0.003)
    failures.push('Pad/body3mm clearance');
  if (maximumContactGap > 0.035) failures.push('Bar/pad35mm contact');
  if (maximumSupportGap > 0.035)
    failures.push('Raised anatomical support35mm gap');
  if (maximumPropPenetration > 0.015)
    failures.push('Rigid support15mm penetration');
  if (minimumLoadGround < -0.005)
    failures.push('Physical load5mm ground penetration');
  if (maximumFloorPhaseError > 0.005)
    failures.push('Declared plate floor phase5mm error');
  if (maximumSolePlanarDrift > 0.008)
    failures.push('Fixed sole8mm planar drift');
  for (const [side, s] of Object.entries(supports))
    if (
      s.minimumY < -0.008 ||
      s.maximumY > 0.008 ||
      s.maximumY - s.minimumY >= 0.008
    )
      failures.push(side + ' fixed sole8mm support');
  for (const s of Object.values(supports)) delete s.first;
  return {
    id,
    status: failures.length
      ? 'pending-not-exportable'
      : 'virtual-preflight-pass-not-exported',
    rootY,
    rootInterval: { lower, upper, feasible: lower <= upper },
    minimumSkinY,
    edgeRatio,
    worstEdge,
    maximumGripDrift,
    maximumHandGap,
    minimumShaftClearance,
    minimumPlateClearance,
    minimumPadClearance: p.barPad ? minimumPadClearance : null,
    maximumContactGap,
    maximumSupportGap,
    maximumPropPenetration,
    minimumLoadGround,
    maximumFloorPhaseError,
    maximumSolePlanarDrift,
    supports,
    authoredGoals: authored.goals,
    failures,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const id of sharedIds) {
    try {
      console.log(JSON.stringify(await preflightShared(id)));
    } catch (e) {
      console.log(
        JSON.stringify({ id, status: 'preflight-error', error: e.message }),
      );
    }
  }

export async function preflightShared(id, options = {}) {
  return measureShared(id, await sharedVirtual(id), options);
}
