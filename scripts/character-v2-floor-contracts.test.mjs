import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  floorIds,
  groups,
  contractFor,
} from './character-v2-floor-contracts.mjs';
const profiles = JSON.parse(
  await readFile('pipeline/character/motion-profiles.json', 'utf8'),
);

test('exact23floor IDs retain family partition and reject unsupported standing cases', () => {
  assert.equal(new Set(floorIds).size, 23);
  assert.deepEqual(
    Object.values(groups).map((ids) => ids.length),
    [4, 5, 11, 3],
  );
  assert.throws(
    () => contractFor('split-squat', profiles['split-squat']),
    /Unsupported complex floor ID/,
  );
});
test('bird-dog support switches by original phase; no universal flat feet are added', () => {
  const contract = contractFor('bird-dog', profiles['bird-dog']);
  assert.deepEqual(
    contract.rules.map((r) => [r.bone, r.from, r.to]),
    [
      ['right_hand', 0, 0.5],
      ['left_shin', 0, 0.5],
      ['left_hand', 0.5, 1],
      ['right_shin', 0.5, 1],
    ],
  );
  assert(!contract.rules.some((r) => r.bone.endsWith('_foot')));
  assert.throws(
    () =>
      contractFor('bird-dog', {
        contactPhases: [{ bones: ['left_hand'], from: 0.9, to: 0.1 }],
      }),
    /Invalid source contact phase/,
  );
});
test('upper paired foot is not classified as ground and sliding foot remains explicit', () => {
  const paired = contractFor(
    'side-lying-clamshell',
    profiles['side-lying-clamshell'],
  );
  assert.deepEqual(paired.paired, [
    { a: 'left_foot', b: 'right_foot', offset: [0, 0.125, 0] },
  ]);
  assert(!paired.rules.some((r) => r.bone === 'right_foot'));
  assert(paired.rules.some((r) => r.bone === 'left_foot'));
  const slide = contractFor('supine-heel-slide', profiles['supine-heel-slide']);
  assert(slide.rules.some((r) => r.bone === 'left_foot' && r.sliding));
  assert.deepEqual(
    slide.sliding,
    profiles['supine-heel-slide'].slidingContacts,
  );
});
test('v1 coordinate boxes cannot select or silently alter v2 anatomical patch identities', () => {
  for (const id of floorIds) {
    const expected = contractFor(id, profiles[id]);
    const changed = contractFor(id, {
      ...profiles[id],
      skinPatches: [{ bounds: [999, 1000, 999, 1000, 999, 1000] }],
    });
    assert.deepEqual(changed, expected);
  }
});

test('articulated bridge and tilt support upper thorax rather than imposing mid-back contact', () => {
  for (const id of [
    'glute-bridge',
    'single-leg-glute-bridge',
    'supine-pelvic-tilt',
    'supine-trunk-rotation',
    'reverse-crunch',
  ])
    assert.equal(
      contractFor(id, profiles[id]).rules.find((r) => r.bone === 'chest').patch,
      'upperBack',
    );
  assert.equal(
    contractFor('dead-bug', profiles['dead-bug']).rules.find(
      (r) => r.bone === 'chest',
    ).patch,
    'back',
  );
});
