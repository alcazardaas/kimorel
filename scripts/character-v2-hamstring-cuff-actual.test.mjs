/** Actual corruption fixtures, separate from immutable native-bound sources. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  cuffFolder,
  validateCuffBinding,
} from './character-v2-hamstring-cuff-actual.mjs';
import {
  bandRaw,
  assertBodyOnlyBytePatch,
} from './character-v2-band-raw-qa.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
import { attachmentPreflight } from './character-v2-band-attachments-preflight.mjs';
const id = 'seated-band-hamstring-curl';
const manifest = await validateCuffBinding();
const bytes = await readFile(cuffFolder + id + '.glb');
const before = await readFile(cuffFolder + id + '-native-before-patch.glb');
const patch = manifest.bodyBytePatches[id];
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );

test('actual body-only boundary rejects JSON, body POSITION, band NORMAL and band WEIGHTS changes', () => {
  assertBodyOnlyBytePatch(before, bytes, patch);
  const raw = bandRaw(bytes);
  for (const offset of [
    21,
    raw.layout(raw.body, 'POSITION').offset,
    raw.layout(raw.band, 'NORMAL').offset,
    raw.layout(raw.band, 'WEIGHTS_0').offset,
  ]) {
    const bad = Buffer.from(bytes);
    bad[offset] ^= 1;
    assert.throws(() => assertBodyOnlyBytePatch(before, bad, patch));
  }
});

async function measureCorruptedTrack(name, axis, delta) {
  const actual = await load(bytes),
    source = await bandVirtual(id);
  const track = actual.animations[0].tracks.find((t) => t.name === name);
  assert(track, 'Real native animation track required: ' + name);
  for (let i = axis; i < track.values.length; i += 3) track.values[i] += delta;
  const mesh = actual.scene.getObjectByName('connected-deformation-draft');
  const clock = new AnimationMixer(actual.scene),
    action = clock.clipAction(actual.animations[0]).setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  return attachmentPreflight(id, {
    rootY: manifest.contactCorrections[id].rootY,
    virtual: {
      actual,
      source: source.source,
      mesh,
      actualExport: true,
      sample(time) {
        source.sample(time);
        action.enabled = true;
        action.paused = false;
        clock.setTime(time);
        actual.scene.updateMatrixWorld(true);
        mesh.skeleton.update();
        actual.scene.getObjectByName('elastic_band').skeleton.update();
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

test('real animated cuff displacement reaches unchanged physical contact rejection', async () => {
  const result = await measureCorruptedTrack('band_strap_0.position', 2, 0.15);
  assert(result.maximumCuffGap > 0.025);
  assert(result.failures.includes('cuff gap25mm'));
});

test('real animated band endpoint displacement reaches original 2mm attachment rejection', async () => {
  const result = await measureCorruptedTrack(
    'band_endpoint_1.position',
    1,
    0.03,
  );
  assert(result.maximumEndpointDrift > 0.002);
  assert(result.failures.length > 0);
});
