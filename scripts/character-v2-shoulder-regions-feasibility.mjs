/** Necessary convex edge proof for one frozen reference-owned shoulder model.
 * This tool never writes a body, chooses a quantized candidate, or exports assets.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  coefficients,
  constrainPolygon,
  maxStrength,
  solveStored,
  clipPlane,
  tangent,
} from './character-v2-shoulder-regions.mjs';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';

const folder = 'pipeline/character-v2/';
export const contractFile = folder + 'shoulder-regions-1/contract-3.json';
export const outputFile = folder + 'shoulder-regions-1/edge-feasibility.json';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const load = (bytes) =>
  new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
const U = 2 ** -24,
  ETA = 2 ** -150,
  EPS = Number.EPSILON;

export function nativeLookup(records) {
  const lookup = new Map();
  for (const record of records) {
    const key = record.position.join(',');
    if (lookup.has(key))
      assert.deepEqual(
        lookup.get(key),
        record.weights,
        'Conflicting duplicate neutral position',
      );
    lookup.set(key, record.weights);
  }
  return lookup;
}

async function safeRead(file) {
  assert(
    typeof file === 'string' && !file.startsWith('/') && !file.includes('\\'),
  );
  const parts = file.split('/');
  assert(parts.every((part) => part && part !== '.' && part !== '..'));
  for (let i = 1; i <= parts.length; i++)
    assert(
      !(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink(),
      'Symlink input',
    );
  assert((await lstat(file)).isFile());
  return readFile(file);
}

/** Read body attributes BEFORE GLTFLoader normalization; band skins stay separate. */
export function bodyRaw(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const length = bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(16), 0x4e4f534a);
  const doc = JSON.parse(bytes.subarray(20, 20 + length));
  const start = 28 + length;
  assert.equal(bytes.readUInt32LE(24 + length), 0x004e4942);
  assert(doc.buffers.length === 1 && !doc.buffers[0].uri);
  assert(
    (doc.images ?? []).every((image) => !image.uri),
    'External GLB resources',
  );
  const nodes = doc.nodes.filter(
    (node) =>
      node.skin !== undefined && doc.skins[node.skin].joints.length === 50,
  );
  assert.equal(nodes.length, 1, 'Expected one semantic body skin');
  const node = nodes[0],
    skin = doc.skins[node.skin];
  const names = skin.joints.map((index) => doc.nodes[index].name);
  assert.equal(new Set(names).size, 50);
  const primitives = doc.meshes[node.mesh].primitives;
  assert.equal(primitives.length, 1);
  const primitive = primitives[0];
  function attribute(name, width, types) {
    const accessor = doc.accessors[primitive.attributes[name]];
    assert(accessor && !accessor.sparse && !accessor.normalized);
    assert.equal(accessor.count, 26939);
    assert.equal(accessor.type, 'VEC' + width);
    assert(types.includes(accessor.componentType));
    const view = doc.bufferViews[accessor.bufferView];
    assert.equal(view.buffer, 0);
    const size =
      accessor.componentType === 5126
        ? 4
        : accessor.componentType === 5123
          ? 2
          : 1;
    const stride = view.byteStride ?? width * size;
    assert(stride >= width * size);
    const offset = accessor.byteOffset ?? 0,
      end = offset + (accessor.count - 1) * stride + width * size;
    assert(
      end <= view.byteLength &&
        start + (view.byteOffset ?? 0) + end <= bytes.length,
    );
    return Array.from({ length: accessor.count }, (_, i) =>
      Array.from({ length: width }, (_, j) => {
        const at =
          start + (view.byteOffset ?? 0) + offset + i * stride + j * size;
        return accessor.componentType === 5126
          ? bytes.readFloatLE(at)
          : size === 2
            ? bytes.readUInt16LE(at)
            : bytes.readUInt8(at);
      }),
    );
  }
  const positions = attribute('POSITION', 3, [5126]),
    joints = attribute('JOINTS_0', 4, [5121, 5123]),
    values = attribute('WEIGHTS_0', 4, [5126]);
  assert(positions.every((p) => p.every(Number.isFinite)));
  const weights = values.map((row, i) => {
    const result = {};
    assert(row.every((w) => Number.isFinite(w) && w >= 0 && w <= 1));
    assert(Math.abs(row.reduce((a, b) => a + b, 0) - 1) < 2e-7);
    row.forEach((w, j) => {
      const name = names[joints[i][j]];
      assert(name !== undefined);
      if (w) {
        assert(!(name in result));
        result[name] = w;
      }
    });
    return result;
  });
  return { positions, weights };
}

