import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { Quaternion, Vector3, AnimationMixer, LoopOnce } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { format, resolveConfig } from 'prettier';
import { orientationDeficit } from './character-v2-band-attachment-orientation.mjs';
import { bandVirtual } from './character-v2-band-preflight.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
test('unit-angle comparison rejects invalid norms and genuine orientation drift without changing1e-10 limit', () => {
  const unit = new Quaternion();
  assert.equal(
    orientationDeficit(new Quaternion(0, 0, 0, 0.9999999998), unit),
    0,
  );
  assert.equal(orientationDeficit(new Quaternion(0, 0, 0, -1), unit), 0);
  for (const bad of [
    new Quaternion(0, 0, 0, 0),
    new Quaternion(NaN, 0, 0, 1),
    new Quaternion(0, Infinity, 0, 1),
    new Quaternion(1e200, 0, 0, 1),
  ])
    assert.throws(() => orientationDeficit(bad, unit), /Non-finite or zero/);
  const drift = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.001);
  assert(orientationDeficit(drift, unit) > 1e-10);
  assert(
    orientationDeficit(
      new Quaternion(drift.x * 2, drift.y * 2, drift.z * 2, drift.w * 2),
      unit,
    ) > 1e-10,
  );
});
test('entire physical checker preserved except mathematically required unit-quaternion operation', async () => {
  const old = await readFile(
      'scripts/character-v2-band-attachments-qa-v2.mjs',
      'utf8',
    ),
    actual = await readFile(
      'scripts/character-v2-band-attachments-qa-v3.mjs',
      'utf8',
    );
  const needle =
    '1 -\n            Math.abs(\n              marker.getWorldQuaternion(new Quaternion()).dot(canonical),\n            )';
  assert(old.includes(needle));
  const expected =
    "import { orientationDeficit } from './character-v2-band-attachment-orientation.mjs';\n" +
    old.replace(
      needle,
      'orientationDeficit(marker.getWorldQuaternion(new Quaternion()), canonical)',
    );
  assert.equal(
    actual,
    await format(expected, {
      ...(await resolveConfig(
        'scripts/character-v2-band-attachments-qa-v3.mjs',
      )),
      filepath: 'scripts/character-v2-band-attachments-qa-v3.mjs',
    }),
  );
  const failure = JSON.parse(
    await readFile(
      'pipeline/character-v2/band-attachment-quaternion-checker-failure.json',
      'utf8',
    ),
  );
  assert.equal(sha(old), failure.checkerSha256);
  assert.equal(sha(failure.fixtureSource), failure.fixtureSha256);
  assert.equal(
    await readFile(failure.fixturePath, 'utf8'),
    failure.fixtureSource.replace(
      "'./character-v2-band-attachments-qa-v2.mjs'",
      "'./character-v2-band-attachments-qa-v3.mjs'",
    ),
  );
});
test('actual121-frame hip rejection is length-only; normalized orientation passes and animated rotation drift rejects', async () => {
  const folder = 'pipeline/character-v2/catalog-v2-band-attachments-2/',
    bytes = await readFile(folder + 'band-hip-adduction.glb'),
    g = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
    v = await bandVirtual('band-hip-adduction'),
    clock = new AnimationMixer(g.scene),
    a = clock.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  let raw = 0,
    normalized = 0;
  for (let f = 0; f <= 120; f++) {
    v.sample(f / 30);
    a.paused = false;
    a.enabled = true;
    clock.setTime(f / 30);
    g.scene.updateMatrixWorld(true);
    const x = g.scene
        .getObjectByName('band_distal_0')
        .getWorldQuaternion(new Quaternion()),
      y = v.source.scene
        .getObjectByName('right_shin')
        .getWorldQuaternion(new Quaternion());
    raw = Math.max(raw, 1 - Math.abs(x.dot(y)));
    normalized = Math.max(normalized, orientationDeficit(x, y));
  }
  assert(raw > 1e-10);
  assert(normalized < 1e-10);
  a.paused = false;
  a.enabled = true;
  clock.setTime(1);
  g.scene.updateMatrixWorld(true);
  const baseline = g.scene
    .getObjectByName('band_distal_0')
    .getWorldQuaternion(new Quaternion());
  clock.stopAllAction();
  clock.uncacheRoot(g.scene);
  v.close();
  const track = g.animations[0].tracks.find(
    (t) => t.name === 'band_distal_0.quaternion',
  );
  assert(track, 'Required animated marker rotation');
  for (let i = 0; i < track.values.length; i += 4) {
    const q = new Quaternion()
      .fromArray(track.values, i)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.001));
    q.toArray(track.values, i);
  }
  const c = new AnimationMixer(g.scene),
    action = c.clipAction(g.animations[0]);
  action.play();
  c.setTime(1);
  g.scene.updateMatrixWorld(true);
  assert(
    orientationDeficit(
      g.scene
        .getObjectByName('band_distal_0')
        .getWorldQuaternion(new Quaternion()),
      baseline,
    ) > 1e-10,
  );
  c.stopAllAction();
  c.uncacheRoot(g.scene);
});
