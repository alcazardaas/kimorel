import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { format } from 'prettier';
import {
  assertShoulderLoadReference,
  reference,
  shoulderLoadIds,
  fixedBaselineDomains,
} from './character-v2-shoulder-loads-reference.mjs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Vector3 } from 'three';
const pretty = (s) =>
  format(s, { parser: 'babel', singleQuote: true, trailingComma: 'all' });
test('new core changes ONLY explicit actual-native reference authority; original source/morph/6x/contact predicates retained', async () => {
  const old = await readFile(
      'scripts/character-v2-shoulder-candidate-core.mjs',
      'utf8',
    ),
    actual = await readFile(
      'scripts/character-v2-shoulder-loads-core.mjs',
      'utf8',
    );
  assert.equal(
    actual,
    old.replace(
      "import { assertCandidateFromBase } from './character-v2-shoulder-candidate.mjs';",
      "import { assertShoulderLoadReference as assertCandidateFromBase } from './character-v2-shoulder-loads-reference.mjs';",
    ),
  );
});
test('new two-ID physical adapters retain original complete predicates, narrow selection, change reference and freeze baseline domains only', async () => {
  for (const family of ['supported', 'shared']) {
    let expected = await readFile(
      `scripts/character-v2-${family}-loads-qa.mjs`,
      'utf8',
    );
    expected = expected.slice(
      0,
      expected.indexOf(
        'export async function ' +
          (family === 'shared'
            ? 'validateSharedBinding'
            : 'validateSupportedBinding'),
      ),
    );
    expected = expected
      .replace("import { pathToFileURL } from 'node:url';\n", '')
      .replace(
        "from './character-v2-catalog-qa.mjs'",
        "from './character-v2-shoulder-loads-core.mjs'",
      )
      .replace(
        "import { bodyFile } from './character-v2-virtual-retarget.mjs';",
        "import { shoulderLoadBody as bodyFile } from './character-v2-shoulder-loads-reference.mjs';",
      );
    expected = expected
      .replace("import { createHash } from 'node:crypto';\n", '')
      .replace(
        "const sha = (b) => createHash('sha256').update(b).digest('hex');\n",
        '',
      );
    expected =
      "import { fixedBaselineDomains } from './character-v2-shoulder-loads-reference.mjs';\n" +
      expected;
    if (family === 'supported')
      expected = expected
        .replace(
          "assert(supportedLoadIds.includes(id), 'Unsupported standing load contract');",
          "assert(id === 'dumbbell-pullover' && supportedLoadIds.includes(id), 'Unsupported standing load contract');",
        )
        .replace(
          '  const report = await measureSupportedLoad(id, v);',
          '  await fixedBaselineDomains(v);\n  const report = await measureSupportedLoad(id, v);',
        );
    else
      expected = expected
        .replace(
          "assert(sharedIds.includes(id), 'Unsupported shared load');",
          "assert(id === 'barbell-overhead-press' && rootY === 0 && sharedIds.includes(id), 'Unsupported shared load');",
        )
        .replace(
          '  const report = await measureShared(id, v, { rootY });',
          '  await fixedBaselineDomains(v);\n  const report = await measureShared(id, v, { rootY });',
        );
    assert.equal(
      await pretty(
        await readFile(
          `scripts/character-v2-shoulder-loads-${family}.mjs`,
          'utf8',
        ),
      ),
      await pretty(expected),
    );
  }
});
test('actual-neutral raw authority rejects position/tiny-weight mutations and wrong body or unselected IDs', async () => {
  const r = await reference();
  for (const id of shoulderLoadIds)
    await assertShoulderLoadReference(id, r.bytes, r.bytes);
  await assert.rejects(
    assertShoulderLoadReference('dead-bug', r.bytes, r.bytes),
  );
  await assert.rejects(
    assertShoulderLoadReference(
      shoulderLoadIds[0],
      r.bytes,
      Buffer.from('wrong'),
    ),
  );
  const doc = JSON.parse(r.bytes.subarray(20, 20 + r.bytes.readUInt32LE(12))),
    start = 28 + r.bytes.readUInt32LE(12),
    node = doc.nodes.find(
      (n) => n.skin !== undefined && doc.skins[n.skin].joints.length === 50,
    ),
    p = doc.meshes[node.mesh].primitives[0];
  for (const name of ['POSITION', 'WEIGHTS_0']) {
    const a = doc.accessors[p.attributes[name]],
      v = doc.bufferViews[a.bufferView],
      b = Buffer.from(r.bytes);
    b[start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0)] ^= 1;
    await assert.rejects(
      assertShoulderLoadReference(shoulderLoadIds[0], b, r.bytes),
    );
  }
});
test('baseline domain adapter samples exact candidate geometry, restores selectors even on failure, and closes with original arrays', async () => {
  const r = await reference(),
    g = await new GLTFLoader().parseAsync(
      r.bytes.buffer.slice(
        r.bytes.byteOffset,
        r.bytes.byteOffset + r.bytes.byteLength,
      ),
      '',
    ),
    mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    weights = mesh.geometry.attributes.skinWeight.array.slice(),
    joints = mesh.geometry.attributes.skinIndex.array.slice();
  g.scene.updateMatrixWorld(true);
  mesh.skeleton.update();
  const before = mesh.getVertexPosition(13095, new Vector3()),
    v = {
      mesh,
      sample() {
        assert.deepEqual(mesh.geometry.attributes.skinWeight.array, weights);
        assert.deepEqual(mesh.geometry.attributes.skinIndex.array, joints);
        return mesh.getVertexPosition(13095, new Vector3());
      },
      close() {},
    };
  await fixedBaselineDomains(v);
  assert.notDeepEqual(mesh.geometry.attributes.skinWeight.array, weights);
  assert.deepEqual(v.sample(0), before);
  assert.notDeepEqual(mesh.geometry.attributes.skinWeight.array, weights);
  v.close();
  assert.deepEqual(mesh.geometry.attributes.skinWeight.array, weights);
  const broken = {
    mesh,
    sample() {
      throw new Error('test-sampling-failure');
    },
    close() {},
  };
  await fixedBaselineDomains(broken);
  assert.throws(() => broken.sample(0), /test-sampling/);
  assert.notDeepEqual(mesh.geometry.attributes.skinWeight.array, weights);
  broken.close();
});