/** Conservative bound for raw Float32 conversion, loader normalization/storage,
 * and double arithmetic, uniformly over the entire convex parameter square.
 * The native sum S is preserved by the exact blend before quantization.
 */
export function vertexReserve(
  S,
  count,
  maximumTransformedNorm,
  translationNorm,
  active,
) {
  assert(S > 0 && count >= 1 && count <= 4);
  const rawError = U * S + count * ETA + 32 * EPS * S;
  assert(S > rawError);
  // Blender stores native groups as F32, restoration normalizes and stores F32,
  // then GLTFLoader normalizes and stores F32 again. Bound all three stages.
  const restoredError =
    (2 * rawError) / (S - rawError) + U + count * ETA + 32 * EPS;
  assert(restoredError < 1);
  const normalizedError =
    (2 * restoredError) / (1 - restoredError) + U + count * ETA + 32 * EPS;
  return (
    (active ? normalizedError * maximumTransformedNorm : 0) +
    128 * EPS * (maximumTransformedNorm + translationNorm + 1)
  );
}

function makeContext(g, mesh, vertices, native, fields) {
  const map = new Map(
    mesh.skeleton.bones.map((bone, index) => [bone.name, index]),
  );
  assert.equal(map.size, 50);
  const rows = vertices.map((i) =>
    Object.entries(native[i]).map(([name, weight]) => {
      assert(map.has(name));
      return [map.get(name), weight];
    }),
  );
  return {
    g,
    mesh,
    vertices,
    native,
    fields,
    rows,
    map,
    A: new Float64Array(vertices.length * 3),
    T: new Float64Array(vertices.length * 3),
    V: new Float64Array(vertices.length * 3),
    E: new Float64Array(vertices.length),
    world: new Matrix4(),
    scratch: new Matrix4(),
    matrices: new Float64Array(50 * 16),
  };
}

