/** Fixed v2 sole domains and full-skin checks; pending floor contracts never pass by omission. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateRetargetExercise } from './character-v2-catalog-qa.mjs';
import { repairFolder } from './character-v2-basic-repair-qa.mjs';
import { assertRawNamedSkin } from './character-v2-basic-surfaces-qa.mjs';
export const expectedBody = {
  'source.blend':
    '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
  'character.glb':
    '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
  'native-weight-proof.json':
    '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
};
export const standingFolder =
  'pipeline/character-v2/catalog-v2-standing-articulation-1/';
export const standingIds = [
  'ankle-dorsiflexion-rock',
  'cervical-lateral-flexion',
  'cervical-rotation',
  'chin-tuck',
  'scapular-retraction',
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
export async function validateStandingArticulation(id, bytes) {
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
  const goals = [
    ...(profile.articulations ?? []).map((g) => ({ ...g, mode: 'angle' })),
    ...(profile.translations ?? []).map((g) => ({ ...g, mode: 'translation' })),
    ...(profile.jointTravel ?? []).map((g) => ({ ...g, mode: 'travel' })),
  ].map((g) => ({ ...g, maximum: 0 }));
  const baseline = new Map();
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
      for (const goal of goals) {
        const bone = actual.scene.getObjectByName(goal.bone);
        assert(bone?.isBone, 'Missing authored goal joint');
        const value =
          goal.mode === 'angle'
            ? bone.quaternion.clone()
            : bone.getWorldPosition(new Vector3());
        if (goal.mode === 'translation') {
          assert(
            actual.animations[0].tracks.some(
              (t) => t.name === goal.bone + '.position',
            ),
            'Missing authored translation channel',
          );
          value.sub(bone.parent.getWorldPosition(new Vector3()));
        }
        const key = goal.mode + ':' + goal.bone;
        if (frame === 0) baseline.set(key, value.clone());
        goal.maximum = Math.max(
          goal.maximum,
          goal.mode === 'angle'
            ? value.angleTo(baseline.get(key))
            : Math.abs(
                value.getComponent(goal.axis) -
                  baseline.get(key).getComponent(goal.axis),
              ),
        );
      }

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
  for (const g of goals)
    assert(
      g.maximum >= (g.minRadians ?? g.minMeters) &&
        g.maximum <= (g.maxRadians ?? g.maxMeters ?? Infinity),
      'Authored ' + g.mode + ' range: ' + JSON.stringify(g),
    );
  return {
    ...report,
    authoredGoals: goals,
    fixedSoleContacts: contacts,
    minimumSkinY: minY,
    maximumSolePlanarDriftMeters: maxPlanarDrift,
  };
}
export async function validateArticulationBinding() {
  const manifest = JSON.parse(
    await readFile(standingFolder + 'manifest.json', 'utf8'),
  );
  assert.equal(manifest.schema, 'kimorel.standing-articulation/v1');
  assert.equal(
    sha(await readFile('scripts/character-v2-standing-articulation-qa.mjs')),
    manifest.qaSourceSha256,
  );
  assert.deepEqual(
    manifest.selection.map((r) => r.id).sort(),
    [...standingIds].sort(),
  );
  for (const [name, hash] of Object.entries(expectedBody)) {
    assert.equal(sha(await readFile(standingFolder + name)), hash);
    assert.equal(manifest.inputBody[name], hash);
  }
  for (const [name, key] of [
    ['build_standing_articulation.py', 'sourceSha256'],
    ['standing_articulation.py', 'surfaceSha256'],
    ['build_catalog.py', 'actionSourceSha256'],
    ['catalog_motion.py', 'adapterSha256'],
  ])
    assert.equal(
      sha(await readFile('pipeline/character-v2/' + name)),
      manifest[key],
    );
  assert.equal(
    sha(await readFile('pipeline/character/motion-profiles.json')),
    manifest.profilesSha256,
  );
  for (const row of manifest.selection) {
    assert.equal(sha(await readFile(row.v1File)), row.v1Sha256);
    assert.equal(sha(await readFile(row.source)), row.sourceSha256);
  }
  for (const [name, info] of Object.entries(manifest.files)) {
    assert(/^[a-z0-9-]+\.(glb|png|json|blend)$/.test(name));
    const bytes = await readFile(standingFolder + name);
    assert.equal(sha(bytes), info.sha256);
    assert.equal(bytes.length, info.bytes);
  }
  assert.equal(manifest.humanApproval, false);
  assert.equal(manifest.anatomicalValidation, false);
  assert.equal(manifest.physicalDeviceApproval, false);
  return manifest;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await validateArticulationBinding();
  for (const id of standingIds)
    console.log(
      JSON.stringify(
        await validateStandingArticulation(
          id,
          await readFile(standingFolder + id + '.glb'),
        ),
      ),
    );
}
