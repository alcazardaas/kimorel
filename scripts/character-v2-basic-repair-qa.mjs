/** Independent raw-file, native-field, trajectory and surface-contact repair checks. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ids,
  groinField,
  validateRetargetExercise,
} from './character-v2-catalog-qa.mjs';

export const repairFolder = 'pipeline/character-v2/catalog-v2-basic-repair-1/';
const oldFolder = 'pipeline/character-v2/catalog-v2-groin-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const body = (g) => {
  const values = g.scene.getObjectsByProperty('isSkinnedMesh', true);
  assert.equal(values.length, 1);
  return values[0];
};
const point = (m, i) =>
  new Vector3().fromBufferAttribute(m.geometry.attributes.position, i);
const weights = (m, i) =>
  Object.fromEntries(
    Array.from({ length: 4 }, (_, s) => [
      m.skeleton.bones[m.geometry.attributes.skinIndex.getComponent(i, s)].name,
      m.geometry.attributes.skinWeight.getComponent(i, s),
    ]).filter(([, w]) => w > 0),
  );
const key = (p) => p.join(',');
const pairKey = (p) => p.map(key).sort().join('|');
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function shoulderField(p, old) {
  let a = 0.3 * smooth(0, 0.15, old.chest ?? 0);
  for (const [v, [lo, core, end, hi]] of [
    [Math.abs(p[0]), [0.14, 0.18, 0.21, 0.26]],
    [p[1], [1.18, 1.25, 1.29, 1.37]],
    [p[2], [-0.19, -0.13, -0.065, 0.015]],
  ])
    a *= smooth(lo, core, v) * (1 - smooth(end, hi, v));
  if (!a) return { ...old };
  const result = Object.fromEntries(
    Object.entries(old).map(([n, w]) => [n, w * (1 - a)]),
  );
  result.chest += a * Object.values(old).reduce((x, y) => x + y, 0);
  return result;
}
function sameWeights(actual, expected) {
  assert.deepEqual(
    Object.keys(actual).sort(),
    Object.keys(expected).sort(),
    'Native semantic slots changed',
  );
  for (const n of Object.keys(expected))
    assert(
      Math.abs(actual[n] - expected[n]) < 2e-7,
      'Native shoulder weight mismatch',
    );
}
export async function validateRepairBody(proofOverride) {
  const manifest = await json(repairFolder + 'manifest.json');
  assert.equal(manifest.schema, 'kimorel.basic-repair/v1');
  for (const [n, hash] of Object.entries(manifest.inputBody))
    assert.equal(sha(await readFile(oldFolder + n)), hash);
  for (const [n, info] of [
    'source.blend',
    'character.glb',
    'native-weight-proof.json',
  ].map((n) => [n, manifest.files[n]])) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(n));
    const b = await readFile(repairFolder + n);
    assert.equal(b.length, info.bytes);
    assert.equal(sha(b), info.sha256);
  }
  assert.equal(
    sha(await readFile('pipeline/character-v2/build_basic_repairs.py')),
    manifest.sourceSha256,
  );
  assert.equal(
    sha(await readFile('pipeline/character-v2/basic_repairs.py')),
    manifest.repairSha256,
  );
  const proof =
    proofOverride ?? (await json(repairFolder + 'native-weight-proof.json'));
  assert.equal(
    proof.sourceBlendSha256,
    sha(await readFile(repairFolder + 'source.blend')),
  );
  assert.equal(proof.fieldSourceSha256, manifest.repairSha256);
  const original = await json(
    'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
  );
  assert.equal(
    sha(
      await readFile(
        'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
      ),
    ),
    'eb625a1cd87b5ba652b2d9204d6b225f5db0f93a0556a53e5de8f0ff6940800a',
  );
  const lookup = new Map(
    original.records.map((r) => [key(r.position), r.weights]),
  );
  const records = new Map(proof.records.map((r) => [key(r.position), r]));
  assert.equal(records.size, proof.records.length);
  const old = body(await load(await readFile(oldFolder + 'character.glb'))),
    actual = body(await load(await readFile(repairFolder + 'character.glb')));
  for (const n of ['position', 'normal'])
    assert.deepEqual(
      actual.geometry.attributes[n].array,
      old.geometry.attributes[n].array,
    );
  assert.deepEqual(actual.geometry.index.array, old.geometry.index.array);
  for (const [name, values] of Object.entries(old.geometry.morphAttributes))
    for (let i = 0; i < values.length; i++)
      assert.deepEqual(
        actual.geometry.morphAttributes[name][i].array,
        values[i].array,
        'Neutral corrective geometry changed',
      );
  const active = new Set();
  for (let i = 0; i < 26939; i++) {
    const p = point(old, i).toArray(),
      native = lookup.get(key(p));
    assert(native, 'Missing immutable native point');
    const groin = groinField(p, native),
      expected = shoulderField(p, groin);
    if (JSON.stringify(expected) !== JSON.stringify(groin)) {
      active.add(i);
      const record = records.get(key(p));
      assert(record, 'Missing shoulder proof');
      sameWeights(record.original, groin);
      sameWeights(record.weights, expected);
      sameWeights(weights(actual, i), expected);
    } else
      assert.deepEqual(
        weights(actual, i),
        weights(old, i),
        'Exterior skin changed',
      );
  }
  assert.equal(active.size, 951);
  assert.equal(records.size, active.size);
  const seen = new Set(),
    boundary = new Map(),
    indices = old.geometry.index.array;
  for (let i = 0; i < indices.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = indices[i + k],
        b = indices[i + ((k + 1) % 3)],
        s = [a, b].sort((x, y) => x - y).join(':');
      if (seen.has(s)) continue;
      seen.add(s);
      if (active.has(a) !== active.has(b))
        boundary.set(
          pairKey([point(old, a).toArray(), point(old, b).toArray()]),
          [a, b],
        );
    }
  assert.equal(
    proof.field.boundaryEdges.length,
    boundary.size,
    'Incomplete support boundary',
  );
  const proofKeys = new Set();
  for (const row of proof.field.boundaryEdges) {
    const k = pairKey(row.positions);
    assert(!proofKeys.has(k));
    proofKeys.add(k);
    assert(boundary.has(k), 'Unexpected boundary');
    const [a, b] = row.positions;
    const length = new Vector3(...a).distanceTo(new Vector3(...b));
    assert(Math.abs(length - row.lengthMeters) < 1e-10);
    if (length >= 0.001) {
      const values = [a, b].map((p) =>
        shoulderField(p, groinField(p, lookup.get(key(p)))),
      );
      const gradient =
        [...new Set(values.flatMap(Object.keys))].reduce(
          (sum, n) => sum + Math.abs((values[0][n] ?? 0) - (values[1][n] ?? 0)),
          0,
        ) / length;
      assert(
        Math.abs(gradient - row.gradientAfter) < 1e-8,
        'Boundary gradient mismatch',
      );
    }
  }
  return { changedVertices: active.size, boundaryEdges: boundary.size };
}
// Independent source GLB transformation: declared trunk correction plus analytic
// two-bone closure retaining original physical foot world transforms.
function adjustSource(id, declaration = null) {
  const rootY =
      declaration?.rootY ?? (id === 'forearm-plank' ? -0.0113 : 0.00844),
    spineX = declaration?.spineX ?? (id === 'forearm-plank' ? 0 : -0.1);
  return (g, bones, rest) => {
    const snapshot = [...bones.values()].map((b) => ({
      b,
      p: b.position.clone(),
      q: b.quaternion.clone(),
    }));
    const targets = ['left', 'right'].map((s) => ({
      side: s,
      p: bones.get(s + '_foot').getWorldPosition(new Vector3()),
      q: bones.get(s + '_foot').getWorldQuaternion(new Quaternion()),
    }));
    bones.get('pelvis').position.y += rootY;
    bones
      .get('spine')
      .quaternion.multiply(
        new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), spineX),
      );
    g.scene.updateMatrixWorld(true);
    const setWorld = (b, q) => {
      b.quaternion.copy(
        b.parent.getWorldQuaternion(new Quaternion()).invert().multiply(q),
      );
      g.scene.updateMatrixWorld(true);
    };
    for (const { side, p: end, q: endQ } of targets) {
      const upper = bones.get(side + '_thigh'),
        lower = bones.get(side + '_shin'),
        foot = bones.get(side + '_foot');
      const u = rest.get(lower.name).clone().sub(rest.get(upper.name)),
        v = rest.get(foot.name).clone().sub(rest.get(lower.name));
      const start = upper.getWorldPosition(new Vector3()),
        delta = end.clone().sub(start),
        d = delta.length(),
        dir = delta.clone().normalize();
      assert(
        d > Math.abs(u.length() - v.length()) &&
          d <= u.length() + v.length() + 1e-8,
        'Unreachable declared foot target ' +
          JSON.stringify({
            id,
            side,
            d,
            u: u.length(),
            v: v.length(),
            start: start.toArray(),
            end: end.toArray(),
          }),
      );
      const distance = (u.lengthSq() - v.lengthSq() + d * d) / (2 * d),
        height = Math.sqrt(Math.max(0, u.lengthSq() - distance * distance));
      const pole = new Vector3(0, 1, 0),
        bend = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const knee = start
        .clone()
        .addScaledVector(dir, distance)
        .addScaledVector(bend, height);
      const uq = new Quaternion().setFromUnitVectors(
        u.clone().normalize(),
        knee.clone().sub(start).normalize(),
      );
      const lq = new Quaternion()
        .setFromUnitVectors(
          v.clone().applyQuaternion(uq).normalize(),
          end.clone().sub(knee).normalize(),
        )
        .multiply(uq);
      setWorld(upper, uq);
      setWorld(lower, lq);
      setWorld(foot, endQ);
    }
    body(g).skeleton.update();
    return () => {
      for (const { b, p, q } of snapshot) {
        b.position.copy(p);
        b.quaternion.copy(q);
      }
      g.scene.updateMatrixWorld(true);
      body(g).skeleton.update();
    };
  };
}
function patchIndices(neutral) {
  const patches = {
    leftForearm: [],
    rightForearm: [],
    back: [],
    sacrum: [],
    leftSole: [],
    rightSole: [],
  };
  for (let i = 0; i < 26939; i++) {
    const [x, y, z] = point(neutral, i).toArray(),
      w = weights(neutral, i);
    for (const s of ['left', 'right']) {
      if (
        (w[s + '_forearm'] ?? 0) > 0.8 &&
        y > 0.95 &&
        y < 1.13 &&
        Math.abs(x) > 0.32 &&
        Math.abs(x) < 0.47 &&
        z < 0.01
      )
        patches[s + 'Forearm'].push(i);
      if ((w[s + '_foot'] ?? 0) > 0.8 && y < 0.06) patches[s + 'Sole'].push(i);
    }
    if (
      Math.abs(x) < 0.1 &&
      y > 1.25 &&
      y < 1.45 &&
      z < -0.1 &&
      (w.chest ?? 0) > 0.5
    )
      patches.back.push(i);
    if (
      Math.abs(x) < 0.075 &&
      y > 0.9 &&
      y < 1.02 &&
      z < -0.12 &&
      (w.pelvis ?? 0) > 0.5
    )
      patches.sacrum.push(i);
  }
  for (const [n, v] of Object.entries(patches))
    assert(v.length > 0, 'Missing fixed anatomical patch ' + n);
  return patches;
}
export async function validateRepairExercise(
  id,
  bytes,
  { contactCorrection = null } = {},
) {
  const referenceBytes = await readFile(repairFolder + 'character.glb');
  if (ids.includes(id))
    return validateRetargetExercise(id, bytes, { referenceBytes });
  assert(['forearm-plank', 'supine-serratus-punch'].includes(id));
  const report = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: id === 'forearm-plank' ? 'hold' : 'rep',
    kind: id === 'forearm-plank' ? 'hold' : 'repetition',
    profile: {},
    sourceAdjust: adjustSource(id, contactCorrection),
  });
  const actual = await load(bytes),
    m = body(actual),
    neutral = body(await load(referenceBytes)),
    patches = patchIndices(neutral);
  const names =
    id === 'forearm-plank'
      ? ['leftForearm', 'rightForearm']
      : ['back', 'sacrum', 'leftSole', 'rightSole'];
  const mixer = new AnimationMixer(actual.scene),
    action = mixer.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const contacts = Object.fromEntries(names.map((n) => [n, []]));
  let minY = Infinity;
  try {
    for (let f = 0; f <= 120; f++) {
      action.paused = false;
      action.enabled = true;
      mixer.setTime(f / 30);
      actual.scene.updateMatrixWorld(true);
      m.skeleton.update();
      const points = Array.from({ length: 26939 }, (_, i) =>
        m.getVertexPosition(i, new Vector3()).applyMatrix4(m.matrixWorld),
      );
      minY = Math.min(minY, ...points.map((p) => p.y));
      for (const n of names)
        contacts[n].push(Math.min(...patches[n].map((i) => points[i].y)));
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(actual.scene);
  }
  for (const [n, values] of Object.entries(contacts)) {
    const lo = Math.min(...values),
      hi = Math.max(...values);
    assert(
      lo >= -0.008 && hi <= 0.008 && hi - lo < 0.008,
      'Fixed anatomical support ' +
        n +
        ': ' +
        JSON.stringify({ lo, hi, core: report, minimumSkinY: minY }),
    );
    contacts[n] = { minimumY: lo, maximumY: hi };
  }
  assert(minY >= -0.008, 'Whole-body floor penetration');
  return { ...report, anatomicalPatchContacts: contacts, minimumSkinY: minY };
}
export async function validateRepairBatch() {
  const manifest = await json(repairFolder + 'manifest.json');
  for (const [n, info] of Object.entries(manifest.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(n));
    const b = await readFile(repairFolder + n);
    assert.equal(b.length, info.bytes);
    assert.equal(sha(b), info.sha256);
  }
  const native = await validateRepairBody(),
    results = [];
  for (const id of [...ids, 'forearm-plank', 'supine-serratus-punch']) {
    try {
      results.push({
        status: 'passed-implemented-checks',
        ...(await validateRepairExercise(
          id,
          await readFile(repairFolder + id + '.glb'),
        )),
      });
    } catch (error) {
      results.push({ id, status: 'rejected', error: error.message });
    }
  }
  return {
    schema: 'kimorel.basic-repair-qa/v1',
    native,
    results,
    rejected: results.filter((r) => r.status === 'rejected').length,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
    limitations: [
      'Sampled engineering checks are not full visual/temporal acceptance or authorization for rollout.',
      'Full-batch source, neutral and image binding uses retained local artifacts; fixture-only checkout is not complete-batch evidence.',
    ],
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = await validateRepairBatch();
  console.log(JSON.stringify(result, null, 2));
  if (result.rejected) process.exitCode = 1;
}
