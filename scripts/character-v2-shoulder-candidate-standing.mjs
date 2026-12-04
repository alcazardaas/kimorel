/** Existing standing sole predicates; validated candidate sampler is the only boundary change. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { standingIds } from './character-v2-basic-surfaces-qa.mjs';
import { standingIds as articulationIds } from './character-v2-standing-articulation-qa.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json'),
);
function weight(m, i, n) {
  let r = 0;
  for (let s = 0; s < 4; s++)
    if (
      m.skeleton.bones[m.geometry.attributes.skinIndex.getComponent(i, s)]
        .name === n
    )
      r += m.geometry.attributes.skinWeight.getComponent(i, s);
  return r;
}
export async function measureCandidateStanding(id, v) {
  assert(
    [...standingIds, ...articulationIds].includes(id),
    'Unsupported standing surface contract',
  );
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
  const report = {},
    neutral = v.mesh;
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
  try {
    for (let frame = 0; frame <= 120; frame++) {
      const points = v.sample(frame / 30);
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
    v.close();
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
