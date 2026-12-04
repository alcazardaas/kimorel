/** Actual-only closure: explicit pending skip until parent-owned native artifacts exist. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, access } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateAttachmentBand } from './character-v2-band-attachments-qa-v3.mjs';
import {
  attachmentFolder,
  makeAttachmentNormalCertificate,
  attachmentNormalPath,
} from './character-v2-band-attachment-normals-v2.mjs';
import { attachmentPreflight } from './character-v2-band-attachments-preflight.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import {
  assertBodyOnlyBytePatch,
  bandRaw,
} from './character-v2-band-raw-qa.mjs';
let present = true;
try {
  await access(attachmentFolder + 'manifest.json');
} catch {
  present = false;
}
const pending = present
  ? false
  : 'PENDING parent-owned native export; no actual evidence claimed';
const read = (id, suffix = '.glb') => readFile(attachmentFolder + id + suffix);
const manifest = () =>
  readFile(attachmentFolder + 'manifest.json', 'utf8').then(JSON.parse);
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );

test(
  'new own target-bound exact numeric normal certificate reproduces',
  { skip: pending },
  async () => {
    assert.deepEqual(
      await makeAttachmentNormalCertificate(),
      JSON.parse(await readFile(attachmentNormalPath, 'utf8')),
    );
  },
);
test(
  'six actual original attachments satisfy all121 raw/source/body/contact/prop gates',
  { skip: pending },
  async () => {
    const m = await manifest();
    assert.equal(m.selection.length, 6);
    for (const { id } of m.selection) {
      const result = await validateAttachmentBand(id, await read(id), {
        before: await read(id, '-native-before-patch.glb'),
        patchReport: m.bodyBytePatches[id],
        rootY: m.contactCorrections[id].rootY,
      });
      assert.equal(result.status, 'actual-engineering-pass');
    }
  },
);
test(
  'actual before/after byte proof rejects normal, JSON and independent band weight corruption',
  { skip: pending },
  async () => {
    const m = await manifest();
    for (const { id } of m.selection) {
      const bytes = await read(id),
        before = await read(id, '-native-before-patch.glb'),
        report = m.bodyBytePatches[id];
      assertBodyOnlyBytePatch(before, bytes, report);
      const raw = bandRaw(bytes);
      for (const offset of [
        raw.layout(raw.band, 'NORMAL').offset,
        raw.layout(raw.band, 'WEIGHTS_0').offset,
        21,
      ]) {
        const bad = Buffer.from(bytes);
        bad[offset] ^= 1;
        assert.throws(() => assertBodyOnlyBytePatch(before, bad, report));
      }
    }
  },
);
async function physicalMutation(id, name, axis, delta) {
  const m = await manifest(),
    actual = await load(await read(id)),
    source = await bandVirtual(id),
    mesh = actual.scene.getObjectByName('connected-deformation-draft');
  const track = actual.animations[0].tracks.find(
    (t) => t.name === name + '.position',
  );
  assert(track, 'Required ANIMATED sampler missing: ' + name);
  assert.equal(track.getValueSize(), 3);
  for (let i = axis; i < track.values.length; i += 3) track.values[i] += delta;
  const clock = new AnimationMixer(actual.scene),
    action = clock.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  return attachmentPreflight(id, {
    rootY: m.contactCorrections[id].rootY,
    virtual: {
      actual,
      source: source.source,
      mesh,
      actualExport: true,
      sample(time) {
        source.sample(time);
        action.paused = false;
        action.enabled = true;
        clock.setTime(time);
        actual.scene.updateMatrixWorld(true);
        mesh.skeleton.update();
        return Array.from({ length: 26939 }, (_, i) =>
          mesh
            .getVertexPosition(i, new Vector3())
            .applyMatrix4(mesh.matrixWorld),
        );
      },
      close() {
        clock.stopAllAction();
        clock.uncacheRoot(actual.scene);
        source.close();
      },
    },
  });
}
// These invoke the same physical measure on mutated loaded animation, not an
// integrity rejection masquerading as downstream contact-boundary coverage.
for (const [id, name, axis, delta, reason] of [
  [
    'band-hip-adduction',
    'band_strap_0',
    0,
    0.1,
    /cuff gap25mm|cuff penetration3mm/,
  ],
  [
    'band-terminal-knee-extension',
    'band_distal_0',
    0,
    0.03,
    /fixed endpoint2mm/,
  ],
  ['band-pallof-press', 'band_handle', 0, 0.03, /two-hand grip2mm/],
])
  test(
    'actual ANIMATED ' + name + ' corruption reaches physical rejection ' + id,
    { skip: pending },
    async () => {
      const result = await physicalMutation(id, name, axis, delta);
      assert(
        result.failures.some((r) => reason.test(r)),
        JSON.stringify(result),
      );
    },
  );
