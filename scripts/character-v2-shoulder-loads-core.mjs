/** Static core predicates, new exact candidate byte authority; no legacy binding entry points. */
import { assertShoulderLoadReference as assertCandidateFromBase } from './character-v2-shoulder-loads-reference.mjs';
/** Independent exported-GLB proof. Source truth is the frozen v1 GLB, not exporter frames. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const folder = 'pipeline/character-v2/catalog-v2-groin-1/';
const existing = ['bodyweight-squat', 'push-up', 'dumbbell-shoulder-press'];
const bodySha =
  'c7b0bcd52e36f0f281cd13e990c65db9907e3a27ee162a1790837d7236a50571';
const offset = new Vector3(0, -0.008360867388546467, 0);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
async function load(bytes) {
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
}
function body(gltf) {
  const values = gltf.scene.getObjectsByProperty('isSkinnedMesh', true);
  assert.equal(values.length, 1, 'Expected one actual skinned body');
  return values[0];
}
function bones(mesh) {
  return new Map(mesh.skeleton.bones.map((bone) => [bone.name, bone]));
}
function weights(mesh, index) {
  const result = {};
  for (let slot = 0; slot < 4; slot++) {
    const weight = mesh.geometry.attributes.skinWeight.getComponent(
      index,
      slot,
    );
    if (weight > 0)
      result[
        mesh.skeleton.bones[
          mesh.geometry.attributes.skinIndex.getComponent(index, slot)
        ].name
      ] = weight;
  }
  return result;
}
function position(mesh, index) {
  return mesh
    .getVertexPosition(index, new Vector3())
    .applyMatrix4(mesh.matrixWorld);
}
function timeline(gltf, clipName = 'rep') {
  assert.equal(
    gltf.animations.length,
    1,
    'Expected only the actual exercise clip',
  );
  const clip = gltf.animations[0];
  assert.equal(clip.name, clipName, 'Expected declared exercise clip');
  assert(Math.abs(clip.duration - 4) < 1e-6, 'Expected four-second rep');
  const mixer = new AnimationMixer(gltf.scene);
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  return {
    sample(time) {
      action.paused = false;
      action.enabled = true;
      mixer.setTime(time);
      gltf.scene.updateMatrixWorld(true);
      body(gltf).skeleton.update();
    },
    close() {
      mixer.stopAllAction();
      mixer.uncacheRoot(gltf.scene);
    },
  };
}
function envelope(source, rest, part, child, parent, onset, peak) {
  const angles = ['left', 'right'].map((side) => {
    const name = side + '_' + part;
    const relative = source
      .get(parent)
      .getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(source.get(name).getWorldQuaternion(new Quaternion()));
    const direction = rest
      .get(side + '_' + child)
      .clone()
      .sub(rest.get(name));
    return direction.angleTo(direction.clone().applyQuaternion(relative));
  });
  const t = Math.max(
    0,
    Math.min(
      1,
      ((Math.max(...angles) * 180) / Math.PI - onset) / (peak - onset),
    ),
  );
  return t * t * (3 - 2 * t);
}
function edgesOf(mesh, minimum = 0.001) {
  const result = [],
    seen = new Set(),
    indices = mesh.geometry.index.array;
  const point = (i) =>
    new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);
  for (let i = 0; i < indices.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const pair = [indices[i + k], indices[i + ((k + 1) % 3)]].sort(
          (a, b) => a - b,
        ),
        key = pair.join(':');
      if (seen.has(key)) continue;
      seen.add(key);
      const rest = point(pair[0]).distanceTo(point(pair[1]));
      if (rest >= minimum) result.push({ pair, rest });
    }
  return result;
}

export async function validateRetargetExercise(
  id,
  bytes,
  {
    clip = 'rep',
    kind = 'repetition',
    profile = null,
    referenceBytes: suppliedReference,
    sourceAdjust = null,
  } = {},
) {
  await assertCandidateFromBase(id, bytes, suppliedReference);
  const catalog = JSON.parse(
    await readFile('packages/data/src/exercises.json', 'utf8'),
  );
  const entry = catalog.find((entry) => entry.id === id);
  const referenceBytes =
    suppliedReference ?? (await readFile(folder + 'character.glb'));
  const originalBytes = await readFile(
    'pipeline/character-v2/exercise-pilot/character.glb',
  );
  assert.equal(sha(originalBytes), bodySha, 'Cached neutral body changed');
  const [reference, source, actual] = await Promise.all([
    load(referenceBytes),
    load(
      await readFile(
        existing.includes(id)
          ? 'pipeline/character-v2/exercise-pilot/' + id + '.glb'
          : 'assets/' + entry.animation.file,
      ),
    ),
    load(bytes),
  ]);
  const mesh = body(actual),
    neutral = body(reference),
    sourceMesh = body(source);
  actual.scene.updateMatrixWorld(true);
  reference.scene.updateMatrixWorld(true);
  source.scene.updateMatrixWorld(true);
  const named = bones(mesh),
    sourceBones = bones(sourceMesh),
    restBones = bones(neutral);
  assert.equal(named.size, 50, 'Expected 50 unique semantic joints');
  assert.equal(mesh.geometry.attributes.position.count, 26939);
  assert.deepEqual(
    mesh.geometry.index.array,
    neutral.geometry.index.array,
    'Neutral topology changed',
  );
  for (const name of ['position', 'normal'])
    assert.deepEqual(
      mesh.geometry.attributes[name].array,
      neutral.geometry.attributes[name].array,
      'Neutral geometry changed',
    );
  assert.deepEqual(
    mesh.morphTargetDictionary,
    neutral.morphTargetDictionary,
    'Corrective identities changed',
  );
  for (const name of Object.keys(neutral.geometry.morphAttributes)) {
    assert.equal(
      mesh.geometry.morphAttributes[name].length,
      neutral.geometry.morphAttributes[name].length,
    );
    for (let i = 0; i < neutral.geometry.morphAttributes[name].length; i++)
      assert.deepEqual(
        mesh.geometry.morphAttributes[name][i].array,
        neutral.geometry.morphAttributes[name][i].array,
        'Corrective geometry changed',
      );
  }
  const feet = { left: [], right: [] };
  const palms = { left: [], right: [] };
  for (let i = 0; i < 26939; i++) {
    assert.deepEqual(
      weights(mesh, i),
      weights(neutral, i),
      'Native named skin weights changed',
    );
    for (const side of ['left', 'right']) {
      const weight = weights(neutral, i);
      if ((weight[side + '_foot'] ?? 0) > 0.5) feet[side].push(i);
      if ((weight[side + '_hand'] ?? 0) > 0.5) palms[side].push(i);
    }
  }
  assert(
    feet.left.length > 50 && feet.right.length > 50,
    'Missing actual foot skin',
  );
  const restRotation = new Map(
    [...restBones].map(([name, bone]) => [
      name,
      bone.getWorldQuaternion(new Quaternion()),
    ]),
  );
  const sourceRest = new Map(
    [...sourceBones].map(([name, bone]) => [
      name,
      bone.getWorldPosition(new Vector3()),
    ]),
  );
  const edges = edgesOf(mesh),
    playback = timeline(actual, clip),
    original = timeline(source, clip);
  const report = {
    id,
    sha256: sha(bytes),
    samples: 121,
    source: existing.includes(id)
      ? 'pipeline/character-v2/exercise-pilot/' + id + '.glb'
      : 'assets/' + entry.animation.file,
    sourceSha256: sha(
      await readFile(
        existing.includes(id)
          ? 'pipeline/character-v2/exercise-pilot/' + id + '.glb'
          : 'assets/' + entry.animation.file,
      ),
    ),
    bodySha256: sha(referenceBytes),
    jointErrorMeters: 0,
    rotationError: 0,
    morphError: 0,
    loopErrorMeters: 0,
    movementMeters: 0,
    angularMovementRadians: 0,
    edgeRatio: 0,
    testedEdges: edges.length,
    worstEdge: null,
    contacts: {},
    heelRiseMeters: 0,
    anatomicalValidation: false,
    humanApproval: false,
  };
  const supports = new Map();
  const contactRules = profile
    ? [
        ...(profile.contacts ?? []).map((bone) => ({ bone, from: 0, to: 1 })),
        ...(profile.contactPhases ?? []).flatMap((phase) =>
          phase.bones.map((bone) => ({ bone, from: phase.from, to: phase.to })),
        ),
      ]
    : [];
  for (const rule of contactRules) {
    if (!supports.has(rule.bone))
      supports.set(rule.bone, {
        indices: Array.from({ length: 26939 }, (_, i) => i).filter(
          (i) => (weights(neutral, i)[rule.bone] ?? 0) > 0.5,
        ),
        samples: [],
      });
  }
  const contactSamples = { left: [], right: [], leftPalm: [], rightPalm: [] },
    heelSamples = [],
    first = new Map(),
    firstRotations = new Map();
  let firstPoints;
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const time = frame / 30;
      original.sample(time);
      const originalSourceEnvelope = {
        'shoulder-elevation-patch': envelope(
          sourceBones,
          sourceRest,
          'upper_arm',
          'forearm',
          'chest',
          25,
          65,
        ),
        'hip-flexion-patch': envelope(
          sourceBones,
          sourceRest,
          'thigh',
          'shin',
          'pelvis',
          20,
          55,
        ),
      };
      const restoreSource = sourceAdjust?.(source, sourceBones, sourceRest);
      playback.sample(time);
      const points = Array.from({ length: 26939 }, (_, i) => position(mesh, i));
      assert(
        points.every((point) => point.toArray().every(Number.isFinite)),
        'Non-finite actual skin',
      );
      for (const [name, sourceBone] of sourceBones) {
        const target = named.get(name);
        assert(target, 'Missing source semantic joint');
        const world = target.getWorldPosition(new Vector3());
        report.jointErrorMeters = Math.max(
          report.jointErrorMeters,
          world.distanceTo(
            sourceBone
              .getWorldPosition(new Vector3())
              .add(existing.includes(id) ? new Vector3() : offset),
          ),
        );
        const delta = target
          .getWorldQuaternion(new Quaternion())
          .multiply(restRotation.get(name).clone().invert());
        report.rotationError = Math.max(
          report.rotationError,
          1 -
            Math.abs(
              (existing.includes(id)
                ? target.getWorldQuaternion(new Quaternion())
                : delta
              ).dot(sourceBone.getWorldQuaternion(new Quaternion())),
            ),
        );
        const currentRotation = target.getWorldQuaternion(new Quaternion());
        if (frame === 0) {
          first.set(name, world.clone());
          firstRotations.set(name, currentRotation.clone());
        }
        report.angularMovementRadians = Math.max(
          report.angularMovementRadians,
          currentRotation.angleTo(firstRotations.get(name)),
        );

        report.movementMeters = Math.max(
          report.movementMeters,
          world.distanceTo(first.get(name)),
        );
        if (frame === 120)
          report.loopErrorMeters = Math.max(
            report.loopErrorMeters,
            world.distanceTo(first.get(name)),
          );
      }
      for (const [name, expected] of Object.entries(originalSourceEnvelope))
        report.morphError = Math.max(
          report.morphError,
          Math.abs(
            mesh.morphTargetInfluences[mesh.morphTargetDictionary[name]] -
              (existing.includes(id)
                ? sourceMesh.morphTargetInfluences[
                    sourceMesh.morphTargetDictionary[name]
                  ]
                : expected),
          ),
        );
      for (const { pair, rest } of edges) {
        const ratio = points[pair[0]].distanceTo(points[pair[1]]) / rest;
        if (ratio > report.edgeRatio) {
          report.edgeRatio = ratio;
          report.worstEdge = {
            vertices: pair,
            time,
            restMeters: rest,
            posedMeters: rest * ratio,
          };
        }
      }
      for (const rule of contactRules) {
        const phase = time / 4;
        if (phase >= rule.from && phase <= rule.to) {
          const support = supports.get(rule.bone);
          assert(
            support.indices.length > 0,
            'Missing native semantic support domain: ' + rule.bone,
          );
          support.samples.push(
            Math.min(...support.indices.map((i) => points[i].y)),
          );
        }
      }
      for (const side of ['left', 'right'])
        contactSamples[side].push(
          Math.min(...feet[side].map((i) => points[i].y)),
        );
      if (id === 'push-up')
        for (const side of ['left', 'right']) {
          assert(palms[side].length > 0);
          contactSamples[side + 'Palm'].push(
            Math.min(...palms[side].map((i) => points[i].y)),
          );
        }
      if (id === 'standing-calf-raise') {
        // Skin heel domain is fixed from neutral coordinates, not a writer-provided contact mask.
        const heels = feet.left.filter(
          (i) => neutral.geometry.attributes.position.getZ(i) < 0,
        );
        assert(heels.length > 0, 'Missing independent heel surface domain');
        heelSamples.push(Math.min(...heels.map((i) => points[i].y)));
        for (const side of ['left', 'right']) {
          const marker = actual.scene.getObjectByName(side + '_forefoot');
          const sourceMarker = source.scene.getObjectByName(side + '_forefoot');
          assert(marker && sourceMarker, 'Missing forefoot pivot marker');
          assert(
            marker
              .getWorldPosition(new Vector3())
              .distanceTo(
                sourceMarker.getWorldPosition(new Vector3()).add(offset),
              ) < 2e-5,
            'Forefoot marker diverges from frozen source',
          );
        }
      }
      if (frame === 0) firstPoints = points;
      if (frame === 120)
        for (let i = 0; i < points.length; i++)
          report.loopErrorMeters = Math.max(
            report.loopErrorMeters,
            points[i].distanceTo(firstPoints[i]),
          );
      restoreSource?.();
    }
  } finally {
    playback.close();
    original.close();
  }
  const planted = profile
    ? []
    : id === 'reverse-lunge'
      ? ['left']
      : id === 'push-up'
        ? ['left', 'right', 'leftPalm', 'rightPalm']
        : ['left', 'right'];
  for (const side of planted) {
    const values = contactSamples[side];
    report.contacts[side] = {
      minimumY: Math.min(...values),
      maximumY: Math.max(...values),
      driftMeters: Math.max(...values) - Math.min(...values),
    };
  }
  for (const [name, support] of supports) {
    report.contacts[name] = {
      minimumY: Math.min(...support.samples),
      maximumY: Math.max(...support.samples),
      driftMeters: Math.max(...support.samples) - Math.min(...support.samples),
    };
  }
  if (heelSamples.length)
    report.heelRiseMeters = Math.max(...heelSamples) - heelSamples[0];
  // Include complete measured diagnostics in failures; do not relax bounds or alter source to hide them.
  const failures = [];
  if (!(report.jointErrorMeters < 2e-5 && report.rotationError < 2e-5))
    failures.push('canonical trajectory/rest basis');
  if (!(report.morphError < 2e-5)) failures.push('pose-derived morph envelope');
  if (!(
    report.loopErrorMeters < 2e-5 &&
    (kind === 'hold' ||
      report.movementMeters > 0.01 ||
      report.angularMovementRadians > 0.01)
  ))
    failures.push('loop or frozen movement');
  if (!(report.edgeRatio <= 6))
    failures.push('whole-mesh 6x deformation bound');
  for (const [side, contact] of Object.entries(report.contacts))
    if (!(
      contact.minimumY >= -0.008 &&
      contact.maximumY <= 0.008 &&
      contact.driftMeters < 0.008
    ))
      failures.push(side + ' actual floor support');
  if (id === 'standing-calf-raise' && !(report.heelRiseMeters > 0.02))
    failures.push('heel rise absent');
  assert.equal(
    failures.length,
    0,
    failures.join(', ') + ': ' + JSON.stringify(report),
  );
  return report;
}
