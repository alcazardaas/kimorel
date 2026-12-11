/** Shared sacrum-supine construction; original morphs precede every declared correction. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
export const ids = ['bicycle-crunch', 'curl-up'];
export const datum = new Vector3(0, -0.008360867388546467, 0);
export const reserve = 0.00002;
export function rootAt(row, frame) {
  assert(
    ids.includes(row.id) &&
      Number.isInteger(frame) &&
      frame >= 0 &&
      frame <= 120,
  );
  assert.equal(row.rootSamples.length, 121);
  const root = row.rootSamples[frame];
  assert(
    Number.isFinite(root) && Math.abs(root) < 0.08,
    'Invalid bounded root sample',
  );
  return root;
}
export function correctedJoints(scene, row, frame) {
  const root = rootAt(row, frame),
    bones = scene.getObjectsByProperty('isBone', true),
    joints = new Map(
      bones.map((b) => [
        b.name,
        {
          position: b.getWorldPosition(new Vector3()),
          rotation: b.getWorldQuaternion(new Quaternion()),
        },
      ]),
    );
  const chains = [];
  if (row.id === 'curl-up')
    for (const side of ['left', 'right']) {
      const h = joints.get(side + '_thigh'),
        k = joints.get(side + '_shin'),
        f = joints.get(side + '_foot'),
        ik = pinnedKnee(h.position, k.position, f.position, root);
      h.rotation.premultiply(
        new Quaternion().setFromUnitVectors(
          k.position.clone().sub(h.position).normalize(),
          ik.knee.clone().sub(ik.hip).normalize(),
        ),
      );
      k.rotation.premultiply(
        new Quaternion().setFromUnitVectors(
          f.position.clone().sub(k.position).normalize(),
          ik.foot.clone().sub(ik.knee).normalize(),
        ),
      );
      chains.push({ side, ...ik });
    }
  for (const [name, j] of joints) if (name !== 'root') j.position.y += root;
  for (const chain of chains) {
    joints.get(chain.side + '_shin').position.copy(chain.knee);
    joints.get(chain.side + '_foot').position.copy(chain.foot);
  }
  return { joints, chains };
}
export function adjustSource(g, row, frame) {
  const { joints } = correctedJoints(g.scene, row, frame),
    bones = g.scene.getObjectsByProperty('isBone', true),
    old = bones.map((b) => [
      b,
      b.position.clone(),
      b.quaternion.clone(),
      b.scale.clone(),
    ]);
  for (const b of bones) {
    const j = joints.get(b.name),
      world = new Matrix4().compose(j.position, j.rotation, b.scale.clone());
    b.parent.matrixWorld
      .clone()
      .invert()
      .multiply(world)
      .decompose(b.position, b.quaternion, b.scale);
    b.updateMatrix();
    b.updateMatrixWorld(true);
  }
  g.scene.updateMatrixWorld(true);
  return () => {
    for (const [b, p, q, s] of old) {
      b.position.copy(p);
      b.quaternion.copy(q);
      b.scale.copy(s);
    }
    g.scene.updateMatrixWorld(true);
  };
}
export async function supineVirtual(id, row = null) {
  assert(ids.includes(id));
  const v = await virtualRetarget(id),
    base = v.sample;
  const bones = [...v.mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    const original = base(time); // Original canonical envelopes are already evaluated.
    if (!row) return original;
    const frame = Math.round(time * 30);
    assert(Math.abs(frame / 30 - time) < 1e-10);
    const { joints, chains } = correctedJoints(v.source.scene, row, frame),
      desired = new Map();
    for (const chain of chains)
      v.minimumReachMargin = Math.min(v.minimumReachMargin, chain.reachMargin);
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
function depth(b) {
  return b.parent?.isBone ? 1 + depth(b.parent) : 0;
}
export async function measure(id, v) {
  const profiles = JSON.parse(
      await readFile('pipeline/character/motion-profiles.json'),
    ),
    contract = contractFor(id, profiles[id]),
    patches = anatomicalPatches(v.mesh, contract),
    edges = meshEdges(v.mesh);
  assert(ids.includes(id));
  assert.equal(contract.paired.length, 0);
  assert.equal(contract.sliding.length, 0);
  assert.deepEqual(
    contract.rules.map((r) => [r.patch, r.from, r.to]),
    id === 'bicycle-crunch'
      ? [['sacrum', 0, 1]]
      : [
          ['sacrum', 0, 1],
          ['sole:left_foot', 0, 1],
          ['sole:right_foot', 0, 1],
        ],
  );
  const fixed = new Set();
  for (let i = 0; i < 26939; i++) {
    let influence = 0;
    for (let k = 0; k < 4; k++)
      if (
        /^(left|right)_(thigh|shin|foot)$/.test(
          v.mesh.skeleton.bones[
            v.mesh.geometry.attributes.skinIndex.getComponent(i, k)
          ].name,
        )
      )
        influence += v.mesh.geometry.attributes.skinWeight.getComponent(i, k);
    if (influence === 0) fixed.add(i);
  }
  const phases = [],
    anchors = new Map(),
    firstRotation = new Map(),
    articulations = {},
    supports = contract.rules.map((r) => ({
      ...r,
      vertices: patches[r.patch].length,
      minimum: Infinity,
      maximum: -Infinity,
    }));
  let minimumSkinY = Infinity,
    minimumFixedY = Infinity,
    edgeRatio = 0,
    maximumPlanarDrift = 0,
    low = null;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      assert.equal(points.length, 26939);
      assert(points.every((p) => p.toArray().every(Number.isFinite)));
      let witness = 0;
      for (let i = 1; i < points.length; i++)
        if (points[i].y < points[witness].y) witness = i;
      if (points[witness].y < minimumSkinY) {
        minimumSkinY = points[witness].y;
        low = { frame: f, vertex: witness, point: points[witness].toArray() };
      }
      for (const i of fixed)
        minimumFixedY = Math.min(minimumFixedY, points[i].y);
      const current = supports.map((r, index) => {
        const ii = patches[r.patch],
          vertex = ii.reduce((a, b) => (points[a].y < points[b].y ? a : b)),
          y = points[vertex].y;
        r.minimum = Math.min(r.minimum, y);
        r.maximum = Math.max(r.maximum, y);
        if (r.patch.startsWith('sole:')) {
          const center = ii
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / ii.length);
          if (!anchors.has(index)) anchors.set(index, center.clone());
          maximumPlanarDrift = Math.max(
            maximumPlanarDrift,
            Math.hypot(
              center.x - anchors.get(index).x,
              center.z - anchors.get(index).z,
            ),
          );
        }
        return { patch: r.patch, vertex, y };
      });
      phases.push({
        frame: f,
        minimumSkinY: points[witness].y,
        lowVertex: witness,
        supports: current,
        lower: -0.008 - points[witness].y,
        upper: Math.min(...current.map((r) => 0.008 - r.y)),
      });
      for (const { pair, rest } of edges)
        edgeRatio = Math.max(
          edgeRatio,
          points[pair[0]].distanceTo(points[pair[1]]) / rest,
        );
      for (const a of contract.articulations) {
        const q = v.actual.scene.getObjectByName(a.bone).quaternion.clone();
        if (!firstRotation.has(a.bone)) firstRotation.set(a.bone, q);
        articulations[a.bone] = Math.max(
          articulations[a.bone] ?? 0,
          2 *
            Math.acos(Math.min(1, Math.abs(q.dot(firstRotation.get(a.bone))))),
        );
      }
    }
  } finally {
    v.close();
  }
  const failures = [];
  if (minimumSkinY < -0.008) failures.push('Whole-skin floor penetration');
  for (const r of supports) {
    if (r.minimum < -0.008 || r.maximum > 0.008)
      failures.push('Physical support ' + r.patch);
    if (r.maximum - r.minimum >= 0.008)
      failures.push('Vertical support drift ' + r.patch);
  }
  if (maximumPlanarDrift >= 0.008) failures.push('Pinned sole planar drift');
  if (edgeRatio > 6) failures.push('Whole-mesh 6x deformation');
  for (const a of contract.articulations)
    if (
      articulations[a.bone] < a.minRadians ||
      articulations[a.bone] > (a.maxRadians ?? Infinity)
    )
      failures.push('Source articulation ' + a.bone);
  return {
    id,
    samples: 121,
    edges: edges.length,
    fixedVertices: fixed.size,
    minimumFixedY,
    minimumSkinY,
    low,
    supports,
    maximumPlanarDrift,
    edgeRatio,
    articulations,
    minimumReachMargin: Number.isFinite(v.minimumReachMargin)
      ? v.minimumReachMargin
      : null,
    phases,
    failures,
  };
}
export async function derive(id) {
  assert(ids.includes(id));
  const original = await measure(id, await supineVirtual(id)),
    originalInterval = {
      lower: Math.max(...original.phases.map((p) => p.lower)),
      upper: Math.min(...original.phases.map((p) => p.upper)),
    };
  assert(
    originalInterval.lower > originalInterval.upper,
    'Original constant-root conflict absent',
  );
  let rootSamples,
    construction,
    interval,
    rejectedFixedTorsoRoot = null;
  if (id === 'bicycle-crunch') {
    assert(
      original.phases.every((p) => p.lower < p.upper),
      'No phase-wise uniform-root solution',
    );
    const lower = Math.max(
        ...original.phases.map(
          (p) => p.supports[0].y - p.minimumSkinY - 0.008 + reserve,
        ),
      ),
      upper = 0.008 - reserve;
    assert(lower < upper, 'No constant sacrum-clearance interval');
    const target = (lower + upper) / 2;
    rootSamples = original.phases.map((p) => target - p.supports[0].y);
    interval = { lower, upper, target };
    construction = 'constant-sacrum-clearance-root-trajectory';
  } else {
    const upper = 0.008 - reserve - original.supports[0].maximum,
      torsoLower = -0.008 + reserve - original.minimumFixedY,
      rejected = (torsoLower + upper) / 2;
    const rejectedPhysical = await measure(
      id,
      await supineVirtual(id, { id, rootSamples: Array(121).fill(rejected) }),
    );
    assert(
      rejectedPhysical.failures.includes('Whole-skin floor penetration'),
      'Historical fixed-torso prediction failure absent',
    );
    rejectedFixedTorsoRoot = {
      rootY: rejected,
      lower: torsoLower,
      upper,
      minimumSkinY: rejectedPhysical.minimumSkinY,
      low: rejectedPhysical.low,
      failures: rejectedPhysical.failures,
    };
    // Leg-influenced groin skin is not covered by the fixed-torso lower bound.
    // Use the ORIGINAL complete whole-skin floor lower bound, not a fitted witness.
    const lower = originalInterval.lower + reserve;
    assert(lower < upper, 'No original-whole-skin/sacrum root interval');
    rootSamples = Array(121).fill((lower + upper) / 2);
    interval = { lower, upper };
    construction = 'constant-root-original-ankle-plane-IK';
  }
  const row = {
    id,
    construction,
    rootSamples,
    morphReference: 'original-canonical-before-IK',
  };
  rootSamples.forEach((_, f) => rootAt(row, f));
  assert(
    Math.abs(rootSamples[0] - rootSamples[120]) < 2e-5,
    'Root trajectory does not loop',
  );
  const physical = await measure(id, await supineVirtual(id, row));
  assert.deepEqual(
    physical.failures,
    [],
    'Complete corrected physical domain failed ' +
      JSON.stringify({
        id,
        roots: [Math.min(...rootSamples), Math.max(...rootSamples)],
        low: physical.low,
        supports: physical.supports,
        edgeRatio: physical.edgeRatio,
      }),
  );
  return {
    ...row,
    originalInterval,
    phaseWiseRootFeasible: original.phases.every((p) => p.lower < p.upper),
    constructionInterval: interval,
    rejectedFixedTorsoRoot,
    original,
    physical,
    status: 'virtual-preflight-pass-not-exported',
  };
}
