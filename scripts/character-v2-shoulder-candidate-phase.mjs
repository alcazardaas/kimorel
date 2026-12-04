/** Explicit candidate reference adapter over unchanged original physical measurement functions. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  candidateReference,
  patchCandidate,
  sha,
  candidateFolder,
} from './character-v2-shoulder-candidate.mjs';
import { skinPositions } from './character-v2-shoulder-candidate-physical.mjs';
import { measureSupport } from './character-v2-support-preflight.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
import {
  measureShared,
  sharedVirtual,
} from './character-v2-shared-preflight.mjs';
import { loadedVirtual } from './character-v2-loaded-virtual.mjs';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { measureFinalSupport } from './character-v2-final-support-preflight.mjs';
import { measureSupportedLoad } from './character-v2-supported-loads-preflight.mjs';
import { measureLoaded } from './character-v2-loaded-preflight.mjs';
import { measureBand, bandVirtual } from './character-v2-band-preflight.mjs';
import { attachmentPreflight } from './character-v2-band-attachments-preflight.mjs';
import { validateActualLoadVolumes } from './character-v2-standing-loads-physical-qa.mjs';
import { validateRigidProps } from './character-v2-rigid-props-qa.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
import { measureCandidateFloor } from './character-v2-shoulder-candidate-floor.mjs';
import { measureCandidateAnatomical } from './character-v2-shoulder-candidate-anatomical.mjs';
import { measureCandidateStanding } from './character-v2-shoulder-candidate-standing.mjs';
import { validateRetargetExercise } from './character-v2-shoulder-candidate-core.mjs';
import { rotateArm } from './character-v2-load-stance.mjs';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const meshOf = (g) =>
  g.scene
    .getObjectsByProperty('isSkinnedMesh', true)
    .find((m) => m.skeleton.bones.length === 50);
export const phaseFile = candidateFolder + 'phase-physical-2.json';
const points = (array) =>
  Array.from(
    { length: 26939 },
    (_, i) => new Vector3(array[i * 3], array[i * 3 + 1], array[i * 3 + 2]),
  );
function clock(g, clip) {
  const mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(clip).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  return {
    sample(t) {
      a.enabled = true;
      a.paused = false;
      mixer.setTime(t);
      g.scene.updateMatrixWorld(true);
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    },
  };
}
export async function actualCandidateWrapper(
  id,
  ref,
  { baseline = false } = {},
) {
  const info = ref.contract.actualAssets[id];
  assert(info);
  const bytes = await readFile(info.path);
  assert.equal(sha(bytes), info.sha256);
  const patched = patchCandidate(bytes, ref.native, ref.selection.strengths),
    candidate = await load(patched.bytes),
    weights = meshOf(candidate).geometry.attributes.skinWeight.array;
  const actual = await load(bytes),
    mesh = meshOf(actual),
    catalog = JSON.parse(await readFile('packages/data/src/exercises.json')),
    row = catalog.find((r) => r.id === id);
  const clip = actual.animations.find((a) => a.name === row.animation.clip);
  assert(clip && clip.duration === 4);
  const actualClock = clock(actual, clip),
    isBand = !!profiles[id].elasticBand;
  const virtual = isBand ? await bandVirtual(id) : null;
  const source =
    virtual?.source ??
    (await load(await readFile('assets/' + row.animation.file)));
  const sourceClock = virtual
    ? null
    : clock(
        source,
        source.animations.find((a) => a.name === row.animation.clip),
      );
  const folder = info.path.slice(0, info.path.lastIndexOf('/') + 1),
    manifest = JSON.parse(await readFile(folder + 'manifest.json')),
    correction = manifest.contactCorrections?.[id] ?? {};
  const sourceBones = source.scene.getObjectsByProperty('isBone', true);
  let sampled = null;
  const originalWeights = new Float32Array(
    mesh.geometry.attributes.skinWeight.array,
  );
  let frameCount = 0;
  return {
    actual,
    source,
    mesh,
    actualExport: true,
    rootY: correction.rootY ?? 0,
    bytes: patched.bytes,
    correction,
    folder,
    sample(t) {
      if (sampled)
        for (let i = 0; i < sourceBones.length; i++) {
          sourceBones[i].position.copy(sampled[i][0]);
          sourceBones[i].quaternion.copy(sampled[i][1]);
          sourceBones[i].scale.copy(sampled[i][2]);
        }
      if (virtual) virtual.sample(t);
      else sourceClock.sample(t);
      sampled = sourceBones.map((b) => [
        b.position.clone(),
        b.quaternion.clone(),
        b.scale.clone(),
      ]);
      if (correction.outwardWorldZRadians !== undefined)
        for (const side of ['left', 'right'])
          rotateArm(source.scene, side, correction.outwardWorldZRadians);
      actualClock.sample(t);
      mesh.skeleton.update();
      // Selectors stay fixed on current neutral baseline weights. Only the sampled surface changes.
      assert.deepEqual(
        mesh.geometry.attributes.skinWeight.array,
        originalWeights,
      );
      frameCount++;
      return points(skinPositions(mesh, baseline ? originalWeights : weights));
    },
    get frames() {
      return frameCount;
    },
    close() {
      actualClock.close();
      virtual?.close();
      sourceClock?.close();
    },
  };
}
export function familyOf(path) {
  return path.split('/').at(-2);
}
export async function measureActualPhase(id, ref, { baseline = false } = {}) {
  const v = await actualCandidateWrapper(id, ref, { baseline }),
    family = familyOf(ref.contract.actualAssets[id].path);
  const invoke = async (fn) => {
    const r = await fn();
    return { ...r, frames: v.frames };
  };
  try {
    if (family === 'catalog-v2-basic-repair-1' && id !== 'forearm-plank') {
      const bytes = baseline
        ? await readFile(ref.contract.actualAssets[id].path)
        : v.bytes;
      v.close();
      if (baseline)
        return { status: 'baseline-existing-proof', frames: 121, failures: [] };
      const r = await validateRetargetExercise(id, bytes, {
        referenceBytes: ref.bytes,
      });
      return { ...r, frames: r.samples, failures: [] };
    }
    if (id === 'forearm-plank' || id === 'supine-serratus-punch')
      return await invoke(() => measureCandidateAnatomical(id, v));
    if (
      [
        'catalog-v2-basic-standing-1',
        'catalog-v2-standing-articulation-1',
      ].includes(family)
    )
      return await invoke(() => measureCandidateStanding(id, v));
    if (family === 'catalog-v2-floor-root-1')
      return await invoke(() => measureCandidateFloor(id, v));
    if (
      [
        'catalog-v2-support-mobility-1',
        'catalog-v2-support-roots-1',
        'catalog-v2-support-coupled-1',
      ].includes(family)
    ) {
      const original = v.sample;
      v.sample = (t) => {
        const p = original(t);
        validateRigidProps(v.actual.scene, profiles[id]);
        return p;
      };
      return await invoke(() =>
        family === 'catalog-v2-support-mobility-1'
          ? measureSupport(id, v)
          : measureSupportRoot(id, v),
      );
    }
    if (
      ['catalog-v2-standing-loads-1', 'catalog-v2-load-stance-1'].includes(
        family,
      )
    ) {
      const volumes = await validateActualLoadVolumes(
        id,
        baseline ? await readFile(ref.contract.actualAssets[id].path) : v.bytes,
      );
      const r = await invoke(() => measureLoaded(id, v));
      return { ...r, actualVolumes: volumes };
    }
    if (family === 'catalog-v2-shared-loads-1')
      return await invoke(() => measureShared(id, v, { rootY: v.rootY }));
    if (family === 'catalog-v2-final-supports-1')
      return await invoke(() => measureFinalSupport(id, v, { rootY: v.rootY }));
    if (family === 'catalog-v2-supported-loads-1')
      return await invoke(() => measureSupportedLoad(id, v));
    if (family === 'catalog-v2-bands-2')
      return await invoke(() => measureBand(id, v, { rootY: v.rootY }));
    if (family === 'catalog-v2-band-attachments-2')
      return await invoke(() =>
        attachmentPreflight(id, { rootY: v.rootY, virtual: v, physical: true }),
      );
    throw new Error('Unmapped physical family ' + family);
  } finally {
    v.close();
  }
}
export async function measurePendingPhase(id, ref, { baseline = false } = {}) {
  assert(ref.contract.pendingIds.includes(id));
  const v = await (id === 'dumbbell-pullover'
    ? loadedVirtual(id)
    : id === 'barbell-overhead-press'
      ? sharedVirtual(id)
      : virtualRetarget(id));
  const sample = v.sample,
    parsed = await load(ref.bytes),
    weights = meshOf(parsed).geometry.attributes.skinWeight.array;
  let frames = 0;
  v.sample = (t) => {
    sample(t);
    frames++;
    return points(
      skinPositions(
        v.mesh,
        baseline ? v.mesh.geometry.attributes.skinWeight.array : weights,
      ),
    );
  };
  const result =
    id === 'dumbbell-pullover'
      ? await measureSupportedLoad(id, v)
      : id === 'barbell-overhead-press'
        ? await measureShared(id, v)
        : await measureCandidateFloor(id, v);
  return { ...result, frames };
}
export async function runPhasePhysical({
  ids = null,
  onProgress = () => {},
} = {}) {
  const ref = await candidateReference(),
    selected = ids ?? [
      ...Object.keys(ref.contract.actualAssets),
      ...ref.contract.pendingIds,
    ],
    results = [],
    start = performance.now();
  for (const id of selected) {
    assert(
      ref.contract.actualAssets[id] || ref.contract.pendingIds.includes(id),
    );
    const pending = ref.contract.pendingIds.includes(id),
      measure = pending ? measurePendingPhase : measureActualPhase;
    let candidate,
      error = null;
    try {
      candidate = await measure(id, ref);
    } catch (e) {
      error = e.message;
    }
    const failures = candidate?.failures ?? (error ? [error] : []),
      row = {
        id,
        family: pending
          ? 'pending-original-source-virtual'
          : familyOf(ref.contract.actualAssets[id].path),
        candidate: candidate ?? null,
        failures,
      };
    if (failures.length) {
      try {
        const baseline = await measure(id, ref, { baseline: true });
        row.baseline = baseline;
        row.causality = (baseline.failures ?? []).length
          ? pending
            ? 'preexisting-pending-case-failure'
            : 'baseline-adapter-or-preexisting-failure'
          : 'candidate-new-failure';
      } catch (e) {
        row.baselineError = e.message;
        row.causality = 'baseline-adapter-or-preexisting-failure';
      }
    } else row.causality = 'no-failure';
    results.push(row);
    onProgress(row);
  }
  return {
    schema: 'kimorel.shoulder-candidate-phase-physical/v1',
    status: results.some((r) => r.causality === 'candidate-new-failure')
      ? 'rejected-one-candidate-no-native'
      : results.some(
            (r) => r.causality === 'baseline-adapter-or-preexisting-failure',
          )
        ? 'incomplete-baseline-adapter-needs-correction'
        : 'all72-phase-physical-pass-pending-case-results-separated-no-native',
    candidateCount: 1,
    bodyWritten: false,
    nativeExported: false,
    fullPhysicalAcceptance: false,
    scopedEngineeringCount: 72,
    selectedIds: selected,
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
  assert(process.argv[2] === '--write');
  const ids = process.argv.slice(3);
  const report = await runPhasePhysical({
    ids: ids.length ? ids : null,
    onProgress: (r) => console.log(JSON.stringify(r)),
  });
  await writeFile(
    ids.length ? candidateFolder + 'phase-probe.json' : phaseFile,
    JSON.stringify(report, null, 2) + '\n',
    { flag: 'wx' },
  );
  console.log(
    JSON.stringify({ status: report.status, ids: report.selectedIds.length }),
  );
}
