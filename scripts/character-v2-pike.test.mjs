import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Quaternion, Vector3 } from 'three';
import {
  pikeId,
  pikeJoints,
  pikeVirtual,
} from './character-v2-pike-virtual.mjs';
import {
  derivePike,
  fixedPikeRoot,
  reachInterval,
  reserve,
} from './character-v2-pike-preflight.mjs';
import { virtualRetarget } from './character-v2-virtual-retarget.mjs';
import { pinnedKnee } from './character-v2-support-root-virtual.mjs';
import { adjustSource, pikeFolder } from './character-v2-pike-qa-v2.mjs';
import { measureSupportRoot } from './character-v2-support-root-preflight.mjs';
const plan = JSON.parse(await readFile('pipeline/character-v2/pike-plan.json'));
const correction = plan.results[0];
test('exact fixed-root and strict two-link reach bounds reject missing domains and unreachable targets', () => {
  assert.equal(pikeFolder, 'pipeline/character-v2/catalog-v2-pike-1/');
  assert.equal(plan.schema, 'kimorel.pike-preflight/v1');
  assert.equal(reserve, 0.00002);
  assert.throws(() => fixedPikeRoot([{ y: 0 }], {}, new Set()), /Empty/);
  assert.throws(
    () =>
      fixedPikeRoot(
        [{ y: 0 }],
        { 'palm:left_hand': [1], 'palm:right_hand': [0] },
        new Set([0]),
      ),
    /Palms/,
  );
  assert.throws(
    () =>
      reachInterval(
        new Vector3(0, 0, 0),
        new Vector3(1, 0, 0),
        new Vector3(2, 0, 0),
      ),
    /reach/,
  );
  assert.throws(
    () =>
      pinnedKnee(
        new Vector3(),
        new Vector3(0, 1, 0),
        new Vector3(0, 2, 0),
        -10,
      ),
    /unreachable/,
  );
});
test('full121 analytic interval and exact bilateral source-plane IK reproduce one correction', async () => {
  assert(
    isDeepStrictEqual(await derivePike(), correction),
    'Complete pike preflight drift',
  );
  assert.equal(correction.samples, 121);
  assert.equal(correction.edges, 78222);
  assert.deepEqual(correction.failures, []);
  assert(correction.minimumReachMargin > reserve);
  assert(
    correction.originalRootInterval.lower >
      correction.originalRootInterval.upper,
  );
  assert.equal(correction.morphReference, 'original-canonical-before-IK');
});
test('Python and JS agree all121 joints, original-morph reference, pinned ankles and source restore', async () => {
  const native = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        "import importlib.util,json;s=importlib.util.spec_from_file_location('r','pipeline/character-v2/pike_contact.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(json.dumps({'old':m.CANONICAL_FRAMES(m.IDS[0]),'new':m.frames(m.IDS[0])}))",
      ],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    ),
  );
  const v = await virtualRetarget(pikeId);
  try {
    for (let f = 0; f <= 120; f++) {
      v.sample(f / 30);
      const { joints, chains } = pikeJoints(v.source.scene, correction.rootY);
      for (const [name, j] of joints) {
        const n = native.new[f].joints[name],
          old = native.old[f].joints[name];
        assert(
          j.position.distanceTo(new Vector3(...n.position)) < 2e-6,
          'Canonical position ' + name,
        );
        assert(
          1 -
            Math.abs(
              j.rotation
                .clone()
                .normalize()
                .dot(new Quaternion(...n.rotation).normalize()),
            ) <
            2e-12,
          'Canonical WORLD orientation ' + name,
        );
        if (name.endsWith('_foot')) assert.deepEqual(n, old);
      }
      for (const c of chains) {
        assert(Math.abs(c.hip.distanceTo(c.knee) - c.upper) < 1e-12);
        assert(Math.abs(c.knee.distanceTo(c.foot) - c.lower) < 1e-12);
      }
      assert.deepEqual(native.old[f].morphWeights, native.new[f].morphWeights);
      const before = v.source.scene
        .getObjectsByProperty('isBone', true)
        .map((b) => [
          b,
          b.position.clone(),
          b.quaternion.clone(),
          b.scale.clone(),
        ]);
      const restore = adjustSource(v.source, correction);
      for (const [b] of before) {
        const j = joints.get(b.name);
        assert(
          b.getWorldPosition(new Vector3()).distanceTo(j.position) < 1e-12,
        );
      }
      restore();
      for (const [b, p, q, s] of before) {
        assert.deepEqual(b.position, p);
        assert.deepEqual(b.quaternion.toArray(), q.toArray());
        assert.deepEqual(b.scale, s);
      }
    }
  } finally {
    v.close();
  }
});
test('phase reordering retains source morph cache and allskin points; wrong root reaches physical rejection', async () => {
  const v = await pikeVirtual(pikeId, correction.rootY);
  try {
    const references = new Map();
    for (const f of [0, 30, 60, 90, 120])
      references.set(
        f,
        v.sample(f / 30).map((p) => p.toArray()),
      );
    for (const f of [120, 60, 0, 90, 30, 0])
      assert(
        isDeepStrictEqual(
          v.sample(f / 30).map((p) => p.toArray()),
          references.get(f),
        ),
        'Repeated source drift',
      );
  } finally {
    v.close();
  }
  const bad = await measureSupportRoot(pikeId, await pikeVirtual(pikeId, 0));
  assert(
    bad.failures.some((x) => x.includes('Physical support')),
    'Wrong root was not physically rejected',
  );
});
test('actual core retains the verified pre-IK ORIGINAL source envelope contract', async () => {
  const qa = await readFile('scripts/character-v2-pike-qa.mjs', 'utf8');
  assert(qa.includes("from './character-v2-load-stance-core-qa.mjs'"));
  const core = await readFile(
    'scripts/character-v2-load-stance-core-qa.mjs',
    'utf8',
  );
  assert(
    core.indexOf('const originalSourceEnvelope') <
      core.indexOf('const restoreSource = sourceAdjust'),
  );
  assert(core.includes('Object.entries(originalSourceEnvelope)'));
});
