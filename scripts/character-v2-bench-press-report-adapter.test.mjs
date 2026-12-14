/** Native-layout/report boundary corrections; no source-bound or asset mutations. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as original from './character-v2-bench-press-qa.mjs';
import * as actual from './character-v2-bench-press-actual-qa.mjs';
import * as frozenContact from './character-v2-bench-press.mjs';
import * as nativeContact from './character-v2-bench-press-native-contact.mjs';
const file =
  'pipeline/character-v2/catalog-v2-bench-press-1/barbell-bench-press.glb';
const bytes = await readFile(file);
const load = () =>
  new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
function imports(text) {
  return [...text.matchAll(/^import\s+([\s\S]*?)\s+from\s+'([^']+)';/gm)]
    .map((m) => ({
      path: m[2],
      names: m[1]
        .replace(/[{}\s]/g, '')
        .split(',')
        .filter(Boolean)
        .sort(),
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
const stripImports = (text) =>
  text.replace(/^import\s+[\s\S]*?\s+from\s+'[^']+';\n/gm, '');
test('all frozen actual checks execute unchanged except the explicit contact import boundary', async () => {
  for (const name of [
    'validateActual',
    'validateBinding',
    'assertManifestIdentity',
    'declaration',
  ])
    assert.equal(actual[name].toString(), original[name].toString());
  assert.equal(
    nativeContact.chestContact.toString(),
    frozenContact.chestContact.toString(),
  );
  assert.equal(
    nativeContact.measure.toString(),
    frozenContact.measure.toString(),
  );
  const before = await readFile(
      'scripts/character-v2-bench-press-qa.mjs',
      'utf8',
    ),
    after = await readFile(
      'scripts/character-v2-bench-press-actual-qa.mjs',
      'utf8',
    );
  assert.equal(stripImports(after), stripImports(before));
  const expected = imports(before);
  expected.find((r) => r.path === './character-v2-bench-press.mjs').names =
    expected
      .find((r) => r.path === './character-v2-bench-press.mjs')
      .names.filter((n) => n !== 'measure');
  expected.push({
    path: './character-v2-bench-press-native-contact.mjs',
    names: ['measure'],
  });
  expected.sort((a, b) => a.path.localeCompare(b.path));
  assert.deepEqual(imports(after), expected);
  const oldDriver = await readFile(
      'scripts/character-v2-bench-press-report.mjs',
      'utf8',
    ),
    newDriver = await readFile(
      'scripts/character-v2-bench-press-actual-report.mjs',
      'utf8',
    );
  assert.equal(
    newDriver,
    oldDriver
      .replace("      'bench-press',", "      'barbell-bench-press',")
      .replace(
        "from './character-v2-bench-press-qa.mjs'",
        "from './character-v2-bench-press-actual-qa.mjs'",
      ),
  );
  await assert.rejects(
    original.validateActual('bench-press', Buffer.alloc(0)),
    /Unsupported bench-press actual/,
  );
});
test('actual normal-split finite closed shaft retains caps/side geometry and rejects corruption', async () => {
  const g = await load(),
    bar = g.scene.getObjectByName('barbell');
  assert.equal(bar.geometry.attributes.position.count, 216);
  assert.equal(bar.geometry.index.count, 396);
  assert(
    Math.abs(
      nativeContact.shaftSurfaceDistance(new Vector3(0.8, 0, 0), bar) - 0.05,
    ) < 1e-8,
  );
  assert(
    nativeContact.shaftSurfaceDistance(new Vector3(0.8, 0, 0), bar) > 0.035,
  );
  assert(
    nativeContact.shaftSurfaceDistance(new Vector3(0.75, 0, 0), bar) < 1e-8,
  );
  assert(
    nativeContact.shaftSurfaceDistance(new Vector3(0, 0.012, 0), bar) < 1e-8,
  );
  for (const kind of [
    'left-cap',
    'right-cap',
    'side',
    'malformed-index',
    'empty-selection',
  ]) {
    const b = (await load()).scene.getObjectByName('barbell'),
      a = b.geometry.attributes.position,
      index = b.geometry.index;
    if (kind === 'malformed-index') index.array[0] = a.count;
    else if (kind === 'empty-selection')
      for (let i = 0; i < a.count; i++) a.array[i * 3] = 0;
    else {
      let target = -1;
      for (let t = 0; t < index.count; t += 3) {
        const x = [0, 1, 2].map((k) => a.getX(index.getX(t + k)));
        if (
          (kind === 'left-cap' && x.every((v) => v === -0.75)) ||
          (kind === 'right-cap' && x.every((v) => v === 0.75)) ||
          (kind === 'side' &&
            x.every((v) => v === -0.75 || v === 0.75) &&
            x.some((v) => v === -0.75) &&
            x.some((v) => v === 0.75))
        ) {
          target = t;
          break;
        }
      }
      assert(target >= 0);
      const values = Array.from(index.array).filter(
        (_, i) => i < target || i >= target + 3,
      );
      index.array = index.array.constructor.from(values);
      index.count = values.length;
    }
    assert.throws(() => nativeContact.shaftSurfaceDistance(new Vector3(), b));
  }
});
test('canonical-ID driver reproduces the complete actual report without altering native bytes', () => {
  const result = execFileSync(
    process.execPath,
    ['scripts/character-v2-bench-press-actual-report.mjs', '--check'],
    { encoding: 'utf8' },
  );
  assert.match(result, /actual-engineering-pass/);
});