function affine(c) {
  const { mesh, vertices, fields, rows, A, T, V, E, matrices } = c;
  const geo = mesh.geometry,
    positions = geo.attributes.position.array;
  const morphs = geo.morphAttributes.position ?? [],
    amounts = mesh.morphTargetInfluences ?? [];
  const bind = mesh.bindMatrix.elements;
  // Match installed SkinnedMesh.applyBoneTransform, not F32 GPU boneMatrices.
  mesh.skeleton.bones.forEach((bone, i) =>
    matrices.set(
      c.scratch.multiplyMatrices(
        bone.matrixWorld,
        mesh.skeleton.boneInverses[i],
      ).elements,
      i * 16,
    ),
  );
  const L = c.world.multiplyMatrices(
    mesh.matrixWorld,
    mesh.bindMatrixInverse,
  ).elements;
  const translation = Math.hypot(L[12], L[13], L[14]);
  for (let k = 0; k < vertices.length; k++) {
    const i = vertices[k],
      j = i * 3,
      o = k * 3,
      field = fields[i],
      active = field.torso > 0 || field.arm > 0;
    let x = positions[j],
      y = positions[j + 1],
      z = positions[j + 2];
    morphs.forEach((morph, m) => {
      const amount = amounts[m] ?? 0;
      if (!amount) return;
      x +=
        amount *
        (geo.morphTargetsRelative
          ? morph.array[j]
          : morph.array[j] - positions[j]);
      y +=
        amount *
        (geo.morphTargetsRelative
          ? morph.array[j + 1]
          : morph.array[j + 1] - positions[j + 1]);
      z +=
        amount *
        (geo.morphTargetsRelative
          ? morph.array[j + 2]
          : morph.array[j + 2] - positions[j + 2]);
    });
    const bx = bind[0] * x + bind[4] * y + bind[8] * z + bind[12],
      by = bind[1] * x + bind[5] * y + bind[9] * z + bind[13],
      bz = bind[2] * x + bind[6] * y + bind[10] * z + bind[14];
    const pointFor = (id) => {
      const b = id * 16;
      return [
        matrices[b] * bx +
          matrices[b + 4] * by +
          matrices[b + 8] * bz +
          matrices[b + 12],
        matrices[b + 1] * bx +
          matrices[b + 5] * by +
          matrices[b + 9] * bz +
          matrices[b + 13],
        matrices[b + 2] * bx +
          matrices[b + 6] * by +
          matrices[b + 10] * bz +
          matrices[b + 14],
      ];
    };
    let weights = rows[k];
    if (!active) {
      weights = [];
      for (let slot = 0; slot < 4; slot++) {
        const w = geo.attributes.skinWeight.getComponent(i, slot);
        if (w)
          weights.push([geo.attributes.skinIndex.getComponent(i, slot), w]);
      }
    }
    let S = 0,
      maximum = 0;
    let base = [0, 0, 0];
    for (const [id, w] of weights) {
      const p = pointFor(id);
      base = base.map((value, axis) => value + w * p[axis]);
      S += w;
      maximum = Math.max(
        maximum,
        Math.hypot(
          L[0] * p[0] + L[4] * p[1] + L[8] * p[2],
          L[1] * p[0] + L[5] * p[1] + L[9] * p[2],
          L[2] * p[0] + L[6] * p[1] + L[10] * p[2],
        ),
      );
    }
    let t = [0, 0, 0],
      u = [0, 0, 0];
    if (active) {
      const chest = pointFor(c.map.get('chest'));
      const arm = field.arm
        ? pointFor(c.map.get(field.side + '_upper_arm'))
        : chest;
      base = base.map((v) => v / S);
      t = base.map((v, axis) => field.torso * (chest[axis] - v));
      u = base.map((v, axis) => field.arm * (arm[axis] - v));
      base = base.map(
        (v, axis) => (1 - field.baseline) * v + field.baseline * chest[axis],
      );
    }
    for (const [out, p, translate] of [
      [A, base, true],
      [T, t, false],
      [V, u, false],
    ]) {
      out[o] =
        L[0] * p[0] + L[4] * p[1] + L[8] * p[2] + (translate ? L[12] : 0);
      out[o + 1] =
        L[1] * p[0] + L[5] * p[1] + L[9] * p[2] + (translate ? L[13] : 0);
      out[o + 2] =
        L[2] * p[0] + L[6] * p[1] + L[10] * p[2] + (translate ? L[14] : 0);
    }
    E[k] = vertexReserve(S, weights.length, maximum, translation, active);
  }
}

