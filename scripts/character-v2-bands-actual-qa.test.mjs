import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  assertEncodedBandNormals,
  assertCertifiedActualAsset,
} from './character-v2-band-normal-codec.mjs';
const folder = 'pipeline/character-v2/catalog-v2-bands-2/';
const manifest = JSON.parse(await readFile(folder + 'manifest.json', 'utf8'));
test('successor preserves the complete frozen checker body except exact native-normal representation gate', async () => {
  const frozen = await readFile('scripts/character-v2-bands-qa.mjs', 'utf8'),
    actual = await readFile('scripts/character-v2-bands-actual-qa.mjs', 'utf8');
  const body = (s) =>
    s.slice(
      s.indexOf('export async function validateBand('),
      s.indexOf('\nif (\n  process.argv[1]'),
    );
  const original = body(frozen),
    start = original.indexOf(
      '  for (let i = 0; i < mapping.length; i++)\n    assert(',
    ),
    end = original.indexOf('  const props =', start);
  assert(start > 0 && end > start);
  const expected =
    original.slice(0, start) +
    '  assertEncodedBandNormals(id, band);\n' +
    original.slice(end);
  assert.equal(
    body(actual).replace('    normalCodecEvidence,\n', ''),
    expected,
    'Physical/body/morph/loop gates drifted from frozen checker',
  );
});
test('all six current actual normal proofs reject explicitly; absent certificate is not a test-import failure', async () => {
  for (const row of manifest.selection) {
    const bytes = await readFile(folder + row.id + '.glb');
    const g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    );
    assert.throws(
      () => assertCertifiedActualAsset(row.id, bytes),
      /Normal proof rejected: 24 nonzero Float32/,
    );
    assert.throws(
      () =>
        assertEncodedBandNormals(
          row.id,
          g.scene.getObjectByName('elastic_band'),
        ),
      /Normal proof rejected: 24 nonzero Float32/,
    );
  }
});
