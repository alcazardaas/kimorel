import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { Vector3, Quaternion } from 'three';
import {
  attachmentIds,
  attachmentDomains,
  boxDepth,
  onBoxSurface,
  attachmentPreflight,
} from './character-v2-band-attachments-preflight.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
const planPath = 'pipeline/character-v2/band-attachments-plan.json';
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('seven complete121-frame physical preflights reproduce, six ready and rejected cuff preserved', async () => {
  const plan = JSON.parse(await readFile(planPath, 'utf8'));
  assert.equal(plan.results.length, 7);
  assert.equal(plan.selection.length, 6);
  for (const [path, hash] of Object.entries(plan.sources))
    assert.equal(
      sha(await readFile(path)),
      hash,
      'Frozen preflight binding ' + path,
    );
  for (const row of plan.results) {
    const actual = await attachmentPreflight(row.id, { rootY: row.rootY });
    const { rootDerivation, ...measured } = row;
    assert.equal(row.rootY, (rootDerivation.lower + rootDerivation.upper) / 2);
    assert.deepEqual(actual, measured);
  }
});

test('distal lower-leg field includes native mixed shin/foot weights, not opposite or upper limbs or proximal pure foot', async () => {
  const v = await bandVirtual('band-hip-adduction'),
    mesh = v.mesh;
  const spec = profiles['band-hip-adduction'].elasticBand.attachments;
  const ids = attachmentDomains(mesh, spec)[0],
    i = ids[0];
  const joints = mesh.geometry.attributes.skinIndex,
    weights = mesh.geometry.attributes.skinWeight;
  const index = (name) => mesh.skeleton.bones.findIndex((b) => b.name === name);
  const savedJ = [0, 1, 2, 3].map((k) => joints.getComponent(i, k)),
    savedW = [0, 1, 2, 3].map((k) => weights.getComponent(i, k));
  joints.setXYZW(
    i,
    index('right_shin'),
    index('right_foot'),
    index('pelvis'),
    index('root'),
  );
  weights.setXYZW(i, 0.45, 0.45, 0.1, 0);
  assert(
    attachmentDomains(mesh, spec)[0].includes(i),
    'Mixed lower-leg influences must remain in distal field',
  );
  joints.setXYZW(
    i,
    index('left_shin'),
    index('left_foot'),
    index('pelvis'),
    index('root'),
  );
  assert(!attachmentDomains(mesh, spec)[0].includes(i));
  joints.setXYZW(
    i,
    index('right_upper_arm'),
    index('right_forearm'),
    index('pelvis'),
    index('root'),
  );
  assert(!attachmentDomains(mesh, spec)[0].includes(i));
  joints.setXYZW(i, index('right_foot'), 0, 0, 0);
  weights.setXYZW(i, 1, 0, 0, 0);
  assert(
    !attachmentDomains(
      mesh,
      profiles['band-terminal-knee-extension'].elasticBand.attachments,
    )[0].includes(i),
    'Distal field is not a proximal knee field',
  );
  joints.setXYZW(i, ...savedJ);
  weights.setXYZW(i, ...savedW);
  const names = mesh.skeleton.bones.map((b) => b.name);
  for (const b of mesh.skeleton.bones)
    if (['right_shin', 'right_foot'].includes(b.name))
      b.name = 'excluded_' + b.name;
  assert.throws(
    () => attachmentDomains(mesh, spec),
    /Missing native anatomical/,
  );
  mesh.skeleton.bones.forEach((b, k) => (b.name = names[k]));
  v.close();
});

test('exact cuff solid/surface predicates reject interior marker and preserve original millimetres', () => {
  const box = [0, 0, 0, 0.2, 0.1, 0.3];
  assert.equal(boxDepth(new Vector3(0, 0, 0), box), 0.05);
  assert.equal(boxDepth(new Vector3(0.2, 0, 0), box), 0);
  assert(onBoxSurface(new Vector3(0.1, 0, 0), [box]));
  assert(!onBoxSurface(new Vector3(0, 0, 0), [box]));
  assert(!onBoxSurface(new Vector3(0.101, 0, 0), [box]));
});

test('independent canonical Python source matches all121 JS semantic transforms/endpoints and sample permutations', async () => {
  const python = `import importlib.util,json\nfrom pathlib import Path\np=Path('pipeline/character-v2/band_attachments.py')\ns=importlib.util.spec_from_file_location('cross_source',p);h=importlib.util.module_from_spec(s);s.loader.exec_module(h)\nprint(json.dumps({id:{'frames':h.c.frames(id),'equipment':h.equipment_frames(id)} for id in h.IDS}))`;
  const canonical = JSON.parse(
    execFileSync('python3', ['-c', python], {
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      maxBuffer: 12 * 1024 * 1024,
    }),
  );
  for (const id of attachmentIds) {
    const v = await bandVirtual(id),
      reference = [];
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30),
        row = canonical[id].frames[f];
      for (const [name, joint] of Object.entries(row.joints)) {
        const bone = v.source.scene.getObjectByName(name);
        if (!bone) continue;
        assert(
          bone
            .getWorldPosition(new Vector3())
            .distanceTo(new Vector3(...joint.position)) < 2e-6,
          'Canonical position ' + id + name,
        );
        assert(
          1 -
            Math.abs(
              bone
                .getWorldQuaternion(new Quaternion())
                .normalize()
                .dot(new Quaternion(...joint.rotation).normalize()),
            ) <
            1e-10,
          'Canonical quaternion ' + id + name,
        );
      }
      for (const [i, key] of ['start', 'end'].entries())
        assert(
          v.source.scene
            .getObjectByName('band_endpoint_' + i)
            .getWorldPosition(new Vector3())
            .distanceTo(new Vector3(...canonical[id].equipment[f][key])) < 2e-6,
        );
      reference.push(sha(new Float64Array(points.flatMap((p) => p.toArray()))));
    }
    for (const order of [
      Array.from({ length: 121 }, (_, i) => 120 - i),
      Array.from({ length: 121 }, (_, i) => (37 * i) % 121),
    ])
      for (const f of order)
        assert.equal(
          sha(new Float64Array(v.sample(f / 30).flatMap((p) => p.toArray()))),
          reference[f],
          id + ' sample order',
        );
    v.close();
  }
});

test('closed anchor-box separation detects face crossings and near-wall gaps', async () => {
  const { triangleBoxDistance } =
    await import('./character-v2-band-attachments-preflight.mjs');
  const box = [-1, 1, -1, 1, -1, 1];
  assert.equal(
    triangleBoxDistance(
      [new Vector3(-2, 0, 0), new Vector3(2, 0, 0), new Vector3(0, 2, 0)],
      box,
    ),
    0,
  );
  assert(
    triangleBoxDistance(
      [
        new Vector3(1.001, 0, 0),
        new Vector3(1.001, 0.1, 0),
        new Vector3(1.001, 0, 0.1),
      ],
      box,
    ) < 0.002,
  );
  assert(
    triangleBoxDistance(
      [
        new Vector3(1.003, 0, 0),
        new Vector3(1.003, 0.1, 0),
        new Vector3(1.003, 0, 0.1),
      ],
      box,
    ) > 0.002,
  );
});
