/** Whole-mesh root feasibility and phase-aware floor contacts; no body repair or tolerance search. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import {
  repairFolder,
  validateRepairBody,
} from './character-v2-basic-repair-qa.mjs';
import {
  assertRawNamedSkin,
  virtualReferenceSkin,
} from './character-v2-basic-surfaces-qa.mjs';
import {
  floorIds,
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';
export const floorFolder = 'pipeline/character-v2/catalog-v2-floor-root-1/';
const sha = (b) => createHash('sha256').update(b).digest('hex');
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
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
const shiftSource = (rootY) => (g, bones) => {
  const pelvis = bones.get('pelvis'),
    previous = pelvis.position.clone();
  pelvis.position.y += rootY;
  g.scene.updateMatrixWorld(true);
  body(g).skeleton.update();
  return () => {
    pelvis.position.copy(previous);
    g.scene.updateMatrixWorld(true);
    body(g).skeleton.update();
  };
};
export async function measureFloor(id, bytes, { rootY = 0 } = {}) {
  const contract = contractFor(id, profiles[id]),
    referenceBytes = await readFile(repairFolder + 'character.glb');
  assertRawNamedSkin(bytes, referenceBytes);
  const actual = await load(bytes),
    m = body(actual),
    neutral = body(await load(referenceBytes)),
    patches = anatomicalPatches(neutral, contract),
    bones = new Map(m.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(actual.animations.length, 1);
  assert.equal(actual.animations[0].name, profiles[id].clip ?? 'rep');
  const mixer = new AnimationMixer(actual.scene),
    action = mixer.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const ruleSamples = contract.rules.map(() => []),
    phaseAnchors = new Map(),
    articulationBase = new Map(),
    articulationMax = {};
  let minY = Infinity,
    maxPinnedPlanarDrift = 0,
    maxPairedBoneError = 0,
    maxSlidingBoneError = 0,
    maxSlidingSkinError = 0;
  const slideBase = new Map();
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const time = frame / 30,
        phase = frame / 120;
      action.paused = false;
      action.enabled = true;
      mixer.setTime(time);
      actual.scene.updateMatrixWorld(true);
      m.skeleton.update();
      const points = Array.from({ length: 26939 }, (_, i) =>
        m.getVertexPosition(i, new Vector3()).applyMatrix4(m.matrixWorld),
      );
      minY = Math.min(minY, ...points.map((p) => p.y));
      contract.rules.forEach((rule, index) => {
        if (phase < rule.from || phase > rule.to) return;
        const ii = patches[rule.patch],
          low = Math.min(...ii.map((i) => points[i].y));
        ruleSamples[index].push(low);
        if (
          /^(sole|sideFoot|palm|patella|forearm):/.test(rule.patch) &&
          !rule.sliding
        ) {
          const center = ii
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / ii.length);
          if (!phaseAnchors.has(index)) phaseAnchors.set(index, center);
          const start = phaseAnchors.get(index);
          maxPinnedPlanarDrift = Math.max(
            maxPinnedPlanarDrift,
            Math.hypot(center.x - start.x, center.z - start.z),
          );
        }
      });
      for (const pair of contract.paired)
        maxPairedBoneError = Math.max(
          maxPairedBoneError,
          bones
            .get(pair.b)
            .getWorldPosition(new Vector3())
            .sub(bones.get(pair.a).getWorldPosition(new Vector3()))
            .distanceTo(new Vector3(...pair.offset)),
        );
      for (const slide of contract.sliding) {
        const position = bones.get(slide.bone).getWorldPosition(new Vector3()),
          amount = (1 - Math.cos(2 * Math.PI * phase)) / 2,
          expected = new Vector3(...slide.from)
            .lerp(new Vector3(...slide.to), amount)
            .add(new Vector3(0, -0.008360867388546467 + rootY, 0));
        maxSlidingBoneError = Math.max(
          maxSlidingBoneError,
          position.distanceTo(expected),
        );
        const patch = contract.rules.find(
            (r) => r.sliding && r.bone === slide.bone,
          ).patch,
          ii = patches[patch],
          center = ii
            .reduce((sum, i) => sum.add(points[i]), new Vector3())
            .multiplyScalar(1 / ii.length);
        if (frame === 0) slideBase.set(slide.bone, { center, expected });
        const start = slideBase.get(slide.bone),
          actualDelta = center.clone().sub(start.center),
          wantedDelta = expected.clone().sub(start.expected);
        maxSlidingSkinError = Math.max(
          maxSlidingSkinError,
          actualDelta.distanceTo(wantedDelta),
        );
      }
      for (const a of contract.articulations) {
        const q = bones.get(a.bone).quaternion.clone();
        if (frame === 0) articulationBase.set(a.bone, q);
        articulationMax[a.bone] = Math.max(
          articulationMax[a.bone] ?? 0,
          2 *
            Math.acos(
              Math.min(1, Math.abs(q.dot(articulationBase.get(a.bone)))),
            ),
        );
      }
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(actual.scene);
  }
  let lower = -0.08,
    upper = 0.08;
  const failures = [];
  lower = Math.max(lower, -0.008 - minY);
  const supports = contract.rules.map((rule, index) => {
    const values = ruleSamples[index];
    assert(values.length > 0, 'No samples in declared support phase');
    const lo = Math.min(...values),
      hi = Math.max(...values);
    lower = Math.max(lower, -0.008 - lo);
    upper = Math.min(upper, 0.008 - hi);
    if (hi - lo >= 0.008) failures.push(rule.patch + ' vertical contact drift');
    return {
      ...rule,
      vertices: patches[rule.patch].length,
      samples: values.length,
      minimumY: lo,
      maximumY: hi,
      driftMeters: hi - lo,
    };
  });
  if (maxPinnedPlanarDrift >= 0.008)
    failures.push('Pinned anatomical patch planar drift');
  if (contract.paired.length)
    failures.push('Paired actual surface-to-surface contact proof pending');
  if (maxPairedBoneError > 0.005)
    failures.push('Paired source support separation');
  if (maxSlidingBoneError > 0.005 || maxSlidingSkinError > 0.007)
    failures.push('Source sliding contact trajectory');
  for (const a of contract.articulations)
    if (
      articulationMax[a.bone] < a.minRadians ||
      articulationMax[a.bone] > (a.maxRadians ?? Infinity)
    )
      failures.push('Source articulation ' + a.bone);
  if (lower > upper)
    failures.push('No constant-root whole-skin/support feasibility interval');
  const additionalRootY =
    lower <= upper
      ? lower <= 0 && upper >= 0
        ? 0
        : (lower + upper) / 2
      : null;
  return {
    id,
    family: contract.family,
    supports,
    minimumSkinY: minY,
    rootInterval: { lower, upper, rootY: additionalRootY, budgetMeters: 0.08 },
    maximumPinnedPlanarDriftMeters: maxPinnedPlanarDrift,
    maximumPairedBoneErrorMeters: maxPairedBoneError,
    maximumSlidingBoneErrorMeters: maxSlidingBoneError,
    maximumSlidingSkinErrorMeters: maxSlidingSkinError,
    articulations: articulationMax,
    elevatedPairedBones: contract.elevatedPairedBones,
    failures,
  };
}
export async function preflightFloor() {
  await validateRepairBody();
  const input = JSON.parse(
      await readFile(
        'pipeline/character-v2/catalog-v2-basic-1/manifest.json',
        'utf8',
      ),
    ),
    results = [];
  for (const id of floorIds) {
    try {
      const old = await readFile(
        'pipeline/character-v2/catalog-v2-basic-1/' + id + '.glb',
      );
      assert.equal(sha(old), input.exercises[id].sha256);
      const bytes = await virtualReferenceSkin(old),
        measurement = await measureFloor(id, bytes);
      let core = null;
      try {
        core = await validateRetargetExercise(id, bytes, {
          referenceBytes: await readFile(repairFolder + 'character.glb'),
          clip: profiles[id].clip ?? 'rep',
          kind: profiles[id].kind ?? 'repetition',
          profile: {},
        });
      } catch (error) {
        measurement.failures.push(
          'Core retarget/deformation: ' + error.message,
        );
      }
      results.push({
        ...measurement,
        status: measurement.failures.length
          ? 'pending-infeasible-uniform-root'
          : 'preflight-ready-not-exported',
        core,
      });
    } catch (error) {
      results.push({
        id,
        status: 'pending-contract-or-input',
        error: error.message,
      });
    }
  }
  return {
    schema: 'kimorel.floor-root-plan/v1',
    bodySha256: sha(await readFile(repairFolder + 'character.glb')),
    profilesSha256: sha(
      await readFile('pipeline/character/motion-profiles.json'),
    ),
    contractsSha256: sha(
      await readFile('scripts/character-v2-floor-contracts.mjs'),
    ),
    qaSourceSha256: sha(
      await readFile('scripts/character-v2-floor-surfaces-qa.mjs'),
    ),
    results,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
export async function validateFloorExercise(id, bytes, rootY) {
  assert(Number.isFinite(rootY) && Math.abs(rootY) <= 0.08);
  const measurement = await measureFloor(id, bytes, { rootY });
  assert(
    measurement.failures.length === 0,
    'Floor surface gates: ' + JSON.stringify(measurement),
  );
  assert(measurement.minimumSkinY >= -0.008);
  for (const r of measurement.supports)
    assert(r.minimumY >= -0.008 && r.maximumY <= 0.008);
  const core = await validateRetargetExercise(id, bytes, {
    referenceBytes: await readFile(repairFolder + 'character.glb'),
    clip: profiles[id].clip ?? 'rep',
    kind: profiles[id].kind ?? 'repetition',
    profile: {},
    sourceAdjust: shiftSource(rootY),
  });
  return { ...measurement, contactCorrection: { rootY }, core };
}
export async function validateFloorBinding() {
  const manifest = JSON.parse(
    await readFile(floorFolder + 'manifest.json', 'utf8'),
  );
  const planBytes = await readFile(
      'pipeline/character-v2/floor-root-plan.json',
    ),
    plan = JSON.parse(planBytes);
  assert.equal(manifest.schema, 'kimorel.floor-root/v1');
  assert.equal(sha(planBytes), manifest.planSha256);
  assert.equal(plan.schema, 'kimorel.floor-root-plan/v1');
  assert.deepEqual(plan.results.map((r) => r.id).sort(), [...floorIds].sort());
  const selected = plan.results.filter(
    (r) => r.status === 'preflight-ready-not-exported',
  );
  assert.deepEqual(
    Object.keys(manifest.exercises).sort(),
    selected.map((r) => r.id).sort(),
  );
  assert.deepEqual(
    manifest.inventory.map((r) => r.id).sort(),
    [...floorIds].sort(),
  );
  for (const [id, correction] of Object.entries(manifest.contactCorrections))
    assert.deepEqual(correction, {
      rootY: selected.find((r) => r.id === id).rootInterval.rootY,
    });
  for (const [name, expected] of Object.entries({
    'source.blend':
      '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
    'character.glb':
      '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
    'native-weight-proof.json':
      '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
  })) {
    assert.equal(manifest.inputBody[name], expected);
    assert.equal(sha(await readFile(repairFolder + name)), expected);
    assert.deepEqual(
      await readFile(floorFolder + name),
      await readFile(repairFolder + name),
    );
  }
  for (const [path, key] of [
    ['pipeline/character-v2/build_floor_roots.py', 'sourceSha256'],
    ['pipeline/character-v2/floor_roots.py', 'rootSha256'],
    ['scripts/character-v2-floor-contracts.mjs', 'contractsSha256'],
    ['scripts/character-v2-floor-surfaces-qa.mjs', 'qaSourceSha256'],
    ['pipeline/character/motion-profiles.json', 'profilesSha256'],
    ['pipeline/character-v2/build_catalog.py', 'actionSourceSha256'],
    ['pipeline/character-v2/catalog_motion.py', 'adapterSha256'],
  ])
    assert.equal(sha(await readFile(path)), manifest[key]);
  assert.equal(plan.bodySha256, manifest.inputBody['character.glb']);
  assert.equal(plan.profilesSha256, manifest.profilesSha256);
  assert.equal(plan.contractsSha256, manifest.contractsSha256);
  assert.equal(plan.qaSourceSha256, manifest.qaSourceSha256);
  for (const row of manifest.inventory) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
  }
  for (const [name, info] of Object.entries(manifest.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(name));
    const b = await readFile(floorFolder + name);
    assert.equal(b.length, info.bytes);
    assert.equal(sha(b), info.sha256);
  }
  for (const flag of [
    'humanApproval',
    'anatomicalValidation',
    'physicalDeviceApproval',
  ])
    assert.equal(manifest[flag], false);
  return { manifest, plan, selected };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.includes('--preflight'))
    console.log(JSON.stringify(await preflightFloor(), null, 2));
  else {
    const { selected } = await validateFloorBinding();
    for (const row of selected)
      console.log(
        JSON.stringify(
          await validateFloorExercise(
            row.id,
            await readFile(floorFolder + row.id + '.glb'),
            row.rootInterval.rootY,
          ),
        ),
      );
  }
}
