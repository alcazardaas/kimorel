/** Fixed v2 sole domains and full-skin checks; pending floor contracts never pass by omission. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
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
const expectedBody = {
  'source.blend':
    '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
  'character.glb':
    '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
  'native-weight-proof.json':
    '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
};
export const standingFolder =
  'pipeline/character-v2/catalog-v2-basic-standing-1/';
export const standingIds = [
  'single-leg-romanian-deadlift',
  'split-squat',
  'standing-hamstring-stretch',
  'standing-hip-abduction',
  'standing-hip-extension',
  'standing-hip-flexion',
];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
const body = (g) => {
  const meshes = g.scene.getObjectsByProperty('isSkinnedMesh', true);
  assert.equal(meshes.length, 1);
  return meshes[0];
};
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);
function weight(m, i, n) {
  let result = 0;
  for (let s = 0; s < 4; s++)
    if (
      m.skeleton.bones[m.geometry.attributes.skinIndex.getComponent(i, s)]
        .name === n
    )
      result += m.geometry.attributes.skinWeight.getComponent(i, s);
  return result;
}
export async function validateStandingSurface(id, bytes) {
  assert(standingIds.includes(id), 'Unsupported standing surface contract');
  const profile = profiles[id];
  assert(
    profile.contacts.length > 0 &&
      profile.contacts.every((n) => ['left_foot', 'right_foot'].includes(n)),
    'Unexpected source support profile',
  );
  assert(
    !profile.contactPhases &&
      !profile.pairedContacts &&
      !profile.slidingContacts,
    'Complex source contact needs a separate contract',
  );
  const referenceBytes = await readFile(repairFolder + 'character.glb');
  assertRawNamedSkin(bytes, referenceBytes);
  const report = await validateRetargetExercise(id, bytes, {
    referenceBytes,
    clip: profile.clip ?? 'rep',
    kind: profile.kind ?? 'repetition',
    profile: {},
  });
  const actual = await load(bytes),
    m = body(actual),
    neutral = body(await load(referenceBytes));
  const patches = Object.fromEntries(
    profile.contacts.map((n) => [
      n,
      Array.from({ length: 26939 }, (_, i) => i).filter(
        (i) =>
          neutral.geometry.attributes.position.getY(i) < 0.06 &&
          weight(neutral, i, n) > 0.8,
      ),
    ]),
  );
  for (const [n, ii] of Object.entries(patches))
    assert(ii.length > 50, 'Missing fixed sole patch ' + n);
  const contacts = Object.fromEntries(profile.contacts.map((n) => [n, []])),
    first = new Map();
  let minY = Infinity,
    maxPlanarDrift = 0;
  const mixer = new AnimationMixer(actual.scene),
    action = mixer.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  try {
    for (let frame = 0; frame <= 120; frame++) {
      action.paused = false;
      action.enabled = true;
      mixer.setTime(frame / 30);
      actual.scene.updateMatrixWorld(true);
      m.skeleton.update();
      const points = Array.from({ length: 26939 }, (_, i) =>
        m.getVertexPosition(i, new Vector3()).applyMatrix4(m.matrixWorld),
      );
      minY = Math.min(minY, ...points.map((p) => p.y));
      for (const [n, ii] of Object.entries(patches)) {
        contacts[n].push(Math.min(...ii.map((i) => points[i].y)));
        const center = ii
          .reduce((sum, i) => sum.add(points[i]), new Vector3())
          .multiplyScalar(1 / ii.length);
        if (frame === 0) first.set(n, center);
        maxPlanarDrift = Math.max(
          maxPlanarDrift,
          Math.hypot(center.x - first.get(n).x, center.z - first.get(n).z),
        );
      }
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(actual.scene);
  }
  assert(minY >= -0.008, 'Whole-body floor penetration: ' + minY);
  for (const [n, values] of Object.entries(contacts)) {
    const lo = Math.min(...values),
      hi = Math.max(...values);
    assert(
      lo >= -0.008 && hi <= 0.008 && hi - lo < 0.008,
      'Fixed sole support ' + n + ': ' + JSON.stringify({ lo, hi }),
    );
    contacts[n] = {
      minimumY: lo,
      maximumY: hi,
      driftMeters: hi - lo,
      vertices: patches[n].length,
    };
  }
  assert(
    maxPlanarDrift < 0.008,
    'Planted sole patch slips across floor: ' + maxPlanarDrift,
  );
  return {
    ...report,
    fixedSoleContacts: contacts,
    minimumSkinY: minY,
    maximumSolePlanarDriftMeters: maxPlanarDrift,
  };
}
function raw(bytes) {
  const size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size)),
    start = 28 + size;
  const primitive = doc.meshes
    .flatMap((m) => m.primitives)
    .find((p) => p.attributes.JOINTS_0 !== undefined);
  assert(primitive);
  assert.equal(doc.skins.length, 1, 'Standing contract expects one body skin');
  const names = doc.skins[0].joints.map((i) => doc.nodes[i].name);
  assert.equal(names.length, 50, 'Standing contract expects50 semantic joints');
  const accessor = (n) => {
    const a = doc.accessors[primitive.attributes[n]],
      v = doc.bufferViews[a.bufferView];
    assert.equal(a.type, 'VEC4');
    return {
      ...a,
      start: start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride:
        v.byteStride ??
        4 * (a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1),
    };
  };
  assert(
    [5121, 5123].includes(accessor('JOINTS_0').componentType),
    'Unsupported raw joint component',
  );
  return {
    doc,
    names,
    joints: accessor('JOINTS_0'),
    weights: accessor('WEIGHTS_0'),
  };
}
export function assertRawNamedSkin(actualBytes, referenceBytes) {
  const actual = raw(actualBytes),
    reference = raw(referenceBytes);
  assert.equal(actual.weights.componentType, 5126);
  assert.equal(reference.weights.componentType, 5126);
  assert.equal(actual.weights.count, 26939);
  assert.equal(reference.weights.count, 26939);
  const named = (bytes, layout, i) => {
    const result = {};
    let total = 0;
    for (let slot = 0; slot < 4; slot++) {
      const w = bytes.readFloatLE(
        layout.weights.start + i * layout.weights.stride + slot * 4,
      );
      assert(
        Number.isFinite(w) && w >= 0 && w <= 1,
        'Invalid raw native weight',
      );
      total += w;
      const offset =
        layout.joints.start +
        i * layout.joints.stride +
        slot * (layout.joints.componentType === 5123 ? 2 : 1);
      const joint =
        layout.joints.componentType === 5123
          ? bytes.readUInt16LE(offset)
          : bytes.readUInt8(offset);
      assert(joint < layout.names.length, 'Invalid raw semantic joint');
      if (w > 0) {
        assert(
          !(layout.names[joint] in result),
          'Duplicate positive raw semantic joint',
        );
        result[layout.names[joint]] = w;
      }
    }
    assert(Math.abs(total - 1) < 2e-7, 'Unnormalized raw native weights');
    return result;
  };
  for (let i = 0; i < 26939; i++)
    assert.deepEqual(
      named(actualBytes, actual, i),
      named(referenceBytes, reference, i),
      'Raw named native weights changed',
    );
}
/** Read-only virtual shoulder-body reuse for preflight; result is NOT an exported asset. */
export async function virtualReferenceSkin(bytes) {
  const result = Buffer.from(bytes),
    reference = await readFile(repairFolder + 'character.glb'),
    a = raw(result),
    b = raw(reference);
  assert.equal(a.weights.count, 26939);
  assert.equal(a.weights.componentType, 5126);
  assert.equal(b.weights.componentType, 5126);
  for (let i = 0; i < 26939; i++)
    for (let slot = 0; slot < 4; slot++) {
      const read = (v, layout) =>
        layout.componentType === 5123
          ? v.readUInt16LE(layout.start + i * layout.stride + slot * 2)
          : v.readUInt8(layout.start + i * layout.stride + slot);
      const index = a.names.indexOf(b.names[read(reference, b.joints)]);
      assert(index >= 0);
      const j =
        a.joints.start +
        i * a.joints.stride +
        slot * (a.joints.componentType === 5123 ? 2 : 1);
      if (a.joints.componentType === 5123) result.writeUInt16LE(index, j);
      else result.writeUInt8(index, j);
      result.writeFloatLE(
        reference.readFloatLE(
          b.weights.start + i * b.weights.stride + slot * 4,
        ),
        a.weights.start + i * a.weights.stride + slot * 4,
      );
    }
  return result;
}
export async function preflightStanding() {
  await validateRepairBody();
  const input = JSON.parse(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-1/manifest.json',
      'utf8',
    ),
  );
  const rows = [];
  for (const id of standingIds) {
    try {
      const original = await readFile(
        'pipeline/character-v2/catalog-v2-basic-1/' + id + '.glb',
      );
      assert.equal(
        sha(original),
        input.exercises[id].sha256,
        'Retained preflight input changed',
      );
      rows.push({
        status: 'virtual-preflight-pass-not-exported',
        ...(await validateStandingSurface(
          id,
          await virtualReferenceSkin(original),
        )),
      });
    } catch (error) {
      rows.push({ id, status: 'rejected', error: error.message });
    }
  }
  return {
    schema: 'kimorel.basic-standing-preflight/v1',
    results: rows,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
}
export async function validateStandingBinding() {
  const manifest = JSON.parse(
    await readFile(standingFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(manifest.schema, 'kimorel.basic-standing/v1');
  assert.deepEqual(manifest.inputBody, expectedBody);
  assert.equal(manifest.inventory.length, 29);
  assert.equal(new Set(manifest.inventory.map((r) => r.id)).size, 29);
  const original = JSON.parse(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-1/manifest.json',
      'utf8',
    ),
  );
  assert.deepEqual(
    manifest.inventory.map((r) => r.id).sort(),
    original.inventory
      .filter((r) => !['forearm-plank', 'supine-serratus-punch'].includes(r.id))
      .map((r) => r.id)
      .sort(),
  );
  assert.equal(
    sha(await readFile('pipeline/character/motion-profiles.json')),
    manifest.profilesSha256,
  );
  assert.equal(
    sha(await readFile('pipeline/character-v2/catalog_motion.py')),
    manifest.adapterSha256,
  );
  assert.deepEqual(
    Object.keys(manifest.exercises).sort(),
    [...standingIds].sort(),
  );
  assert.deepEqual(manifest.contactCorrections, {});
  for (const n of [
    'source.blend',
    'character.glb',
    'native-weight-proof.json',
  ]) {
    const input = await readFile(repairFolder + n),
      actual = await readFile(standingFolder + n);
    assert.equal(sha(input), manifest.inputBody[n]);
    assert.deepEqual(actual, input);
  }
  for (const [file, key] of [
    ['build_basic_surfaces.py', 'sourceSha256'],
    ['basic_surfaces.py', 'surfaceSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
  ])
    assert.equal(
      sha(await readFile('pipeline/character-v2/' + file)),
      manifest[key],
    );
  for (const row of manifest.selection) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
  }
  for (const [name, info] of Object.entries(manifest.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(name));
    const bytes = await readFile(standingFolder + name);
    assert.equal(bytes.length, info.bytes);
    assert.equal(sha(bytes), info.sha256);
  }
  return manifest;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.includes('--preflight'))
    console.log(JSON.stringify(await preflightStanding(), null, 2));
  else {
    await validateStandingBinding();
    for (const id of standingIds)
      console.log(
        JSON.stringify(
          await validateStandingSurface(
            id,
            await readFile(standingFolder + id + '.glb'),
          ),
        ),
      );
  }
}
