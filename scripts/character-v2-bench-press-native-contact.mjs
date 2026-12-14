/** Native NORMAL-split boundary only; original actual finite geometry and all gates retained. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sharedDomains } from './character-v2-shared-load-physics.mjs';
import { bodyDatum, measureShared } from './character-v2-shared-preflight.mjs';
import { triangleDistance } from './barbell-qa.mjs';
import { dumbbellShape as orientedShape } from './character-v2-standing-loads-qa.mjs';
import { ids } from './character-v2-bench-press.mjs';
const bytes = await readFile('assets/equipment/barbell.glb');
const source = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
);
const expected = orientedShape(
  source.scene.getObjectsByProperty('isMesh', true)[0].geometry,
);
export function shaftSurfaceDistance(point, bar) {
  assert(bar?.isMesh && !bar.isSkinnedMesh, 'Missing physical original bar');
  assert.deepEqual(
    orientedShape(bar.geometry),
    expected,
    'Original oriented physical bar geometry/topology changed',
  );
  const a = bar.geometry.attributes.position,
    index = bar.geometry.index;
  assert(
    index && Number.isInteger(index.count) && index.count % 3 === 0,
    'Indexed closed original bar required',
  );
  let gap = Infinity,
    count = 0,
    left = 0,
    right = 0,
    sides = 0;
  for (let t = 0; t < index.count; t += 3) {
    const ii = [0, 1, 2].map((k) => index.getX(t + k));
    assert(
      ii.every((i) => Number.isInteger(i) && i >= 0 && i < a.count),
      'Malformed physical bar index',
    );
    const p = ii.map((i) => new Vector3().fromBufferAttribute(a, i));
    if (p.every((v) => v.x === -0.75 || v.x === 0.75)) {
      assert(
        p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).lengthSq() > 0,
        'Degenerate shaft triangle',
      );
      if (p.every((v) => v.x === -0.75)) left++;
      else if (p.every((v) => v.x === 0.75)) right++;
      else sides++;
      gap = Math.min(gap, triangleDistance(...p, point, point));
      count++;
    }
  }
  assert.deepEqual(
    { count, left, right, sides },
    { count: 44, left: 10, right: 10, sides: 24 },
    'Complete actual finite closed shaft triangles/caps required',
  );
  assert(Number.isFinite(gap), 'Finite closed shaft contact distance required');
  return gap;
}
export function chestContact(points, matrix, context, bar) {
  assert.equal(context.id, ids[0]);
  const patch = context.patches.chestFront;
  assert(patch.length > 0);
  const inv = matrix.clone().invert();
  let distance = Infinity,
    witness = -1;
  for (const i of patch) {
    assert(
      context.triangles.some(
        (t) =>
          t.ids.includes(i) &&
          points[t.ids[1]]
            .clone()
            .sub(points[t.ids[0]])
            .cross(points[t.ids[2]].clone().sub(points[t.ids[0]]))
            .lengthSq() > 0,
      ),
      'Contact witness must belong to a nondegenerate actual skin face',
    );
    assert(
      points[i] && Number.isFinite(points[i].x + points[i].y + points[i].z),
    );
    const d = shaftSurfaceDistance(points[i].clone().applyMatrix4(inv), bar);
    if (d < distance) {
      distance = d;
      witness = i;
    }
  }
  return {
    distance,
    witness,
    vertices: patch.length,
    triangles: context.triangles.filter((t) => t.domains.chestFront).length,
  };
}
export async function measure(v) {
  const context = sharedDomains(v.mesh, ids[0]),
    bar = v.actualExport
      ? v.actual.scene.getObjectByName('barbell')
      : v.source.scene.getObjectByName('barbell'),
    base = v.sample;
  assert.deepEqual(
    context.profile.barSurfaceContacts.map((r) => [r.from, r.to]),
    [
      [0, 0],
      [1, 1],
    ],
    'Unchanged bench contact phases required',
  );
  const contact = [];
  v.sample = (t) => {
    const points = base(t);
    if (t === 0 || t === 4) {
      const matrix = bar.matrixWorld.clone();
      if (!v.actualExport) matrix.elements[13] += bodyDatum;
      contact.push({ time: t, ...chestContact(points, matrix, context, bar) });
    }
    return points;
  };
  const result = await measureShared(ids[0], v);
  assert.deepEqual(
    contact.map((r) => r.time),
    [0, 4],
    'Both unchanged endpoint contact phases required',
  );
  const max = Math.max(...contact.map((r) => r.distance));
  result.historicalTriangleContact =
    result.maximumContactGap === Infinity
      ? 'unavailable-zero-fixed-domain-triangles'
      : result.maximumContactGap;
  result.failures = result.failures.filter((f) => f !== 'Bar/pad35mm contact');
  if (max > 0.035)
    result.failures.push(
      'Fixed chest-front vertex/finite closed shaft35mm contact',
    );
  result.maximumContactGap = max;
  result.fixedSurfaceContactWitnesses = contact;
  result.status = result.failures.length
    ? 'pending-not-exportable'
    : 'virtual-preflight-pass-not-exported';
  return result;
}
