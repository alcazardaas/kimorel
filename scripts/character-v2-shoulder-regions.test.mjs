import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import {
  ownership,
  derive,
  clipPlane,
  constrainPolygon,
  solveStored,
  coefficients,
  maxStrength,
  tangent,
} from './character-v2-shoulder-regions.mjs';
import {
  bodyRaw,
  vertexReserve,
  nativeLookup,
} from './character-v2-shoulder-regions-feasibility.mjs';
test('native semantic ownership is complementary C1 and preserves tiny existing slots', () => {
  assert.deepEqual(ownership({ chest: 1 }, 'left'), [1, 0]);
  assert.deepEqual(ownership({ left_upper_arm: 1 }, 'left'), [0, 1]);
  assert.deepEqual(
    ownership({ chest: 0.5, left_upper_arm: 0.5 }, 'left'),
    [0.5, 0.5],
  );
  const w = { chest: 0.1, left_upper_arm: 0.9, left_clavicle: 1e-17 };
  for (const t of [0, 0.2, 0.9])
    for (const a of [0, 0.3, 0.8]) {
      const r = derive([0.205, 1.303, 0], w, t, a);
      assert.deepEqual(Object.keys(r), Object.keys(w));
      assert(Object.values(r).every((x) => x > 0));
      assert(Math.abs(Object.values(r).reduce((a, b) => a + b, 0) - 1) < 1e-14);
    }
  assert.deepEqual(derive([0, 1, 0], w, 0.5, 0.5), w);
  assert.throws(() => derive([0.2, 1.3, 0], w, NaN, 0));
});
test('convex necessary halfplanes prove empty constraints without choosing a body candidate', () => {
  const box = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    q = { A: [0], T: [1], U: [0], R: 0.2, witness: { name: 'x<=.2' } },
    r = constrainPolygon(box, q);
  assert(r.poly.length);
  assert.equal(
    constrainPolygon(r.poly, { A: [-1], T: [1], U: [0], R: 0.2 }).poly.length,
    0,
  );
  assert.equal(clipPlane(box, 1, 0, -1).length, 0);
  const feasible = solveStored(box, [q]);
  assert.equal(feasible.status, 'feasible-mathematical-witness');
  assert(feasible.point[0] <= 0.2);
});
test('all neutral active vertices agree with independent Python; baseline and tiny raw slots preserved', async () => {
  const raw = bodyRaw(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
  );
  const proof = JSON.parse(
    await readFile(
      'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
    ),
  );
  const reference = new Map(
    proof.records.map((r) => [r.position.join(','), r.weights]),
  );
  const baselineProof = JSON.parse(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/native-weight-proof.json',
    ),
  );
  const baseline = new Map(
    baselineProof.records.map((r) => [r.position.join(','), r.weights]),
  );
  const rows = raw.positions
    .map((p, i) => ({ p, w: reference.get(p.join(',')), i }))
    .filter(({ p, w }) => {
      const c = coefficients(p, w);
      return c.torso + c.arm > 0;
    });
  assert.equal(rows.length, 1114);
  const pairs = [
    [0, 0],
    [0.25, 0.75],
    [maxStrength, maxStrength],
  ];
  const source = `import json,sys,importlib.util
s=importlib.util.spec_from_file_location('r','pipeline/character-v2/shoulder_regions.py')
h=importlib.util.module_from_spec(s);s.loader.exec_module(h)
d=json.load(sys.stdin)
print(json.dumps([{'c':h.coefficients(r['p'],r['w']),'w':[h.derive(r['p'],r['w'],*q)for q in d['pairs']]}for r in d['rows']]))`;
  const result = spawnSync('python3', ['-B', '-c', source], {
    input: JSON.stringify({ rows, pairs }),
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stderr);
  const python = JSON.parse(result.stdout);
  let tiny = 0;
  rows.forEach(({ p, w, i }, index) => {
    // The existing file is restored from Blender's F32 native proof and then
    // normalized once by the exporter. It is not fround(the ideal derivation).
    const stored = baseline.get(p.join(',')) ?? w;
    const storedSum = Object.keys(stored)
      .sort()
      .reduce((s, name) => s + stored[name], 0);
    for (const [name, value] of Object.entries(stored))
      assert.equal(Math.fround(value / storedSum), raw.weights[i][name]);
    const c = coefficients(p, w);
    for (const k of ['baseline', 'torso', 'arm'])
      assert(Math.abs(c[k] - python[index].c[k]) <= 8 * Number.EPSILON);
    assert.equal(c.side, python[index].c.side);
    pairs.forEach(([t, a], j) => {
      const observed = derive(p, w, t, a),
        expected = python[index].w[j];
      assert.deepEqual(Object.keys(observed).sort(), Object.keys(w).sort());
      for (const [name, value] of Object.entries(observed)) {
        assert(Math.abs(value - expected[name]) <= 8 * Number.EPSILON);
        assert(
          Number.isFinite(Math.fround(value)) && Math.fround(value) > 0,
          'Tiny positive slot erased',
        );
      }
      const names = Object.keys(observed).sort();
      const S = Object.values(observed).reduce((a, b) => a + b, 0);
      const nativeF32 = names.map((name) => Math.fround(observed[name]));
      const nativeSum = nativeF32.reduce((a, b) => a + b, 0);
      const exported = nativeF32.map((value) => Math.fround(value / nativeSum));
      const exportSum = exported.reduce((a, b) => a + b, 0);
      const loaded = exported.map((value) => Math.fround(value / exportSum));
      const L1 = loaded.reduce(
        (sum, value, k) => sum + Math.abs(value - observed[names[k]] / S),
        0,
      );
      assert(
        L1 <= vertexReserve(S, names.length, 1, 0, true),
        'Three-stage Float32 reserve underestimated',
      );
    });
    tiny += Object.values(w).filter((v) => v < 1e-4).length;
  });
  assert(tiny > 90);
});
test('raw body comparison rejects pre-loader corruption and uses body skin independently of bands', async () => {
  const bytes = await readFile(
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
  );
  assert.equal(bodyRaw(bytes).positions.length, 26939);
  const band = bodyRaw(
    await readFile(
      'pipeline/character-v2/catalog-v2-band-attachments-2/band-pallof-press.glb',
    ),
  );
  assert.deepEqual(band, bodyRaw(bytes));
  const changed = Buffer.from(bytes);
  changed.writeUInt32LE(1, 8);
  assert.throws(() => bodyRaw(changed));
  const proof = JSON.parse(
    await readFile(
      'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
    ),
  );
  assert.equal(proof.records.length, 26545);
  assert.equal(nativeLookup(proof.records).size, 26545);
  assert.throws(
    () =>
      nativeLookup([
        { position: [0, 0, 0], weights: { chest: 1 } },
        { position: [0, 0, 0], weights: { left_upper_arm: 1 } },
      ]),
    /Conflicting duplicate/,
  );
});
test('necessary planes are outward padded and a conservative reserve cannot widen the6x limit', () => {
  const q = { A: [0.2, 0.1, 0], T: [1, 0.1, 0.3], U: [0.2, 1, 0.1], R: 0.5 };
  const plane = tangent(q, [0.8, 0.8]);
  for (let t = 0; t <= 1; t += 0.05)
    for (let u = 0; u <= 1; u += 0.05) {
      const norm = Math.hypot(
        ...q.A.map((v, i) => v + t * q.T[i] + u * q.U[i]),
      );
      if (norm <= q.R) assert(plane.a * t + plane.b * u <= plane.c);
    }
  assert(plane.padding > 0);
  assert.throws(() => tangent({ ...q, R: -1 }, [0, 0]));
  const error = vertexReserve(1, 4, 2, 1, true);
  assert(error > 0 && error < 1e-6);
  assert(0.006 - error < 0.006);
});
