import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Vector3 } from 'three';
import {
  loadedIds,
  standingDumbbellIds,
  measureDumbbells,
  polyDepth,
} from './character-v2-loaded-contracts.mjs';
import { pilotGripBasis } from './character-v2-loaded-virtual.mjs';
test('all26 loaded IDs partition with eleven standing dumbbells, not all exportable aliases', () => {
  assert.equal(loadedIds.length, 26);
  assert.equal(standingDumbbellIds.length, 11);
  assert(
    !standingDumbbellIds.includes('side-lying-dumbbell-external-rotation'),
  );
  assert(!standingDumbbellIds.includes('barbell-back-squat'));
});
test('exact pilot digit declaration reproduces derived local matrix bases', async () => {
  const value = JSON.parse(
      await readFile('pipeline/character-v2/loaded-grip.json', 'utf8'),
    ),
    expected = await pilotGripBasis();
  assert.equal(Object.keys(value.basis).length, 30);
  for (const [name, basis] of Object.entries(expected))
    basis.forEach((v, i) => assert(Math.abs(v - value.basis[name][i]) < 1e-12));
});
test('semantic grip exemption cannot hide non-hand body or head penetration', () => {
  const points = [
      new Vector3(0, 0.016, 0),
      new Vector3(0, 0.5, 0),
      new Vector3(0, 0, 0),
    ],
    transforms = { left: new Matrix4() },
    domains = { hand: { left: [0], right: [] }, head: [1] };
  const m = measureDumbbells(points, transforms, domains);
  assert(m.maximumGripGap < 1e-10);
  assert(m.minimumHeadClearance > 0.002);
  assert(m.maximumBodyPenetration > 0.015);
  assert(polyDepth(new Vector3(0, 0.5, 0)) === 0);
  const shifted = measureDumbbells(
    points,
    { left: new Matrix4().makeTranslation(0, 0.1, 0) },
    domains,
  );
  assert(shifted.maximumGripGap > 0.008);
});
