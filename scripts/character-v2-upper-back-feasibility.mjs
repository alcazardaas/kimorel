/** Shared upper-back construction; original envelopes precede torso/root/IK. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
import { measureCandidateFloor } from './character-v2-shoulder-candidate-floor.mjs';
import { coefficients } from './character-v2-stationary-back.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json'),
);
export const pinnedFeet = (id) =>
  (profiles[id].contacts ?? []).filter((name) => name.endsWith('_foot'));
export const ids = [
  'glute-bridge',
  'reverse-crunch',
  'single-leg-glute-bridge',
  'supine-pelvic-tilt',
  'supine-trunk-rotation',
];
export const datum = new Vector3(0, -0.008360867388546467, 0);
export const reserve = 0.00002;
export function placement(row) {
  assert(ids.includes(row.id), 'Unsupported upper-back ID');
  assert(
    Number.isFinite(row.rootY) && Math.abs(row.rootY) < 0.08,
    'Invalid bounded root',
  );
  assert(
    Number.isFinite(row.spineX) && Math.abs(row.spineX) < Math.PI / 2,
    'Invalid bounded spine pitch',
  );
  return new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), row.spineX);
}
export function correctedJoints(scene, row) {
  const pitch = placement(row),
    spine = scene.getObjectByName('spine'),
    chest = scene.getObjectByName('chest'),
    chestWorld = chest.getWorldQuaternion(new Quaternion()),
    chestLocal = chest.quaternion.clone(),
    bones = scene.getObjectsByProperty('isBone', true),
    original = new Map(
      bones.map((b) => [
        b.name,
        {
          position: b.getWorldPosition(new Vector3()),
          rotation: b.getWorldQuaternion(new Quaternion()),
        },
      ]),
    ),
    old = spine.quaternion.clone();
  spine.quaternion.multiply(pitch);
  scene.updateMatrixWorld(true);
  // Preserve ORIGINAL chest WORLD orientation/choreography while the spine
  // moves its origin on the exact constant-length torso arc.
  chest.quaternion.copy(
    spine.getWorldQuaternion(new Quaternion()).invert().multiply(chestWorld),
  );
  scene.updateMatrixWorld(true);
  const joints = new Map(
    bones.map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()),
        rotation: b.getWorldQuaternion(new Quaternion()),
      },
    ]),
  );
  spine.quaternion.copy(old);
  chest.quaternion.copy(chestLocal);
  scene.updateMatrixWorld(true);
  for (const [name, j] of joints)
    if (name !== 'root') j.position.y += row.rootY;
  const chains = [];
  for (const foot of pinnedFeet(row.id)) {
    const side = foot.split('_')[0];
    const h = original.get(side + '_thigh'),
      k = original.get(side + '_shin'),
      f = original.get(side + '_foot'),
      ik = pinnedKnee(h.position, k.position, f.position, row.rootY);
    joints
      .get(side + '_thigh')
      .rotation.premultiply(
        new Quaternion().setFromUnitVectors(
          k.position.clone().sub(h.position).normalize(),
          ik.knee.clone().sub(ik.hip).normalize(),
        ),
      );
    joints
      .get(side + '_shin')
      .rotation.premultiply(
        new Quaternion().setFromUnitVectors(
          f.position.clone().sub(k.position).normalize(),
          ik.foot.clone().sub(ik.knee).normalize(),
        ),
      );
    joints.get(side + '_shin').position.copy(ik.knee);
    joints.get(side + '_foot').position.copy(f.position);
    chains.push({ side, ...ik });
  }
  return { joints, chains };
}
export function adjustSource(g, row) {
  const { joints } = correctedJoints(g.scene, row),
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
export async function upperBackVirtual(id, row = null) {
  assert(ids.includes(id));
  const v = await virtualRetarget(id),
    base = v.sample,
    bones = [...v.mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()]));
  v.minimumReachMargin = Infinity;
  v.sample = (time) => {
    const original = base(time);
    if (!row) return original;
    const { joints, chains } = correctedJoints(v.source.scene, row),
      desired = new Map();
    for (const c of chains)
      v.minimumReachMargin = Math.min(v.minimumReachMargin, c.reachMargin);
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
export function angularIntervals({ a, b, c }, minimum) {
  const lo = -Math.PI / 2,
    hi = Math.PI / 2,
    r = Math.hypot(a, b),
    rhs = minimum - c;
  if (r < 1e-12) return c >= minimum ? [[lo, hi]] : [];
  if (rhs > r) return [];
  if (rhs <= -r) return [[lo, hi]];
  const phase = Math.atan2(b, a),
    angle = Math.acos(Math.max(-1, Math.min(1, rhs / r))),
    cuts = [lo, hi];
  for (const sign of [-1, 1])
    for (let n = -2; n <= 2; n++) {
      const x = phase + sign * angle + n * 2 * Math.PI;
      if (x > lo && x < hi) cuts.push(x);
    }
  cuts.sort((x, y) => x - y);
  const result = [];
  for (let i = 1; i < cuts.length; i++) {
    const m = (cuts[i - 1] + cuts[i]) / 2;
    if (a * Math.cos(m) + b * Math.sin(m) + c >= minimum)
      result.push([cuts[i - 1], cuts[i]]);
  }
  return result;
}
function intersect(left, right) {
  const result = [];
  for (const [a, b] of left)
    for (const [c, d] of right)
      if (Math.max(a, c) < Math.min(b, d))
        result.push([Math.max(a, c), Math.min(b, d)]);
  return result;
}
export async function originalFloor(id) {
  const v = await upperBackVirtual(id),
    base = v.sample,
    edges = meshEdges(v.mesh);
  let edgeRatio = 0;
  v.sample = (time) => {
    const points = base(time);
    for (const { pair, rest } of edges)
      edgeRatio = Math.max(
        edgeRatio,
        points[pair[0]].distanceTo(points[pair[1]]) / rest,
      );
    return points;
  };
  return {
    ...(await measureCandidateFloor(id, v)),
    samples: 121,
    edges: edges.length,
    edgeRatio,
  };
}
export async function counterexample(id, h = 0.02) {
  assert(ids.includes(id));
  const vs = [];
  for (const spineX of [0, h, -h])
    vs.push(await upperBackVirtual(id, { id, rootY: 0, spineX }));
  try {
    const mesh = vs[0].mesh,
      patch = anatomicalPatches(mesh, {
        rules: [{ patch: 'upperBack' }],
      }).upperBack,
      points = vs.map((v) => v.sample(0)),
      fixed = [];
    assert.equal(patch.length, 9);
    for (let i = 0; i < 26939; i++) {
      let leg = 0;
      for (let s = 0; s < 4; s++)
        if (
          /^(left|right)_(thigh|shin|foot)$/.test(
            mesh.skeleton.bones[
              mesh.geometry.attributes.skinIndex.getComponent(i, s)
            ].name,
          )
        )
          leg += mesh.geometry.attributes.skinWeight.getComponent(i, s);
      if (leg === 0) fixed.push(i);
    }
    const rows = [];
    for (const candidate of patch) {
      let intervals = [[-Math.PI / 2, Math.PI / 2]],
        certificate = [];
      for (const vertex of fixed) {
        const c = coefficients(
            ...points.map((ps) => ps[vertex].y - ps[candidate].y),
            h,
          ),
          allowed = angularIntervals(c, -0.016),
          next = intersect(intervals, allowed);
        if (JSON.stringify(next) !== JSON.stringify(intervals))
          certificate.push({
            vertex,
            coefficients: c,
            before: intervals,
            allowed,
            after: next,
          });
        intervals = next;
        if (!intervals.length) break;
      }
      assert.equal(
        intervals.length,
        0,
        'Coupled source family not rejected for every support witness',
      );
      rows.push({ candidate, intervals, certificate });
    }
    // Independently verify the trigonometric model against additional actual posed
    // samples, never using a fitted coefficient residual to accept an export.
    let maximumReconstructionError = 0;
    for (const angle of [-1.2, -0.6, 0.6, 1.2]) {
      const v = await upperBackVirtual(id, { id, rootY: 0, spineX: angle });
      try {
        const actual = v.sample(0);
        for (const vertex of fixed) {
          const c = coefficients(...points.map((ps) => ps[vertex].y), h);
          maximumReconstructionError = Math.max(
            maximumReconstructionError,
            Math.abs(
              actual[vertex].y -
                (c.a * Math.cos(angle) + c.b * Math.sin(angle) + c.c),
            ),
          );
        }
      } finally {
        v.close();
      }
    }
    assert(
      maximumReconstructionError < 1e-9,
      'Coefficient reconstruction is not an exact rigid-placement model',
    );
    return {
      id,
      frame: 0,
      construction:
        'spine pitch with original chest WORLD orientation preserved; arbitrary uniform root; support-foot IK cannot alter these necessary leg-independent constraints',
      fixedVertices: fixed.length,
      originalUpperBackPatch: patch,
      angularDomain: [-Math.PI / 2, Math.PI / 2],
      gateSeparationMeters: 0.016,
      noPredictionReserve: true,
      maximumReconstructionError,
      rows,
    };
  } finally {
    vs.forEach((v) => v.close());
  }
}
export function verifyCertificate(row) {
  assert.equal(row.gateSeparationMeters, 0.016);
  assert.equal(row.originalUpperBackPatch.length, 9);
  assert.deepEqual(
    row.rows.map((r) => r.candidate),
    row.originalUpperBackPatch,
  );
  for (const r of row.rows) {
    let intervals = [[-Math.PI / 2, Math.PI / 2]];
    for (const c of r.certificate) {
      assert.deepEqual(c.before, intervals);
      const allowed = angularIntervals(c.coefficients, -0.016);
      assert.deepEqual(c.allowed, allowed);
      intervals = intersect(intervals, allowed);
      assert.deepEqual(c.after, intervals);
    }
    assert.deepEqual(intervals, []);
  }
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
export async function buildReport() {
  const base = JSON.parse(
      await readFile('pipeline/character-v2/stationary-back-plan.json'),
    ),
    paths = [
      ...Object.keys(base.sources),
      ...ids.map((id) => 'assets/exercises/' + id + '.glb'),
      'scripts/character-v2-upper-back-feasibility.mjs',
      'scripts/character-v2-upper-back-feasibility.test.mjs',
      'pipeline/character/motion_legacy.py',
      'pipeline/character/motion_strength.py',
    ],
    sources = {};
  for (const p of [...new Set(paths)].sort())
    sources[p] = sha(await readFile(p));
  const results = [];
  for (const id of ids) {
    const original = await originalFloor(id),
      necessaryCounterexample = await counterexample(id);
    verifyCertificate(necessaryCounterexample);
    results.push({
      id,
      status:
        'rejected-coupled-source-family-not-an-exercise-impossibility-proof',
      original,
      necessaryCounterexample,
    });
  }
  for (const [p, h] of Object.entries(sources))
    assert.equal(sha(await readFile(p)), h, p);
  return {
    schema: 'kimorel.upper-back-source-diagnostic/v1',
    status: 'diagnostic-only-no-source-ready-or-native-export',
    selection: [],
    attempted: ids,
    sources,
    results,
    acceptedEngineeringCount: 81,
    remainingMigrationCount: 19,
    conclusion:
      'The tested coupled spine-placement family preserving original chest WORLD orientation is insufficient; this is not a general impossibility proof for the exercises or other torso constructions. A different independently derived construction is required. No physical contact/anatomical domain or threshold changed.',
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const path =
    'pipeline/character-v2/upper-back-source-diagnostics-1/report.json';
  const value = await buildReport();
  if (process.argv.includes('--check'))
    assert.deepEqual(JSON.parse(await readFile(path)), value);
  else {
    assert(
      process.argv.includes('--capture'),
      'Use explicit --capture or --check',
    );
    await writeFile(path, JSON.stringify(value, null, 2) + '\n', {
      flag: 'wx',
    });
  }
  console.log(
    'UPPER_BACK_SOURCE_DIAGNOSTIC',
    value.results.length,
    'REJECTED_SOURCE_CONSTRUCTIONS; NOT_MIGRATED',
  );
}
