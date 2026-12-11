/** Declared spine placement: preserve all limb segments and original morph envelopes. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
export const id = 'superman';
export const datum = new Vector3(0, -0.008360867388546467, 0);
export function placement(rootY, pitch) {
  assert(Number.isFinite(rootY) && Math.abs(rootY) < 0.08);
  assert(Number.isFinite(pitch) && Math.abs(pitch) < 0.01);
  return new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch);
}
export function adjustSource(g, { rootY, pitch }) {
  const spine = g.scene.getObjectByName('spine'),
    pelvis = g.scene.getObjectByName('pelvis');
  assert(spine && pelvis, 'Missing semantic spine/pelvis');
  const p = pelvis.position.clone(),
    q = spine.quaternion.clone();
  pelvis.position.y += rootY;
  spine.quaternion.multiply(placement(rootY, pitch));
  g.scene.updateMatrixWorld(true);
  return () => {
    pelvis.position.copy(p);
    spine.quaternion.copy(q);
    g.scene.updateMatrixWorld(true);
  };
}
export async function supermanVirtual(rootY = 0, pitch = 0) {
  const v = await virtualRetarget(id),
    base = v.sample;
  placement(rootY, pitch);
  const bones = [...v.mesh.skeleton.bones].sort((a, b) => {
    const depth = (x) => (x.parent?.isBone ? 1 + depth(x.parent) : 0);
    return depth(a) - depth(b);
  });
  const rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.sample = (time) => {
    base(time); // Compute original morph envelopes BEFORE the declared spine correction.
    const restore = adjustSource(v.source, { rootY, pitch });
    const desired = new Map();
    try {
      for (const b of bones) {
        const src = v.source.scene.getObjectByName(b.name);
        let world;
        if (src)
          world = new Matrix4().compose(
            src.getWorldPosition(new Vector3()).add(datum),
            src
              .getWorldQuaternion(new Quaternion())
              .multiply(
                new Quaternion().setFromRotationMatrix(rest.get(b.name)),
              ),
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
    } finally {
      restore();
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
  const profiles = JSON.parse(
    await readFile('pipeline/character/motion-profiles.json'),
  );
  const contract = contractFor(id, profiles[id]);
  assert.deepEqual(
    contract.rules.map((r) => r.patch),
    ['pelvisFront'],
  );
  assert.equal(contract.paired.length, 0);
  assert.equal(contract.sliding.length, 0);
  assert.deepEqual(
    contract.rules.map(({ from, to }) => [from, to]),
    [[0, 1]],
  );
  assert.deepEqual(contract.articulations, [
    { bone: 'chest', minRadians: 0.1 },
  ]);
  const patch = anatomicalPatches(v.mesh, contract).pelvisFront,
    edges = meshEdges(v.mesh);
  let minimumSkinY = Infinity,
    minimumSupport = Infinity,
    maximumSupport = -Infinity,
    edgeRatio = 0;
  let low = null,
    high = null,
    chestBase = null,
    chestTravel = 0;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      assert.equal(points.length, 26939);
      assert(
        points.every((p) => p.toArray().every(Number.isFinite)),
        'Non-finite skin',
      );
      const chest = v.actual.scene.getObjectByName('chest').quaternion;
      if (!f) chestBase = chest.clone();
      chestTravel = Math.max(
        chestTravel,
        2 * Math.acos(Math.min(1, Math.abs(chest.dot(chestBase)))),
      );
      for (let i = 0; i < points.length; i++)
        if (points[i].y < minimumSkinY) {
          minimumSkinY = points[i].y;
          low = { frame: f, vertex: i, point: points[i].toArray() };
        }
      const witness = patch.reduce((a, b) =>
          points[a].y < points[b].y ? a : b,
        ),
        y = points[witness].y;
      minimumSupport = Math.min(minimumSupport, y);
      if (y > maximumSupport) {
        maximumSupport = y;
        high = { frame: f, vertex: witness, point: points[witness].toArray() };
      }
      for (const { pair, rest } of edges)
        edgeRatio = Math.max(
          edgeRatio,
          points[pair[0]].distanceTo(points[pair[1]]) / rest,
        );
    }
  } finally {
    v.close();
  }
  const lower = -0.008 - minimumSkinY,
    upper = 0.008 - maximumSupport;
  const failures = [];
  if (minimumSkinY < -0.008) failures.push('Whole-skin floor penetration');
  if (minimumSupport < -0.008 || maximumSupport > 0.008)
    failures.push('Original pelvisFront support');
  if (maximumSupport - minimumSupport >= 0.008)
    failures.push('Original support vertical drift');
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  if (chestTravel < 0.1) failures.push('Original chest articulation');
  return {
    id,
    samples: 121,
    edges: edges.length,
    patchVertices: patch.length,
    chestTravel,
    minimumSkinY,
    minimumSupport,
    maximumSupport,
    edgeRatio,
    rootInterval: { lower, upper },
    low,
    high,
    failures,
  };
}
export async function derive() {
  const original = await measure(await supermanVirtual());
  assert(
    original.rootInterval.lower > original.rootInterval.upper,
    'Original conflict absent',
  );
  const epsilon = 0.0001,
    differential = await measure(await supermanVirtual(0, epsilon));
  const gap = original.maximumSupport - original.minimumSkinY;
  const derivative =
    (differential.maximumSupport - differential.minimumSkinY - gap) / epsilon;
  assert(Math.abs(derivative) > 0.01, 'Degenerate spine differential');
  // One bounded linear witness-separation solve targeting15mm, followed by full-domain validation.
  const pitch = (0.015 - gap) / derivative;
  placement(0, pitch);
  const rotated = await measure(await supermanVirtual(0, pitch));
  const reserve = 0.00002,
    lower = rotated.rootInterval.lower + reserve,
    upper = rotated.rootInterval.upper - reserve;
  assert(lower < upper, 'Spine witness solve does not satisfy complete domain');
  const rootY = (lower + upper) / 2;
  const actual = await measure(await supermanVirtual(rootY, pitch));
  assert.deepEqual(actual.failures, []);
  return {
    schema: 'kimorel.superman-construction/v1',
    id,
    rootY,
    pitch,
    original,
    differential,
    derivative,
    rotated,
    ...actual,
    rootInterval: { lower, upper },
    status: 'virtual-preflight-pass-not-exported',
    morphReference: 'original-canonical-before-placement',
    selection:
      'one spine differential witness-separation solve to15mm, then midpoint complete121-phase whole-skin/pelvisFront root interval with20micrometre reserve; not anatomy/minimality approval',
  };
}