export async function runFeasibility() {
  const contractBytes = await safeRead(contractFile),
    contract = JSON.parse(contractBytes);
  assert.equal(contract.schema, 'kimorel.shoulder-regions-contract/v1');
  assert.deepEqual(contract.parameterSquare, [0, maxStrength]);
  for (const [path, digest] of Object.entries(contract.sources))
    assert.equal(
      sha(await safeRead(path)),
      digest,
      'Frozen source changed: ' + path,
    );
  for (const [path, digest] of Object.entries(contract.inputs))
    assert.equal(
      sha(await safeRead(path)),
      digest,
      'Frozen input changed: ' + path,
    );
  const bodyBytes = await safeRead(
    folder + 'catalog-v2-basic-repair-1/character.glb',
  );
  const reference = JSON.parse(
    await safeRead(folder + 'exercise-pilot/native-weight-proof.json'),
  );
  const raw = bodyRaw(bodyBytes),
    gltf = await load(bodyBytes),
    mesh = gltf.scene.getObjectsByProperty('isSkinnedMesh', true)[0];
  assert.equal(mesh.geometry.attributes.position.count, 26939);
  assert.equal(reference.records.length, 26545);
  const lookup = nativeLookup(reference.records);
  assert.equal(lookup.size, 26545);
  const native = raw.positions.map((p) => {
    const w = lookup.get(p.join(','));
    assert(w);
    return w;
  });
  const fields = raw.positions.map((p, i) => coefficients(p, native[i]));
  const active = fields
    .map((f, i) => (f.torso > 0 || f.arm > 0 ? i : -1))
    .filter((i) => i >= 0);
  assert.equal(active.length, 1114);
  for (const i of active) {
    assert('chest' in native[i]);
    if (fields[i].arm) assert(fields[i].side + '_upper_arm' in native[i]);
  }
  const allEdges = meshEdges(mesh),
    affected = allEdges.filter(
      ({ pair: [a, b] }) =>
        fields[a].torso + fields[a].arm + fields[b].torso + fields[b].arm > 0,
    );
  assert.equal(affected.length, 3596);
  const vertices = [...new Set(affected.flatMap((e) => e.pair))],
    slot = new Map(vertices.map((v, i) => [v, i]));
  const edges = affected.map((e) => ({
    ...e,
    slots: e.pair.map((i) => slot.get(i)),
  }));
  const catalog = JSON.parse(
    await safeRead('packages/data/src/exercises.json'),
  );
  const byId = new Map(catalog.map((row) => [row.id, row]));
  assert.equal(Object.keys(contract.actualAssets).length, 72);
  // Verify ALL actual raw attributes and hashes before the first pose constraint.
  for (const [id, info] of Object.entries(contract.actualAssets)) {
    assert(byId.has(id));
    const bytes = await safeRead(info.path);
    assert.equal(sha(bytes), info.sha256, id + ' asset changed');
    assert.deepEqual(bodyRaw(bytes), raw, id + ' neutral/raw body changed');
  }
  let poly = [
    [0, 0],
    [maxStrength, 0],
    [maxStrength, maxStrength],
    [0, maxStrength],
  ];
  const stored = [],
    cuts = [],
    results = [];
  let constraints = 0,
    framesVisited = 0,
    maximumReserve = 0,
    maximumBaselineError = 0;
  let status = 'necessary-constraints-not-complete',
    solution = null;
  const start = performance.now();
  function frame(c, id, f) {
    affine(c);
    framesVisited++;
    for (let k = 0; k < vertices.length; k++) {
      maximumReserve = Math.max(maximumReserve, c.E[k]);
      const p = c.mesh
          .getVertexPosition(vertices[k], new Vector3())
          .applyMatrix4(c.mesh.matrixWorld),
        o = k * 3;
      const error = Math.hypot(
        p.x - c.A[o],
        p.y - c.A[o + 1],
        p.z - c.A[o + 2],
      );
      maximumBaselineError = Math.max(maximumBaselineError, error);
      assert(
        error <= c.E[k],
        JSON.stringify({
          id,
          frame: f,
          vertex: vertices[k],
          error,
          reserve: c.E[k],
        }),
      );
    }
    for (const e of edges) {
      constraints++;
      const [ia, ib] = e.slots,
        a = ia * 3,
        b = ib * 3;
      const q = {
        A: [0, 1, 2].map((k) => c.A[a + k] - c.A[b + k]),
        T: [0, 1, 2].map((k) => c.T[a + k] - c.T[b + k]),
        U: [0, 1, 2].map((k) => c.V[a + k] - c.V[b + k]),
        R: 6 * e.rest - c.E[ia] - c.E[ib],
        witness: {
          id,
          frame: f,
          time: f / 30,
          edge: e.pair,
          restMeters: e.rest,
          reserveMeters: c.E[ia] + c.E[ib],
        },
      };
      assert(q.R > 0);
      const next = constrainPolygon(poly, q);
      cuts.push(...next.cuts);
      if (next.stored) stored.push(q);
      poly = next.poly;
      if (!poly.length) {
        status = 'empty-stop-no-alternate-field';
        return false;
      }
    }
    return true;
  }
  for (const [id, info] of Object.entries(contract.actualAssets)) {
    const g = await load(await safeRead(info.path)),
      m = g.scene
        .getObjectsByProperty('isSkinnedMesh', true)
        .find((candidate) => candidate.skeleton.bones.length === 50);
    assert(m);
    const animation = byId.get(id).animation;
    const clip = g.animations.find((a) => a.name === animation.clip);
    assert(clip && clip.duration === 4, 'Original exact clip/duration');
    const mixer = new AnimationMixer(g.scene),
      action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const c = makeContext(g, m, vertices, native, fields),
      before = constraints;
    let visited = 0;
    try {
      for (let f = 0; f <= 120; f++) {
        action.paused = false;
        action.enabled = true;
        mixer.setTime(f / 30);
        g.scene.updateMatrixWorld(true);
        visited++;
        if (!frame(c, id, f)) break;
      }
    } finally {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    }
    results.push({
      id,
      kind: 'actual',
      frames: visited,
      constraints: constraints - before,
    });
    console.log(
      JSON.stringify({
        id,
        visited,
        polygonVertices: poly.length,
        stored: stored.length,
      }),
    );
    if (!poly.length) break;
  }
  if (poly.length)
    for (const id of contract.pendingIds) {
      assert(!contract.actualAssets[id] && byId.has(id));
      const v = await virtualRetarget(id),
        c = makeContext(v.actual, v.mesh, vertices, native, fields),
        before = constraints;
      let visited = 0;
      try {
        for (let f = 0; f <= 120; f++) {
          v.sample(f / 30);
          visited++;
          if (!frame(c, id, f)) break;
        }
      } finally {
        v.close();
      }
      results.push({
        id,
        kind: 'original-source-virtual',
        frames: visited,
        constraints: constraints - before,
      });
      console.log(
        JSON.stringify({
          id,
          visited,
          polygonVertices: poly.length,
          stored: stored.length,
        }),
      );
      if (!poly.length) break;
    }
  if (poly.length) {
    solution = solveStored(poly, stored);
    cuts.push(...solution.cuts);
    poly = solution.poly;
    status =
      solution.status === 'empty'
        ? 'empty-stop-no-alternate-field'
        : solution.status;
  }
  // Independently replay the necessary planes from the original parameter square.
  let replay = [
    [0, 0],
    [maxStrength, 0],
    [maxStrength, maxStrength],
    [0, maxStrength],
  ];
  for (const cut of cuts) {
    assert.deepEqual(tangent(cut.constraint, cut.at), cut);
    replay = clipPlane(replay, cut.a, cut.b, cut.c);
  }
  assert.deepEqual(replay, poly);
  return {
    schema: 'kimorel.shoulder-regions-edge-feasibility/v1',
    status,
    contractSha256: sha(contractBytes),
    parameterPolygon: poly,
    cuts,
    mathematicalWitness: solution?.point ?? null,
    candidateSelected: false,
    bodyWritten: false,
    physicalConstraintsTested: false,
    activeVertices: active.length,
    affectedEligibleEdges: affected.length,
    endpointVertices: vertices.length,
    actualHashesAndRawBodiesVerified: 72,
    framesVisited,
    constraints,
    fullExpectedConstraints: 75 * 121 * affected.length,
    maximumVertexReserveMeters: maximumReserve,
    maximumBaselineModelErrorMeters: maximumBaselineError,
    elapsedSeconds: (performance.now() - start) / 1000,
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.equal(
    process.argv.length,
    2,
    'No alternate domain/selection/output arguments',
  );
  const report = await runFeasibility();
  await writeFile(outputFile, JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
  });
  console.log(
    JSON.stringify({
      status: report.status,
      framesVisited: report.framesVisited,
      constraints: report.constraints,
      mathematicalWitness: report.mathematicalWitness,
      elapsedSeconds: report.elapsedSeconds,
    }),
  );
}
