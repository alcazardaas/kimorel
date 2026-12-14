/** Same-family formula certificate and an explicitly unavailable uniform runtime bridge. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, lstat } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  Matrix4,
  Quaternion,
  Vector3,
  Vector4,
  Object3D,
  SkinnedMesh,
  Mesh,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { anatomicalPatches } from './character-v2-floor-contracts.mjs';
import { threeFiles, threeMethods } from './hip-runtime-three-pins.mjs';
import * as I from './hip-runtime-intervals.mjs';

export const reportFile =
  'pipeline/character-v2/hip-abduction-runtime-diagnostics-1/report.json';
export const id = 'side-lying-hip-abduction';
export const witness = 19644;
export const familyKey =
  'fixed-y-original-orientation-z-original-pole-four-world-endpoints/v1';
export const floorMinimum = -0.008;
export const datum = [0, -0.008360867388546467, 0];
const root = resolve('.');
const threeRoot = resolve(
  dirname(fileURLToPath(import.meta.resolve('three'))),
  '..',
);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sourceInputs = {
  'pipeline/character-v2/shoulder-candidate-native-1/character.glb':
    '0655f662481ae36a4364ea4db43a3a6b66cf80dc0a3468dea32ffbefc4b46802',
  'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb':
    '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
  'assets/exercises/side-lying-hip-abduction.glb':
    '908b1ae11f4b446558d604cfd77c43b481964155ceed900962a32b59c2d50b3a',
  'pipeline/character-v2/hip-abduction-source-diagnostics-1/report.json':
    '92d38602f9b200c358d6fc4bdbc15ae23764f1617d0dbf28e830dd203effe0a8',
};
const implementation = [
  'scripts/character-v2-hip-runtime-diagnostic.mjs',
  'scripts/hip-runtime-intervals.mjs',
  'scripts/hip-runtime-three-pins.mjs',
  'pipeline/character-v2/hip_runtime_proof.py',
  'scripts/character-v2-virtual-retarget.mjs',
  'scripts/character-v2-floor-contracts.mjs',
  'pipeline/character-v2/hip_abduction_reach.py',
  'pipeline/character/motion_legacy.py',
  'pipeline/character/motion-profiles.json',
  'packages/data/src/exercises.json',
];

export function safeRelative(path) {
  assert(typeof path === 'string' && !isAbsolute(path));
  assert(/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(path));
  assert(!path.split('/').some((p) => p === '.' || p === '..'), 'Unsafe path');
  return path;
}
async function projectRead(path) {
  safeRelative(path);
  let current = root;
  for (const part of path.split('/')) {
    current = resolve(current, part);
    assert(!(await lstat(current)).isSymbolicLink(), 'Symlink input');
  }
  return readFile(current);
}
export async function runtimeBindings() {
  assert.equal(process.version, 'v26.13.1', 'Pinned Node required');
  assert.equal(
    JSON.parse(await readFile(resolve(threeRoot, 'package.json'))).version,
    '0.187.0',
  );
  const files = {};
  for (const [path, expected] of Object.entries(threeFiles)) {
    safeRelative(path);
    const actual = sha(await readFile(resolve(threeRoot, path)));
    assert.equal(actual, expected, 'Installed Three file mismatch: ' + path);
    files[path] = actual;
  }
  const classes = {
      Matrix4,
      Quaternion,
      Vector3,
      Vector4,
      Object3D,
      SkinnedMesh,
      Mesh,
    },
    methods = {};
  for (const [name, expected] of Object.entries(threeMethods)) {
    const [type, method] = name.split('.'),
      actual = sha(classes[type].prototype[method].toString());
    assert.equal(
      actual,
      expected,
      'Actual imported Three method mismatch: ' + name,
    );
    methods[name] = actual;
  }
  return {
    version: '0.187.0',
    packageLocator: relative(root, threeRoot),
    files,
    methods,
  };
}
async function sources() {
  const out = {};
  for (const [path, expected] of Object.entries(sourceInputs)) {
    assert.equal(
      sha(await projectRead(path)),
      expected,
      'Immutable source mismatch: ' + path,
    );
    out[path] = expected;
  }
  for (const path of implementation) out[path] = sha(await projectRead(path));
  return out;
}
const captureJoints = (scene) =>
  Object.fromEntries(
    scene.getObjectsByProperty('isBone', true).map((b) => [
      b.name,
      {
        position: b.getWorldPosition(new Vector3()).toArray(),
        quaternion: b.getWorldQuaternion(new Quaternion()).toArray(),
      },
    ]),
  );
const chainNames = [];
for (const side of ['left', 'right'])
  for (const kind of ['leg', 'arm'])
    chainNames.push(
      (kind === 'leg'
        ? ['thigh', 'shin', 'foot']
        : ['upper_arm', 'forearm', 'hand']
      ).map((n) => side + '_' + n),
    );

export async function captureInputs() {
  const bindings = {
      sources: await sources(),
      runtime: await runtimeBindings(),
    },
    body = await projectRead(
      'pipeline/character-v2/shoulder-candidate-native-1/character.glb',
    ),
    parsed = await new GLTFLoader().parseAsync(
      body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
      '',
    ),
    current = parsed.scene
      .getObjectsByProperty('isSkinnedMesh', true)
      .find((m) => m.skeleton.bones.length === 50),
    v = await virtualRetarget(id),
    mesh = v.mesh,
    depth = (b) => (b.parent?.isBone ? 1 + depth(b.parent) : 0),
    bones = [...mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b)),
    rest = new Map(bones.map((b) => [b.name, b.matrixWorld.clone()])),
    hierarchy = bones.map((b) => ({
      name: b.name,
      parent: b.parent?.isBone ? b.parent.name : null,
      restWorld: b.matrixWorld.toArray(),
    }));
  assert.deepEqual(
    current.geometry.attributes.position.array,
    mesh.geometry.attributes.position.array,
  );
  assert.equal(mesh.geometry.morphTargetsRelative, true);
  assert(
    mesh.bindMatrix.equals(new Matrix4()) &&
      mesh.bindMatrixInverse.equals(new Matrix4()) &&
      mesh.matrixWorld.equals(new Matrix4()),
  );
  const patches = anatomicalPatches(mesh, {
    rules: [
      { patch: 'pelvisSide' },
      { patch: 'shoulderSide' },
      { patch: 'sideFoot:left_foot' },
    ],
  });
  assert.deepEqual(
    Object.values(patches).map((p) => p.length),
    [172, 146, 262],
  );
  const originalReport = JSON.parse(
      await projectRead(
        'pipeline/character-v2/hip-abduction-source-diagnostics-1/report.json',
      ),
    ),
    fixedY =
      0.008 -
      Math.max(
        ...originalReport.original.phases.map(
          (p) => p.supports.find((s) => s.patch === 'pelvisSide').y,
        ),
      );
  v.sample(0);
  const source0 = captureJoints(v.source.scene),
    morphs = [...mesh.morphTargetInfluences],
    geometry = {
      position: new Vector3()
        .fromBufferAttribute(mesh.geometry.attributes.position, witness)
        .toArray(),
      morphs: mesh.geometry.morphAttributes.position.map((m) =>
        new Vector3().fromBufferAttribute(m, witness).toArray(),
      ),
      amounts: morphs,
    },
    parts = [];
  for (let slot = 0; slot < 4; slot++) {
    const weight = current.geometry.attributes.skinWeight.getComponent(
      witness,
      slot,
    );
    if (!weight) continue;
    const index = mesh.geometry.attributes.skinIndex.getComponent(
        witness,
        slot,
      ),
      bone = mesh.skeleton.bones[index],
      currentIndex = current.geometry.attributes.skinIndex.getComponent(
        witness,
        slot,
      );
    assert.equal(
      current.skeleton.bones[currentIndex].name,
      bone.name,
      'Semantic weight slot changed',
    );
    assert(['left_thigh', 'left_shin', 'left_foot'].includes(bone.name));
    parts.push({
      bone: bone.name,
      weight,
      inverseBind: mesh.skeleton.boneInverses[index].toArray(),
      neutralQuaternion: new Quaternion()
        .setFromRotationMatrix(rest.get(bone.name))
        .toArray(),
    });
  }
  v.sample(2);
  const source60 = captureJoints(v.source.scene);
  v.sample(0);
  // JSON preserves numeric values but canonicalizes signed zero. Input/file
  // hashes retain byte identity; this report is not a float-bit certificate.
  const inputs = JSON.parse(
    JSON.stringify({
      id,
      familyKey,
      fixedY,
      datum,
      witness,
      source0,
      source60,
      geometry,
      parts,
      hierarchy,
      patches,
    }),
  );
  return { inputs, bindings, context: { v, mesh, current, bones, rest } };
}

export function outerReach(inputs, frame, names) {
  const source = frame === 0 ? inputs.source0 : inputs.source60,
    [h, k, f] = names.map((n) => I.V(source[n].position)),
    upper = I.norm(I.vsub(k, h)),
    lower = I.norm(I.vsub(f, k)),
    d = I.vsub(f, h),
    radius = I.sqrt(
      I.sub(
        I.sub(I.sq(I.add(upper, lower)), I.sq(I.sub(d[1], I.C(inputs.fixedY)))),
        I.sq(d[2]),
      ),
    );
  return [I.down(d[0][0] - radius[1]), I.up(d[0][1] + radius[1])];
}
export function domainFor(inputs) {
  const leftArm = outerReach(inputs, 0, [
      'left_upper_arm',
      'left_forearm',
      'left_hand',
    ]),
    rightLeg = outerReach(inputs, 60, [
      'right_thigh',
      'right_shin',
      'right_foot',
    ]);
  return [Math.max(leftArm[0], rightLeg[0]), Math.min(leftArm[1], rightLeg[1])];
}
export function evaluateFormula(inputs, x) {
  I.valid(x);
  const [H, K, F] = ['left_thigh', 'left_shin', 'left_foot'].map((n) =>
      I.V(inputs.source0[n].position),
    ),
    upper = I.norm(I.vsub(K, H)),
    lower = I.norm(I.vsub(F, K)),
    start = I.vadd(H, [x, I.C(inputs.fixedY), I.C(0)]),
    delta = I.vsub(F, start),
    distance = I.norm(delta),
    axis = I.scale(delta, I.div(I.C(1), distance)),
    along = I.div(
      I.add(I.sub(I.sq(upper), I.sq(lower)), I.sq(distance)),
      I.mul(I.C(2), distance),
    ),
    height = I.sqrt(I.sub(I.sq(upper), I.sq(along))),
    pole0 = I.vsub(K, H),
    pole = I.unit(I.vsub(pole0, I.scale(axis, I.dot(pole0, axis)))),
    knee = I.vadd(I.vadd(start, I.scale(axis, along)), I.scale(pole, height)),
    rotations = {
      left_thigh: I.align(I.vsub(K, H), I.vsub(knee, start)),
      left_shin: I.align(I.vsub(F, K), I.vsub(F, knee)),
    };
  let point = I.V(inputs.geometry.position);
  inputs.geometry.morphs.forEach((m, n) => {
    point = I.vadd(point, I.scale(I.V(m), I.C(inputs.geometry.amounts[n])));
  });
  let y = I.C(0);
  for (const part of inputs.parts) {
    const M = part.inverseBind,
      local = [0, 1, 2].map((r) =>
        I.add(
          I.sum(point.map((p, k) => I.mul(I.C(M[k * 4 + r]), p))),
          I.C(M[12 + r]),
        ),
      ),
      source = I.V(inputs.source0[part.bone].quaternion),
      neutral = I.V(part.neutralQuaternion),
      q =
        part.bone === 'left_foot'
          ? I.qmul(source, neutral)
          : I.qmul(I.qmul(rotations[part.bone], source), neutral),
      origin =
        part.bone === 'left_thigh'
          ? start
          : part.bone === 'left_shin'
            ? knee
            : F;
    y = I.add(
      y,
      I.mul(
        I.C(part.weight),
        I.add(I.add(origin[1], I.C(inputs.datum[1])), I.rotateY(q, local)),
      ),
    );
  }
  return { formulaY: y, kneeY: knee[1] };
}
export function formulaCover(
  inputs,
  { maximumCalls = 4096, maximumDepth = 20 } = {},
) {
  const domain = domainFor(inputs),
    queue = [{ x: domain, depth: 0 }],
    rows = [];
  let calls = 0;
  while (queue.length) {
    const row = queue.pop();
    calls++;
    let value, failure;
    try {
      value = evaluateFormula(inputs, row.x);
    } catch (error) {
      failure = error.message;
    }
    if (value && value.formulaY[1] < floorMinimum)
      rows.push({ ...row, ...value, status: 'formula-rejected-only' });
    else if (row.depth >= maximumDepth || calls >= maximumCalls)
      rows.push({
        ...row,
        status: 'unresolved',
        reason: failure ?? 'bound-not-decisive',
      });
    else {
      const mid = (row.x[0] + row.x[1]) / 2;
      assert(mid > row.x[0] && mid < row.x[1], 'Subdivision exhausted');
      queue.push(
        { x: [mid, row.x[1]], depth: row.depth + 1 },
        { x: [row.x[0], mid], depth: row.depth + 1 },
      );
    }
  }
  rows.sort((a, b) => a.x[0] - b.x[0]);
  I.checkCoverage(domain, rows);
  return {
    domain,
    calls,
    rows,
    rejectedFormulaOnly: rows.every(
      (r) => r.status === 'formula-rejected-only',
    ),
  };
}

function exactPose(inputs, x) {
  const offset = new Vector3(x, inputs.fixedY, 0),
    original = inputs.source0,
    joints = new Map(
      Object.entries(original).map(([name, j]) => [
        name,
        {
          position: new Vector3(...j.position).add(
            name === 'root' ? new Vector3() : offset,
          ),
          quaternion: new Quaternion(...j.quaternion),
        },
      ]),
    ),
    chains = [];
  for (const [hn, kn, en] of chainNames) {
    const h = new Vector3(...original[hn].position),
      k = new Vector3(...original[kn].position),
      f = new Vector3(...original[en].position),
      start = h.clone().add(offset),
      axis = f.clone().sub(start),
      distance = axis.length(),
      upper = h.distanceTo(k),
      lower = k.distanceTo(f);
    assert(
      distance > Math.abs(upper - lower) && distance < upper + lower,
      'Actual point IK unreachable',
    );
    axis.divideScalar(distance);
    const pole = k.clone().sub(h);
    pole.addScaledVector(axis, -pole.dot(axis));
    assert(pole.length() > 1e-8, 'Actual point source pole singular');
    pole.normalize();
    const along =
        (upper * upper - lower * lower + distance * distance) / (2 * distance),
      height = Math.sqrt(upper * upper - along * along),
      bend = start
        .clone()
        .addScaledVector(axis, along)
        .addScaledVector(pole, height);
    joints
      .get(hn)
      .quaternion.premultiply(
        new Quaternion().setFromUnitVectors(
          k.clone().sub(h).normalize(),
          bend.clone().sub(start).normalize(),
        ),
      );
    joints
      .get(kn)
      .quaternion.premultiply(
        new Quaternion().setFromUnitVectors(
          f.clone().sub(k).normalize(),
          f.clone().sub(bend).normalize(),
        ),
      );
    joints.get(kn).position.copy(bend);
    joints.set(en, {
      position: f,
      quaternion: new Quaternion(...original[en].quaternion),
    });
    chains.push({
      chain: hn,
      upperLengthError: Math.abs(start.distanceTo(bend) - upper),
      lowerLengthError: Math.abs(bend.distanceTo(f) - lower),
    });
  }
  return { joints, chains };
}
export function actualPoint(inputs, context, x) {
  const { v, mesh, current, bones, rest } = context;
  v.sample(0);
  const { joints, chains } = exactPose(inputs, x),
    desired = new Map(),
    branches = [];
  for (const b of bones) {
    const j = joints.get(b.name);
    let world;
    if (j)
      world = new Matrix4().compose(
        j.position.clone().add(new Vector3(...datum)),
        j.quaternion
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
    const local = (desired.get(b.parent?.name) ?? b.parent.matrixWorld)
      .clone()
      .invert()
      .multiply(world);
    local.decompose(b.position, b.quaternion, b.scale);
    b.updateMatrix();
    b.updateMatrixWorld(true);
    if (
      ['root', 'pelvis', 'left_thigh', 'left_shin', 'left_foot'].includes(
        b.name,
      )
    ) {
      const determinant = local.determinantAffine(),
        normalized = local.clone(),
        e = normalized.elements,
        sx =
          new Vector3(e[0], e[1], e[2]).length() * (determinant < 0 ? -1 : 1),
        sy = new Vector3(e[4], e[5], e[6]).length(),
        sz = new Vector3(e[8], e[9], e[10]).length();
      [sx, sy, sz].forEach((s, col) => {
        for (let row = 0; row < 3; row++) e[col * 4 + row] *= 1 / s;
      });
      const trace = e[0] + e[5] + e[10],
        branch =
          determinant === 0
            ? 'determinant-zero-fallback'
            : trace > 0
              ? 'trace-positive'
              : e[0] > e[5] && e[0] > e[10]
                ? 'diagonal-X'
                : e[5] > e[10]
                  ? 'diagonal-Y'
                  : 'diagonal-Z';
      branches.push({
        bone: b.name,
        determinant,
        scales: [sx, sy, sz],
        trace,
        branch,
      });
    }
  }
  v.actual.scene.updateMatrixWorld(true);
  mesh.skeleton.update();
  mesh.geometry.attributes.skinWeight.array.set(
    current.geometry.attributes.skinWeight.array,
  );
  assert.deepEqual(mesh.morphTargetInfluences, inputs.geometry.amounts);
  const y = mesh
      .getVertexPosition(witness, new Vector3())
      .applyMatrix4(mesh.matrixWorld).y,
    formula = evaluateFormula(inputs, I.C(x)),
    contained = y >= formula.formulaY[0] && y <= formula.formulaY[1];
  return {
    x,
    actualY: y,
    formulaPointY: formula.formulaY,
    actualInsideFormulaPointInterval: contained,
    chains,
    branches,
    role: 'corroboration-only-never-uniform-proof',
  };
}

export function unavailableBridge() {
  return {
    status: 'unavailable',
    uniformRuntimeRejectionProven: false,
    reasonCode: 'uniform-actual-transform-enclosure-not-established',
    missingObligations: [
      'Matrix4.invert: uniform nonzero determinant and the installed adjugate operation sequence.',
      'Matrix4.decompose: determinantAffine zero/sign cases, scale norms and reciprocal normalization.',
      'Quaternion.setFromRotationMatrix: all trace/diagonal branch predicates and their output enclosures.',
      'Object3D.updateMatrix/updateMatrixWorld: local recomposition and actual-parent world products, not desired-parent cancellation.',
      'Unguarded native Math.sqrt: no uniform output guarantee follows from file/method pins or finitely many exact bracket checks.',
    ],
    excluded: [
      'native Float32 export',
      'GPU skinning',
      'other placement families',
      'all121 actual surface proof',
    ],
    actualPointSamplesAreNotAUniformBound: true,
  };
}
export function validateReport(report, expected) {
  assert.equal(report.schema, 'kimorel.hip-runtime-diagnostic/v1');
  assert.equal(report.id, id);
  assert.equal(report.familyKey, familyKey);
  assert.equal(
    report.status,
    'partial-formula-proof-runtime-bridge-unavailable',
  );
  assert.equal(report.floorMinimum, floorMinimum);
  assert.deepEqual(
    report.inputs,
    expected.inputs,
    'Source/hierarchy/bind/morph identity changed',
  );
  assert.deepEqual(
    report.bindings,
    expected.bindings,
    'Source/runtime path or bytes changed',
  );
  assert.deepEqual(
    report.bridge,
    unavailableBridge(),
    'A point replay cannot be promoted to uniform proof',
  );
  assert.deepEqual(report.formula.domain, domainFor(report.inputs));
  I.checkCoverage(report.formula.domain, report.formula.rows);
  for (const row of report.formula.rows) {
    assert.equal(row.status, 'formula-rejected-only');
    assert.deepEqual(
      { formulaY: row.formulaY, kneeY: row.kneeY },
      evaluateFormula(report.inputs, row.x),
      'Forged interval bound',
    );
    assert(row.formulaY[1] < floorMinimum);
  }
  assert(report.formula.rejectedFormulaOnly, 'No complete formula rejection');
  assert.equal(report.actualPoints.length, 3);
  assert.deepEqual(
    report.actualPoints,
    expected.actualPoints,
    'Actual point replay/path changed',
  );
  assert(
    report.actualPoints.every(
      (p) => p.role === 'corroboration-only-never-uniform-proof',
    ),
  );
  assert.equal(report.nativeExecuted, false);
  assert.deepEqual(report.exportedIds, []);
  assert.equal(report.acceptedEngineeringCount, 84);
  for (const flag of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(report[flag], false);
}
export async function buildReport() {
  const state = await captureInputs();
  try {
    const formula = formulaCover(state.inputs),
      [lo, hi] = formula.domain,
      actualPoints = [0.25, 0.5, 0.75].map((f) =>
        actualPoint(state.inputs, state.context, lo + f * (hi - lo)),
      ),
      report = {
        schema: 'kimorel.hip-runtime-diagnostic/v1',
        id,
        familyKey,
        status: 'partial-formula-proof-runtime-bridge-unavailable',
        floorMinimum,
        inputs: state.inputs,
        bindings: state.bindings,
        formula,
        actualPoints,
        bridge: unavailableBridge(),
        acceptedEngineeringCount: 84,
        numericalScope:
          'Outward binary64 operations for the explicit formula; exact dyadic sqrt bracket verification. Not an enclosure of unguarded imported Three execution.',
        nativeExecuted: false,
        exportedIds: [],
        humanApproval: false,
        anatomicalValidation: false,
        physicalDeviceApproval: false,
      };
    validateReport(report, { ...state, actualPoints });
    return report;
  } finally {
    state.context.v.close();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2);
  assert(args.length === 1 && ['--write', '--check'].includes(args[0]));
  const report = await buildReport();
  if (args[0] === '--write')
    await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n', {
      flag: 'wx',
    });
  else
    assert.deepEqual(
      JSON.parse(await projectRead(reportFile)),
      report,
      'Saved diagnostic differs',
    );
  console.log('HIP_RUNTIME_PARTIAL', {
    formulaBoxes: report.formula.rows.length,
    calls: report.formula.calls,
    bridge: report.bridge.status,
    pointMismatches: report.actualPoints.filter(
      (p) => !p.actualInsideFormulaPointInterval,
    ).length,
  });
}
