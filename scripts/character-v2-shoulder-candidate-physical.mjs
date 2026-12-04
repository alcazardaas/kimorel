/** Necessary physical rejection gate for one in-memory candidate. Never asset acceptance. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  candidateReference,
  patchCandidate,
  sha,
  candidateFolder,
} from './character-v2-shoulder-candidate.mjs';
import { bodyRaw } from './character-v2-shoulder-regions-feasibility.mjs';
import {
  meshEdges,
  virtualRetarget,
} from './character-v2-virtual-retarget.mjs';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
export const physicalFile = candidateFolder + 'necessary-physical.json';
const meshOf = (g) =>
  g.scene
    .getObjectsByProperty('isSkinnedMesh', true)
    .find((m) => m.skeleton.bones.length === 50);

/** Independent bulk CPU LBS; matrix/bind/morph order follows installed Three. */
export function skinPositions(mesh, weights) {
  const geo = mesh.geometry,
    positions = geo.attributes.position.array,
    joints = geo.attributes.skinIndex.array;
  assert.equal(positions.length, 26939 * 3);
  assert.equal(weights.length, 26939 * 4);
  const matrices = mesh.skeleton.bones.map(
    (b, i) =>
      new Matrix4().multiplyMatrices(
        b.matrixWorld,
        mesh.skeleton.boneInverses[i],
      ).elements,
  );
  const B = mesh.bindMatrix.elements,
    I = mesh.bindMatrixInverse.elements,
    W = mesh.matrixWorld.elements;
  const morphs = geo.morphAttributes.position ?? [],
    amounts = mesh.morphTargetInfluences ?? [];
  const out = new Float64Array(positions.length);
  for (let i = 0; i < 26939; i++) {
    const o = i * 3;
    let x = positions[o],
      y = positions[o + 1],
      z = positions[o + 2];
    for (let k = 0; k < morphs.length; k++)
      if (amounts[k]) {
        const a = morphs[k].array,
          t = amounts[k];
        x += t * (geo.morphTargetsRelative ? a[o] : a[o] - positions[o]);
        y +=
          t *
          (geo.morphTargetsRelative ? a[o + 1] : a[o + 1] - positions[o + 1]);
        z +=
          t *
          (geo.morphTargetsRelative ? a[o + 2] : a[o + 2] - positions[o + 2]);
      }
    const bx = B[0] * x + B[4] * y + B[8] * z + B[12],
      by = B[1] * x + B[5] * y + B[9] * z + B[13],
      bz = B[2] * x + B[6] * y + B[10] * z + B[14];
    let sx = 0,
      sy = 0,
      sz = 0;
    for (let slot = 0; slot < 4; slot++) {
      const w = weights[i * 4 + slot];
      if (!w) continue;
      const m = matrices[joints[i * 4 + slot]];
      sx += w * (m[0] * bx + m[4] * by + m[8] * bz + m[12]);
      sy += w * (m[1] * bx + m[5] * by + m[9] * bz + m[13]);
      sz += w * (m[2] * bx + m[6] * by + m[10] * bz + m[14]);
    }
    const ix = I[0] * sx + I[4] * sy + I[8] * sz + I[12],
      iy = I[1] * sx + I[5] * sy + I[9] * sz + I[13],
      iz = I[2] * sx + I[6] * sy + I[10] * sz + I[14];
    out[o] = W[0] * ix + W[4] * iy + W[8] * iz + W[12];
    out[o + 1] = W[1] * ix + W[5] * iy + W[9] * iz + W[13];
    out[o + 2] = W[2] * ix + W[6] * iy + W[10] * iz + W[14];
  }
  return out;
}
export function surfaceMetrics(points, edges) {
  let minY = Infinity,
    vertex = -1,
    maxSquared = 0,
    worst = null;
  for (let i = 0; i < 26939; i++) {
    const y = points[i * 3 + 1];
    assert(Number.isFinite(y));
    assert(
      Number.isFinite(points[i * 3]) && Number.isFinite(points[i * 3 + 2]),
    );
    if (y < minY) {
      minY = y;
      vertex = i;
    }
  }
  for (const e of edges) {
    const [a, b] = e.pair,
      ia = a * 3,
      ib = b * 3;
    const x = points[ia] - points[ib],
      y = points[ia + 1] - points[ib + 1],
      z = points[ia + 2] - points[ib + 2];
    const r = (x * x + y * y + z * z) / (e.rest * e.rest);
    if (r > maxSquared) {
      maxSquared = r;
      worst = e.pair;
    }
  }
  return {
    minimumSkinY: minY,
    minimumVertex: vertex,
    maximumEdgeRatio: Math.sqrt(maxSquared),
    worstEdge: worst,
  };
}
function classify(baseline, candidate) {
  const failures = [];
  for (const [gate, baselinePass, candidatePass] of [
    [
      'all-skin-floor-8mm',
      baseline.minimumSkinY >= -0.008,
      candidate.minimumSkinY >= -0.008,
    ],
    [
      'all-eligible-edges-6x',
      baseline.maximumEdgeRatio <= 6,
      candidate.maximumEdgeRatio <= 6,
    ],
  ])
    if (!candidatePass)
      failures.push({
        gate,
        causality: baselinePass
          ? 'candidate-new-failure'
          : 'preexisting-baseline-failure',
      });
  return failures;
}
export { classify };
export async function runNecessaryPhysical({ onProgress = () => {} } = {}) {
  const start = performance.now(),
    reference = await candidateReference();
  const catalog = JSON.parse(
      await readFile('packages/data/src/exercises.json'),
    ),
    byId = new Map(catalog.map((r) => [r.id, r]));
  const neutral = await load(reference.bytes),
    candidateNeutral = meshOf(neutral),
    expected = new Float32Array(
      candidateNeutral.geometry.attributes.skinWeight.array,
    );
  const edges = meshEdges(candidateNeutral);
  assert.equal(edges.length, 78222);
  const results = [];
  let maxCpuError = 0;
  for (const id of [
    ...Object.keys(reference.contract.actualAssets),
    ...reference.contract.pendingIds,
  ]) {
    const asset = reference.contract.actualAssets[id],
      isActual = !!asset;
    let g, m, sample, close;
    if (isActual) {
      const bytes = await readFile(asset.path);
      assert.equal(sha(bytes), asset.sha256, id + ' actual hash changed');
      assert.deepEqual(
        bodyRaw(bytes),
        reference.raw,
        id + ' raw baseline changed',
      );
      g = await load(bytes);
      m = meshOf(g);
      assert(m);
      const clip = g.animations.find(
        (a) => a.name === byId.get(id).animation.clip,
      );
      assert(clip && clip.duration === 4);
      const mixer = new AnimationMixer(g.scene),
        action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      sample = (t) => {
        action.paused = false;
        action.enabled = true;
        mixer.setTime(t);
        g.scene.updateMatrixWorld(true);
      };
      close = () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(g.scene);
      };
      const patched = patchCandidate(
          bytes,
          reference.native,
          reference.selection.strengths,
        ),
        check = await load(patched.bytes),
        other = meshOf(check);
      assert.deepEqual(
        other.geometry.attributes.skinWeight.array,
        expected,
        id + ' candidate loader weights changed',
      );
      assert.deepEqual(
        other.geometry.attributes.skinIndex.array,
        m.geometry.attributes.skinIndex.array,
      );
    } else {
      const v = await virtualRetarget(id);
      g = v.actual;
      m = v.mesh;
      sample = v.sample;
      close = v.close;
    }
    const baselineWeights = new Float32Array(
        m.geometry.attributes.skinWeight.array,
      ),
      row = {
        id,
        trajectory: isActual ? 'actual' : 'original-source-virtual',
        frames: 0,
        baseline: { minimumSkinY: Infinity, maximumEdgeRatio: 0 },
        candidate: { minimumSkinY: Infinity, maximumEdgeRatio: 0 },
        failures: [],
      };
    try {
      for (let f = 0; f <= 120; f++) {
        sample(f / 30);
        const baseline = skinPositions(m, baselineWeights),
          candidate = skinPositions(m, expected),
          b = surfaceMetrics(baseline, edges),
          c = surfaceMetrics(candidate, edges);
        // Independent installed Three replay at extrema and fixed skin references.
        for (const [weights, points, metrics] of [
          [baselineWeights, baseline, b],
          [expected, candidate, c],
        ]) {
          m.geometry.attributes.skinWeight.array.set(weights);
          for (const i of new Set([
            0,
            13071,
            13096,
            12264,
            13095,
            11399,
            11960,
            metrics.minimumVertex,
            ...metrics.worstEdge,
          ])) {
            const p = m
                .getVertexPosition(i, new Vector3())
                .applyMatrix4(m.matrixWorld),
              o = i * 3;
            const error = Math.hypot(
              p.x - points[o],
              p.y - points[o + 1],
              p.z - points[o + 2],
            );
            maxCpuError = Math.max(maxCpuError, error);
            assert(error < 2e-12, 'Bulk CPU LBS differs from installed Three');
          }
          // Confirm decisive predicates using installed CPU operations, no tolerance widening.
          const p = m
            .getVertexPosition(metrics.minimumVertex, new Vector3())
            .applyMatrix4(m.matrixWorld);
          assert.equal(p.y >= -0.008, metrics.minimumSkinY >= -0.008);
          const [a, z] = metrics.worstEdge,
            e = edges.find((e) => e.pair[0] === a && e.pair[1] === z);
          const length = m
            .getVertexPosition(a, new Vector3())
            .applyMatrix4(m.matrixWorld)
            .distanceTo(
              m.getVertexPosition(z, new Vector3()).applyMatrix4(m.matrixWorld),
            );
          assert.equal(length / e.rest <= 6, metrics.maximumEdgeRatio <= 6);
        }
        m.geometry.attributes.skinWeight.array.set(baselineWeights);
        for (const [name, value] of [
          ['baseline', b],
          ['candidate', c],
        ]) {
          if (value.minimumSkinY < row[name].minimumSkinY)
            Object.assign(row[name], {
              minimumSkinY: value.minimumSkinY,
              minimumVertex: value.minimumVertex,
              floorFrame: f,
            });
          if (value.maximumEdgeRatio > row[name].maximumEdgeRatio)
            Object.assign(row[name], {
              maximumEdgeRatio: value.maximumEdgeRatio,
              worstEdge: value.worstEdge,
              edgeFrame: f,
            });
        }
        row.frames++;
      }
      row.failures = classify(row.baseline, row.candidate);
      row.status = row.failures.some(
        (x) => x.causality === 'candidate-new-failure',
      )
        ? 'rejected-candidate-new-necessary-physical-failure'
        : row.failures.length
          ? 'preexisting-pending-case-necessary-failure'
          : 'passed-necessary-physical-only';
      results.push(row);
      onProgress(row);
    } finally {
      m.geometry.attributes.skinWeight.array.set(baselineWeights);
      close();
    }
  }
  const candidateFailures = results.filter(
    (r) => r.status === 'rejected-candidate-new-necessary-physical-failure',
  );
  return {
    schema: 'kimorel.shoulder-candidate-necessary-physical/v1',
    status: candidateFailures.length
      ? 'rejected-no-native-no-alternate-candidate'
      : 'necessary-only-passed-phase-specific-predicates-pending',
    selectionSha256: sha(await readFile(candidateFolder + 'selection.json')),
    candidateCount: 1,
    bodyWritten: false,
    nativeExported: false,
    fullPhysicalAcceptance: false,
    frames: results.reduce((n, r) => n + r.frames, 0),
    eligibleEdgesPerFrame: edges.length,
    maximumIndependentCpuErrorMeters: maxCpuError,
    candidateNewFailureIds: candidateFailures.map((r) => r.id),
    results,
    elapsedSeconds: (performance.now() - start) / 1000,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.deepEqual(process.argv.slice(2), ['--write']);
  const report = await runNecessaryPhysical({
    onProgress: (r) => console.log(JSON.stringify(r)),
  });
  await writeFile(physicalFile, JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
  });
  console.log(
    JSON.stringify({
      status: report.status,
      frames: report.frames,
      failures: report.candidateNewFailureIds,
    }),
  );
}
