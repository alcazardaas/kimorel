/** Native-body band feasibility. Source bands are references, never v2 acceptance. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3, Quaternion, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  semanticDomains,
  profiles,
  loadedSoles,
} from './character-v2-loaded-contracts.mjs';
import { sharedGoals, bodyDatum } from './character-v2-shared-preflight.mjs';
import { triangleDistance } from './barbell-qa.mjs';
import { validateBandGeometry } from './band-qa.mjs';

export const bandIds = Object.keys(profiles)
  .filter((id) => profiles[id].elasticBand)
  .sort();
assert.equal(bandIds.length, 13);
export const palmFamily = [
  'band-row',
  'band-chest-press',
  'band-pull-apart',
  'band-face-pull',
  'band-external-rotation',
  'band-internal-rotation',
];
export function bandHands(id) {
  const b = profiles[id].elasticBand;
  return b.attachments
    ? b.attachments
        .filter((a) => a.bone.endsWith('_hand'))
        .map((a) => a.bone.split('_')[0])
    : b.anchor
      ? ['right']
      : ['left', 'right'];
}
const raw = await readFile(
  'pipeline/character-v2/exercise-pilot/dumbbell-shoulder-press.glb',
);
const pilot = await new GLTFLoader().parseAsync(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  '',
);
const mixer = new AnimationMixer(pilot.scene),
  action = mixer.clipAction(pilot.animations[0]).setLoop(LoopOnce, 1);
action.clampWhenFinished = true;
action.play();
mixer.setTime(0);
pilot.scene.updateMatrixWorld(true);
const digits = pilot.scene
  .getObjectsByProperty('isBone', true)
  .filter((b) => /_(?:1|2|3)$/.test(b.name))
  .map((b) => ({
    name: b.name,
    position: b.position.clone(),
    quaternion: b.quaternion.clone(),
    scale: b.scale.clone(),
  }));
assert.equal(digits.length, 30);
mixer.stopAllAction();
mixer.uncacheRoot(pilot.scene);
export async function bandVirtual(id) {
  const v = await virtualRetarget(id),
    base = v.sample,
    hands = bandHands(id);
  v.sample = (time) => {
    base(time);
    for (const pose of digits)
      if (hands.includes(pose.name.split('_')[0])) {
        const bone = v.actual.scene.getObjectByName(pose.name);
        bone.position.copy(pose.position);
        bone.quaternion.copy(pose.quaternion);
        bone.scale.copy(pose.scale);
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
export function bandEndpoints(scene) {
  return [0, 1].map((i) =>
    scene.getObjectByName('band_endpoint_' + i).getWorldPosition(new Vector3()),
  );
}
export function intervalForGrip(delta, rootY = 0) {
  const square = 0.002 ** 2 - delta.x ** 2 - delta.z ** 2;
  if (square < 0) return { lower: Infinity, upper: -Infinity };
  const half = Math.sqrt(square);
  return { lower: -half - delta.y + rootY, upper: half - delta.y + rootY };
}
function triangleBound(ids, points, a, b) {
  let square = 0;
  for (let k = 0; k < 3; k++) {
    const x = ids.map((i) => points[i].getComponent(k));
    const d = Math.max(
      0,
      Math.min(a.getComponent(k), b.getComponent(k)) - Math.max(...x),
      Math.min(...x) - Math.max(a.getComponent(k), b.getComponent(k)),
    );
    square += d * d;
  }
  return Math.sqrt(square);
}
function pointSegment(p, a, b) {
  const d = b.clone().sub(a),
    t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq()));
  return p.distanceTo(a.clone().addScaledVector(d, t));
}
export async function measureBand(id, v, { rootY = 0, physical = true } = {}) {
  const profile = profiles[id],
    band = profile.elasticBand,
    semantic = semanticDomains(v.mesh),
    edges = meshEdges(v.mesh);
  const allSoles = loadedSoles(v.mesh),
    soles = Object.fromEntries(
      Object.entries(allSoles).filter(([name]) =>
        profile.contacts?.includes(name.split(':')[1]),
      ),
    ),
    index = v.mesh.geometry.index,
    handSets = Object.fromEntries(
      Object.entries(semantic.hand).map(([s, ids]) => [s, new Set(ids)]),
    );
  const triangles = [];
  for (let k = 0; k < index.count; k += 3) {
    const ids = [0, 1, 2].map((j) => index.getX(k + j));
    triangles.push({
      ids,
      hand: ['left', 'right'].find((s) => ids.every((i) => handSets[s].has(i))),
    });
  }
  const sourceBand = v.source.scene.getObjectByName('elastic_band');
  validateBandGeometry(sourceBand);
  const goals = sharedGoals(v.source.scene, profile);
  let lower = -0.08,
    upper = 0.08,
    minSkin = Infinity,
    maxEdge = 0,
    worstEdge = null,
    maxGrip = 0,
    minClearance = Infinity,
    worstClearance = null,
    maxPalmGap = 0,
    minimumAnchorSeparation = Infinity,
    minimumBandY = Infinity,
    minLength = Infinity,
    maxLength = 0;
  const contacts = Object.fromEntries(
    Object.keys(soles).map((n) => [
      n,
      { min: Infinity, max: -Infinity, drift: 0, first: null },
    ]),
  );
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = v
          .sample(frame / 30)
          .map((p) =>
            p.clone().add(new Vector3(0, v.actualExport ? 0 : rootY, 0)),
          ),
        ends = bandEndpoints(v.source.scene);
      goals.sample(frame);
      const minimum = Math.min(...points.map((p) => p.y));
      minSkin = Math.min(minSkin, minimum);
      lower = Math.max(lower, -0.008 - minimum + rootY);
      for (const { pair, rest } of edges) {
        const ratio = points[pair[0]].distanceTo(points[pair[1]]) / rest;
        if (ratio > maxEdge) {
          maxEdge = ratio;
          worstEdge = {
            vertices: pair,
            time: frame / 30,
            restMeters: rest,
            posedMeters: ratio * rest,
          };
        }
      }
      for (const [name, ids] of Object.entries(soles)) {
        const gap = Math.min(...ids.map((i) => points[i].y)),
          c = contacts[name];
        c.min = Math.min(c.min, gap);
        c.max = Math.max(c.max, gap);
        lower = Math.max(lower, -0.008 - gap + rootY);
        upper = Math.min(upper, 0.008 - gap + rootY);
        const center = ids
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ids.length);
        c.first ??= center.clone();
        c.drift = Math.max(
          c.drift,
          Math.hypot(center.x - c.first.x, center.z - c.first.z),
        );
      }
      const markers = bandHands(id).map((side) => {
        const hand = v.source.scene.getObjectByName(side + '_hand');
        return new Vector3(side === 'left' ? 0.02 : -0.02, -0.055, 0.005)
          .applyQuaternion(hand.getWorldQuaternion(new Quaternion()))
          .add(hand.getWorldPosition(new Vector3()))
          .add(new Vector3(0, bodyDatum + rootY, 0));
      });
      const targets = band.anchor ? [ends[1]] : ends;
      if (markers.length === targets.length)
        for (let j = 0; j < markers.length; j++) {
          const delta = markers[j].clone().sub(targets[j]),
            bound = intervalForGrip(delta, rootY);
          lower = Math.max(lower, bound.lower);
          upper = Math.min(upper, bound.upper);
          maxGrip = Math.max(maxGrip, delta.length());
        }
      const length = ends[0].distanceTo(ends[1]);
      minLength = Math.min(minLength, length);
      maxLength = Math.max(maxLength, length);
      if (!physical || !palmFamily.includes(id)) continue;
      sourceBand.skeleton.update();
      for (let i = 0; i < sourceBand.geometry.attributes.position.count; i++)
        minimumBandY = Math.min(
          minimumBandY,
          sourceBand
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(sourceBand.matrixWorld).y,
        );
      if (band.anchor) {
        const anchor = v.source.scene.getObjectByName('equipment_band-anchor');
        assert(anchor?.isMesh, 'Missing physical original anchor post');
        const post = new Box3().setFromObject(anchor),
          skin = new Box3().setFromPoints(points);
        const gap = Math.hypot(
          ...['x', 'y', 'z'].map((k) =>
            Math.max(0, post.min[k] - skin.max[k], skin.min[k] - post.max[k]),
          ),
        );
        minimumAnchorSeparation = Math.min(minimumAnchorSeparation, gap);
      }
      const direction = ends[1].clone().sub(ends[0]).normalize();
      for (const side of bandHands(id)) {
        const target = side === 'left' && !band.anchor ? ends[0] : ends[1];
        maxPalmGap = Math.max(
          maxPalmGap,
          Math.min(
            ...semantic.hand[side].map((i) =>
              Math.abs(
                pointSegment(
                  points[i],
                  target.clone().addScaledVector(direction, -0.01),
                  target.clone().addScaledVector(direction, 0.01),
                ) - 0.009,
              ),
            ),
          ),
        );
      }
      for (const { ids, hand } of triangles) {
        const a = ends[0].clone(),
          b = ends[1].clone();
        if (hand === 'right') b.addScaledVector(direction, -0.1);
        if (hand === 'left' && !band.anchor) a.addScaledVector(direction, 0.1);
        const bound = triangleBound(ids, points, a, b);
        if (bound > 0.059) continue;
        const gap =
          triangleDistance(...ids.map((i) => points[i]), a, b) - 0.009;
        if (gap < minClearance) {
          minClearance = gap;
          worstClearance = {
            vertices: ids,
            time: frame / 30,
            hand: hand ?? null,
          };
        }
      }
    }
  } finally {
    v.close();
  }
  const result = goals.finish(),
    failures = [...result.failures];
  if (maxEdge > 6) failures.push('whole-mesh 6x deformation');
  if (minSkin < -0.008) failures.push('whole-skin floor penetration');
  if (maxGrip > 0.002) failures.push('fixed source band endpoint 2mm');
  if (physical && palmFamily.includes(id)) {
    if (maxPalmGap > 0.002)
      failures.push('new-body physical palm/tube contact 2mm');
    if (minimumBandY < -0.001) failures.push('original band floor 1mm');
    if (band.anchor && minimumAnchorSeparation < 0.002)
      failures.push('anchor whole-skin separation certificate unavailable');
  }
  if (palmFamily.includes(id) && physical && minClearance < -0.003)
    failures.push('physical band/body triangle clearance');
  for (const [name, c] of Object.entries(contacts)) {
    delete c.first;
    if (c.min < -0.008 || c.max > 0.008 || c.drift > 0.008)
      failures.push('fixed sole 8mm ' + name);
  }
  if (
    minLength / band.restLength < band.minStretch ||
    maxLength / band.restLength > band.maxStretch ||
    maxLength - minLength < band.minExcursion
  )
    failures.push('original stretch/excursion');
  if (!palmFamily.includes(id))
    failures.push('pending independent cuff/handle/support contract');
  return {
    id,
    status: failures.length
      ? 'preflight-rejected'
      : 'virtual-preflight-pass-not-exported',
    rootY,
    physicalContractComplete: physical && palmFamily.includes(id),
    rootConstraintScope: palmFamily.includes(id)
      ? 'whole-skin+declared-soles+fixed-source-endpoint-spheres'
      : 'partial body-floor/declared-soles only; cuff/handle/support feasibility pending',
    rootInterval: { lower, upper, feasible: lower <= upper },
    minimumSkinY: minSkin,
    edgeRatio: maxEdge,
    worstEdge,
    maximumGripDrift: maxGrip,
    minimumBandClearance: Number.isFinite(minClearance) ? minClearance : null,
    worstClearance,
    maximumPalmGap: maxPalmGap,
    minimumBandY: Number.isFinite(minimumBandY) ? minimumBandY : null,
    minimumAnchorSeparation: Number.isFinite(minimumAnchorSeparation)
      ? minimumAnchorSeparation
      : null,
    bandLengthRange: [minLength, maxLength],
    contacts,
    authoredGoals: result.goals,
    failures,
  };
}
export async function preflightBand(id, options) {
  return measureBand(id, await bandVirtual(id), options);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  for (const id of bandIds) {
    const initial = await preflightBand(id, { physical: false });
    console.log(JSON.stringify({ stage: 'root-feasibility', ...initial }));
    if (palmFamily.includes(id) && initial.rootInterval.feasible) {
      const rootY =
        (initial.rootInterval.lower + initial.rootInterval.upper) / 2;
      console.log(
        JSON.stringify({
          stage: 'complete-palm-preflight',
          ...(await preflightBand(id, { rootY })),
        }),
      );
    }
  }
}
