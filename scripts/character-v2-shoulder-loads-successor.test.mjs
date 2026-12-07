import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { format } from 'prettier';
import { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateRigidProps } from './character-v2-shoulder-loads-rigid-v2.mjs';
import { validateRigidProps as originalRigidProps } from './character-v2-rigid-props-qa.mjs';
import { shoulderLoadsReport } from './character-v2-shoulder-loads-report-v2.mjs';
import { profiles } from './character-v2-loaded-contracts.mjs';
const folder = 'pipeline/character-v2/catalog-v2-shoulder-loads-1/';
const pretty = (s) =>
  format(s, { parser: 'babel', singleQuote: true, trailingComma: 'all' });
test('successor preserves all rigid predicates and repairs only filtered inventory plus real scene identity', async () => {
  const rigid = await readFile(
    'scripts/character-v2-rigid-props-qa.mjs',
    'utf8',
  );
  assert.equal(
    await pretty(
      await readFile(
        'scripts/character-v2-shoulder-loads-rigid-v2.mjs',
        'utf8',
      ),
    ),
    await pretty(
      rigid
        .replace(
          '.filter((m) => !m.isSkinnedMesh);',
          ".filter((m) => !m.isSkinnedMesh && m.userData.kimorelLoadKind !== 'dumbbell');",
        )
        .replace(
          "assert.equal(object.parent, scene, 'Rigid prop must be scene-root');",
          "assert(object.parent === scene, 'Rigid prop must be scene-root');",
        ),
    ),
  );
  let supported = await readFile(
    'scripts/character-v2-shoulder-loads-supported.mjs',
    'utf8',
  );
  supported = supported.replace(
    "'./character-v2-rigid-props-qa.mjs'",
    "'./character-v2-shoulder-loads-rigid-v2.mjs'",
  );
  for (const [prefix, suffix] of [
    ['    {\n      getObjectsByProperty:', '    profile,\n  );'],
    [
      '        {\n          getObjectsByProperty:',
      '        profile,\n      );',
    ],
  ]) {
    const a = supported.indexOf(prefix),
      b = supported.indexOf(suffix, a);
    assert(a >= 0 && b > a);
    supported =
      supported.slice(0, a) +
      prefix.split('{')[0] +
      'g.scene,\n' +
      supported.slice(b);
  }
  assert.equal(
    await pretty(
      await readFile(
        'scripts/character-v2-shoulder-loads-supported-v2.mjs',
        'utf8',
      ),
    ),
    await pretty(supported),
  );
  assert.equal(
    await readFile('scripts/character-v2-shoulder-loads-report-v2.mjs', 'utf8'),
    (
      await readFile('scripts/character-v2-shoulder-loads-report.mjs', 'utf8')
    ).replace(
      "'./character-v2-shoulder-loads-supported.mjs'",
      "'./character-v2-shoulder-loads-supported-v2.mjs'",
    ),
  );
});
test('original scene wrapper failure remains reproducible on exact native bench; successor actual two loads pass all121 gates', async () => {
  const bytes = await readFile(folder + 'dumbbell-pullover.glb');
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  // Retain the actual bench geometry/metadata, not the enormous unrelated rig.
  const scene = new Group();
  const bench = g.scene.getObjectByName('equipment_flat-bench');
  scene.add(bench);
  const profile = profiles['dumbbell-pullover'];
  assert.deepEqual(originalRigidProps(scene, profile), { rigidProps: 1 });
  const wrapper = {
    getObjectsByProperty: (...args) =>
      scene
        .getObjectsByProperty(...args)
        .filter((m) => m.userData.kimorelLoadKind !== 'dumbbell'),
    getObjectByName: (...args) => scene.getObjectByName(...args),
  };
  assert.throws(
    () => originalRigidProps(wrapper, profile),
    /Rigid prop must be scene-root/,
  );
  assert.deepEqual(validateRigidProps(scene, profile), { rigidProps: 1 });
  const result = await shoulderLoadsReport();
  assert.equal(result.results.length, 2);
  for (const row of result.results) {
    assert.deepEqual(row.failures, []);
    assert.equal(row.core.samples, 121);
    assert.equal(row.core.testedEdges, 78222);
  }
});
test('actual rigid support rejects reparenting, undeclared meshes and missing geometry without weakening identity', async () => {
  const bytes = await readFile(folder + 'dumbbell-pullover.glb');
  const g = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const scene = new Group(),
    p = profiles['dumbbell-pullover'],
    object = g.scene.getObjectByName('equipment_flat-bench');
  scene.add(object);
  assert.deepEqual(validateRigidProps(scene, p), { rigidProps: 1 });
  const nested = new Group();
  scene.add(nested);
  nested.add(object);
  assert.throws(
    () => validateRigidProps(scene, p),
    /Rigid prop must be scene-root/,
  );
  scene.add(object);
  scene.remove(nested);
  const extra = object.clone();
  extra.name = 'undeclared-support';
  scene.add(extra);
  assert.throws(
    () => validateRigidProps(scene, p),
    /undeclared rigid prop mesh/,
  );
  scene.remove(extra);
  scene.remove(object);
  assert.throws(
    () => validateRigidProps(scene, p),
    /undeclared rigid prop mesh/,
  );
});
