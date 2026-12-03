import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { validateBand, bandsFolder } from './character-v2-bands-numeric-qa.mjs';
import { bandRaw } from './character-v2-band-raw-qa.mjs';
import {
  numericBandReport,
  numericReportPath,
} from './character-v2-bands-numeric-report.mjs';
test('entire physical validator is static frozen source except the explicit normal predicate substitution', async () => {
  const frozen = await readFile('scripts/character-v2-bands-qa.mjs', 'utf8'),
    current = await readFile(
      'scripts/character-v2-bands-numeric-qa.mjs',
      'utf8',
    );
  const start = frozen.indexOf(
      '  for (let i = 0; i < mapping.length; i++)\n    assert(',
    ),
    end = frozen.indexOf('  const props =', start);
  let expected =
    frozen.slice(0, start) +
    '  await assertNumericBandNormals(id, bytes);\n' +
    frozen.slice(end);
  expected = expected
    .slice(0, expected.indexOf('\nif (\n  process.argv[1]'))
    .replace("import { pathToFileURL } from 'node:url';\n", '');
  expected =
    "/** Numeric-value successor: physical validator unchanged except explicit normal proof substitution. */\nimport { assertNumericBandNormals } from './character-v2-band-normal-values.mjs';\n" +
    expected;
  assert.equal(current, expected + '\n');
});
test('actual six numeric-normal candidates reproduce new physical report without altering old failures', async () => {
  const report = await numericBandReport(),
    saved = JSON.parse(await readFile(numericReportPath, 'utf8'));
  assert.deepEqual(report, saved);
  assert.equal(report.results.length, 6);
});
test('actual body skin band endpoint weights trajectory anchor and normal corruption remain rejected', async () => {
  const manifest = JSON.parse(
      await readFile(bandsFolder + 'manifest.json', 'utf8'),
    ),
    id = 'band-chest-press',
    original = await readFile(bandsFolder + id + '.glb'),
    before = await readFile(bandsFolder + id + '-native-before-patch.glb');
  const options = {
    before,
    patchReport: manifest.bodyBytePatches[id],
    rootY: manifest.contactCorrections[id].rootY,
  };
  for (const name of [
    'bodySkin',
    'bandEndpointWeight',
    'bandEndpointIdentity',
    'normalValue',
    'trajectory',
    'anchor',
  ]) {
    const bytes = Buffer.from(original),
      raw = bandRaw(bytes);
    if (
      name === 'bodySkin' ||
      name === 'bandEndpointWeight' ||
      name === 'normalValue'
    ) {
      const a = raw.layout(
        name === 'bodySkin' ? raw.body : raw.band,
        name === 'normalValue' ? 'NORMAL' : 'WEIGHTS_0',
      );
      bytes.writeFloatLE(name === 'normalValue' ? 0.123 : 0.5, a.offset);
    } else {
      const size = bytes.readUInt32LE(12),
        doc = raw.doc;
      if (name === 'bandEndpointIdentity') {
        const json = bytes.subarray(20, 20 + size).toString();
        Buffer.from(json.replace('band_endpoint_1', 'band_endpoint_x')).copy(
          bytes,
          20,
        );
      } else if (name === 'trajectory') {
        const channel = doc.animations[0].channels.find(
            (c) => doc.nodes[c.target.node].name === 'band_endpoint_1',
          ),
          a = doc.accessors[doc.animations[0].samplers[channel.sampler].output],
          v = doc.bufferViews[a.bufferView];
        bytes.writeFloatLE(
          0.5,
          raw.start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
        );
      } else {
        const json = bytes.subarray(20, 20 + size).toString();
        assert(json.includes('equipment_band-anchor'));
        Buffer.from(
          json.replace('equipment_band-anchor', 'equipment_band-absent'),
        ).copy(bytes, 20);
      }
    }
    await assert.rejects(validateBand(id, bytes, options), undefined, name);
  }
});
