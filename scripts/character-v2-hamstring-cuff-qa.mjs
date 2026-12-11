import { orientationDeficit } from './character-v2-band-attachment-orientation.mjs';
// New target-bound numeric source certificate; old six-asset authority is not reused.
import { assertAttachmentNormalValues } from './character-v2-hamstring-cuff-normals.mjs';
import {
  attachmentIds,
  attachmentPreflight,
} from './character-v2-band-attachments-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
/** Actual dual-skin exports: raw bytes, full native surface, fixed source equipment. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { AnimationMixer, LoopOnce, Vector3, Quaternion } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
import {
  bandRaw,
  bodyProjection,
  assertBodyOnlyBytePatch,
} from './character-v2-band-raw-qa.mjs';
import { bandVirtual, bandEndpoints } from './character-v2-band-preflight.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
import { dumbbellShape } from './character-v2-standing-loads-qa.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
export const bandsFolder =
  'pipeline/character-v2/catalog-v2-band-attachments-2/';
function independentBand(scene, band, body) {
  assert(
    band.isSkinnedMesh && band.skeleton.bones.length === 2,
    'Missing independent band skin',
  );
  const rig = scene.getObjectByName('band_rig');
  assert(
    rig && rig.parent === scene && band.parent === rig,
    'Band must be parented to its independent armature',
  );
  assert(
    rig.position.length() < 1e-6 &&
      rig.quaternion.angleTo(new Quaternion()) < 1e-6 &&
      [...rig.scale].every((v) => Math.abs(v - 1) < 1e-6),
    'Band armature root must remain identity',
  );
  for (const endpoint of band.skeleton.bones) {
    for (let parent = endpoint.parent; parent; parent = parent.parent)
      assert(
        !body.skeleton.bones.includes(parent),
        'Band endpoint parented to body',
      );
  }
  assert.equal(scene.getObjectsByProperty('isSkinnedMesh', true).length, 2);
}
function bandVertexMap(actual, source) {
  const a = actual.geometry.attributes.position,
    b = source.geometry.attributes.position;
  assert.equal(a.count, 72);
  assert.equal(b.count, 72);
  assert.deepEqual(
    dumbbellShape(actual.geometry),
    dumbbellShape(source.geometry),
    'Original oriented closed band geometry changed',
  );
  const lookup = new Map(
    Array.from({ length: b.count }, (_, i) => [
      new Vector3()
        .fromBufferAttribute(b, i)
        .toArray()
        .map((x) => Math.round(x * 1e6))
        .join(','),
      i,
    ]),
  );
  return Array.from({ length: a.count }, (_, i) => {
    const point = new Vector3().fromBufferAttribute(a, i);
    const index = lookup.get(
      point
        .toArray()
        .map((x) => Math.round(x * 1e6))
        .join(','),
    );
    assert(index !== undefined, 'Band source point changed');
    return index;
  });
}
export async function validateAttachmentBand(
  id,
  bytes,
  { before, patchReport, rootY, cuffCenter } = {},
) {
  assert(
    id === 'seated-band-hamstring-curl' && attachmentIds.includes(id),
    'Unsupported cuff contract',
  );
  const plan = JSON.parse(
    await readFile('pipeline/character-v2/hamstring-cuff-plan.json'),
  );
  assert.deepEqual(cuffCenter, plan.result.physical.correctedCuffCenter);
  assert.equal(rootY, plan.result.construction.rootY);
  const raw = bandRaw(bytes),
    pLayout = raw.layout(raw.band, 'POSITION'),
    weights = raw.layout(raw.band, 'WEIGHTS_0'),
    joints = raw.layout(raw.band, 'JOINTS_0');
  assert.equal(pLayout.count, 72);
  assert.equal(weights.count, 72);
  assert.equal(joints.count, 72);
  for (let i = 0; i < 72; i++) {
    const x = bytes.readFloatLE(pLayout.offset + i * pLayout.stride),
      named = [0, 0];
    for (let k = 0; k < 4; k++) {
      const at = joints.offset + i * joints.stride + k * joints.scalar;
      const joint =
        joints.scalar === 1 ? bytes.readUInt8(at) : bytes.readUInt16LE(at);
      named[joint] += bytes.readFloatLE(
        weights.offset + i * weights.stride + k * 4,
      );
    }
    assert.deepEqual(
      named,
      [Math.fround(1 - x), x],
      'Original exact named two-endpoint weights changed',
    );
  }
  assert(before && patchReport, 'Missing immutable native prepatch evidence');
  const byteProof = assertBodyOnlyBytePatch(before, bytes, patchReport),
    reference = await readFile(bodyFile);
  assertRawNamedSkin(bodyProjection(bytes), reference);
  const actual = await load(bytes),
    v = await bandVirtual(id),
    mesh = actual.scene.getObjectByName('connected-deformation-draft'),
    band = actual.scene.getObjectByName('elastic_band');
  assert(mesh?.isSkinnedMesh);
  independentBand(actual.scene, band, mesh);
  assert.equal(actual.animations.length, 1);
  assert.equal(actual.animations[0].name, 'rep');
  assert(
    Math.abs(actual.animations[0].duration - 4) < 1e-6,
    'Wrong canonical duration',
  );
  assert.equal(mesh.geometry.attributes.position.count, 26939);
  assert.deepEqual(
    Array.from(mesh.geometry.index.array),
    Array.from(v.mesh.geometry.index.array),
    'Body topology/order changed',
  );
  assert.deepEqual(
    Array.from(mesh.geometry.attributes.position.array),
    Array.from(v.mesh.geometry.attributes.position.array),
    'Neutral native geometry changed',
  );
  assert.deepEqual(
    mesh.morphTargetDictionary,
    v.mesh.morphTargetDictionary,
    'Morph identity changed',
  );
  for (const key of ['position', 'normal']) {
    const actualMorph = mesh.geometry.morphAttributes[key] ?? [],
      referenceMorph = v.mesh.geometry.morphAttributes[key] ?? [];
    assert.equal(
      actualMorph.length,
      referenceMorph.length,
      'Morph target count changed',
    );
    for (let i = 0; i < actualMorph.length; i++)
      assert.deepEqual(
        Array.from(actualMorph[i].array),
        Array.from(referenceMorph[i].array),
        'Native morph target bytes changed',
      );
  }
  const sourceBand = v.source.scene.getObjectByName('elastic_band'),
    mapping = bandVertexMap(band, sourceBand);
  await assertAttachmentNormalValues(id, bytes);
  const props = v.source.scene
    .getObjectsByProperty('isMesh', true)
    .filter((m) => !m.isSkinnedMesh);
  assert.equal(
    actual.scene
      .getObjectsByProperty('isMesh', true)
      .filter((m) => !m.isSkinnedMesh).length,
    props.length,
    'Unexpected physical prop count',
  );
  for (const reference of props) {
    const prop = actual.scene.getObjectByName(reference.name);
    assert(
      prop?.isMesh &&
        !prop.isSkinnedMesh &&
        prop.visible &&
        prop.material.opacity > 0.99,
      'Missing/invisible independent anchor',
    );
    assert.deepEqual(
      dumbbellShape(prop.geometry),
      dumbbellShape(reference.geometry),
      'Original anchor geometry changed',
    );
    assert.equal(
      prop.parent === actual.scene ? 'scene' : prop.parent.name,
      reference.parent === v.source.scene ? 'scene' : reference.parent.name,
      'Physical prop parent changed',
    );
  }
  assert(
    band.visible && band.material.opacity > 0.99,
    'Invisible physical band',
  );
  const clock = new AnimationMixer(actual.scene),
    action = clock.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  let maximumBodyError = 0,
    maximumPropMatrixError = 0,
    minimumActualBandY = Infinity,
    maximumBandError = 0,
    maximumJointMatrixError = 0,
    maximumMarkerError = 0,
    maximumEndpointError = 0,
    loopError = 0,
    first = null;
  const wrapper = {
    actual,
    source: v.source,
    mesh,
    actualExport: true,
    sample(time) {
      const expected = v
        .sample(time)
        .map((p) => p.clone().add(new Vector3(0, rootY, 0)));
      action.enabled = true;
      action.paused = false;
      clock.setTime(time);
      actual.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      band.skeleton.update();
      sourceBand.skeleton.update();
      const points = Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
      for (let i = 0; i < points.length; i++)
        maximumBodyError = Math.max(
          maximumBodyError,
          points[i].distanceTo(expected[i]),
        );
      const expectedBones = new Map(
        v.mesh.skeleton.bones.map((b) => [b.name, b]),
      );
      assert.equal(mesh.skeleton.bones.length, 50);
      for (const bone of mesh.skeleton.bones) {
        const source = expectedBones.get(bone.name);
        assert(source, 'Wrong semantic body joint');
        const expected = source.matrixWorld.clone();
        if (bone.name !== 'root') expected.elements[13] += rootY;
        for (let i = 0; i < 16; i++)
          maximumJointMatrixError = Math.max(
            maximumJointMatrixError,
            Math.abs(bone.matrixWorld.elements[i] - expected.elements[i]),
          );
      }
      for (let i = 0; i < mapping.length; i++)
        maximumBandError = Math.max(
          maximumBandError,
          band
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(band.matrixWorld)
            .distanceTo(
              sourceBand
                .getVertexPosition(mapping[i], new Vector3())
                .applyMatrix4(sourceBand.matrixWorld),
            ),
        );
      for (let i = 0; i < mapping.length; i++)
        minimumActualBandY = Math.min(
          minimumActualBandY,
          band
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(band.matrixWorld).y,
        );
      for (const reference of props) {
        const prop = actual.scene.getObjectByName(reference.name),
          expected = reference.matrixWorld.clone();
        if (reference.name === 'band_strap_0') {
          const original = profiles[id].elasticBand.attachments[0].strap.center;
          const delta = new Vector3(...cuffCenter)
            .sub(new Vector3(...original))
            .applyQuaternion(
              v.source.scene
                .getObjectByName('right_shin')
                .getWorldQuaternion(new Quaternion()),
            );
          expected.elements[12] += delta.x;
          expected.elements[13] += -0.008360867388546467 + rootY + delta.y;
          expected.elements[14] += delta.z;
        }
        for (let i = 0; i < 16; i++)
          maximumPropMatrixError = Math.max(
            maximumPropMatrixError,
            Math.abs(prop.matrixWorld.elements[i] - expected.elements[i]),
          );
      }
      const actualEnds = bandEndpoints(actual.scene),
        sourceEnds = bandEndpoints(v.source.scene);
      for (let i = 0; i < 2; i++)
        maximumEndpointError = Math.max(
          maximumEndpointError,
          actualEnds[i].distanceTo(sourceEnds[i]),
        );
      for (const [i, attachment] of profiles[
        id
      ].elasticBand.attachments.entries()) {
        const marker = actual.scene.getObjectByName('band_distal_' + i),
          bone = actual.scene.getObjectByName(attachment.bone),
          sourceBone = v.source.scene.getObjectByName(attachment.bone);
        assert(
          marker && marker.parent === bone,
          'Wrong canonical attachment parent',
        );
        const target = new Vector3(...attachment.local)
          .applyQuaternion(sourceBone.getWorldQuaternion(new Quaternion()))
          .add(sourceBone.getWorldPosition(new Vector3()))
          .add(new Vector3(0, -0.008360867388546467 + rootY, 0));
        maximumMarkerError = Math.max(
          maximumMarkerError,
          marker.getWorldPosition(new Vector3()).distanceTo(target),
        );
        const canonical = sourceBone.getWorldQuaternion(new Quaternion());
        assert(
          orientationDeficit(
            marker.getWorldQuaternion(new Quaternion()),
            canonical,
          ) < 1e-10,
          'Attachment canonical orientation changed',
        );
        assert(
          [...marker.scale].every((x) => Math.abs(x - 1) < 1e-6),
          'Attachment scale changed',
        );
      }
      if (time === 0) first = points.map((p) => p.clone());
      if (time === 4 && first)
        for (let i = 0; i < points.length; i++)
          loopError = Math.max(loopError, points[i].distanceTo(first[i]));
      return points;
    },
    close() {
      clock.stopAllAction();
      clock.uncacheRoot(actual.scene);
      v.close();
    },
  };
  const physical = await attachmentPreflight(id, { rootY, virtual: wrapper });
  assert(
    maximumBodyError < 0.00002,
    'Actual native full-surface retarget/morph mismatch',
  );
  assert(
    maximumJointMatrixError < 0.00002,
    'Actual semantic source joint/digit matrix mismatch',
  );
  assert(
    maximumBandError < 0.0001,
    'Actual independent band deformation mismatch',
  );
  assert(maximumEndpointError < 0.002, 'Actual source endpoint moved');
  assert(
    maximumMarkerError < 0.00002,
    'Actual bone-parent palm frame mismatch',
  );
  assert(loopError < 0.00002, 'Actual rep loop does not close');
  assert(
    maximumPropMatrixError < 0.00002,
    'Actual fixed anchor world matrix changed',
  );
  assert(minimumActualBandY >= -0.001, 'Actual band penetrates floor');
  assert.deepEqual(physical.failures, [], 'Actual physical band gates failed');
  return {
    ...physical,
    status: 'actual-engineering-pass',
    byteProof,
    maximumBodyError,
    maximumPropMatrixError,
    minimumActualBandY,
    maximumBandError,
    maximumJointMatrixError,
    maximumMarkerError,
    maximumEndpointError,
    loopError,
    sha256: sha(bytes),
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
