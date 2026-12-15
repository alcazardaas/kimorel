/** Unbound actual-artifact negatives; preserve every native/source-ready byte. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { floorPressVirtual, measure, id } from './character-v2-floor-press.mjs';
import { dumbbellTransform } from './character-v2-loaded-virtual.mjs';
import {
  dumbbellShape,
  validateActual,
  folder,
} from './character-v2-floor-press-qa.mjs';
const load = (b) =>
  new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    '',
  );
test('removing declared placement and elbow planes from actual body/loads restores original physical failures', async () => {
  const g = await load(await readFile(folder + id + '.glb')),
    mesh = g.scene.getObjectsByProperty('isSkinnedMesh', true)[0],
    original = await floorPressVirtual(),
    mixer = new AnimationMixer(g.scene),
    a = mixer.clipAction(g.animations[0]).setLoop(LoopOnce, 1);
  a.clampWhenFinished = true;
  a.play();
  const depth = (b) => (b.parent?.isBone ? 1 + depth(b.parent) : 0),
    bones = [...mesh.skeleton.bones].sort((a, b) => depth(a) - depth(b));
  const r = await measure({
    actual: g,
    source: original.source,
    mesh,
    actualExport: true,
    sample(t) {
      a.paused = false;
      a.enabled = true;
      mixer.setTime(t);
      g.scene.updateMatrixWorld(true);
      original.sample(t);
      const desired = new Map(
        original.mesh.skeleton.bones.map((b) => [
          b.name,
          b.matrixWorld.clone(),
        ]),
      );
      for (const b of bones) {
        assert(desired.has(b.name));
        b.parent.matrixWorld
          .clone()
          .invert()
          .multiply(desired.get(b.name))
          .decompose(b.position, b.quaternion, b.scale);
        b.updateMatrix();
        b.updateMatrixWorld(true);
      }
      for (const side of ['left', 'right']) {
        const object = g.scene.getObjectByName(side + '_hand_dumbbell');
        object.parent.matrixWorld
          .clone()
          .invert()
          .multiply(dumbbellTransform(original.source.scene, side))
          .decompose(object.position, object.quaternion, object.scale);
      }
      g.scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      return Array.from({ length: 26939 }, (_, i) =>
        mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
      );
    },
    close() {
      original.close();
      mixer.stopAllAction();
      mixer.uncacheRoot(g.scene);
    },
  });
  assert(r.failures.includes('Whole-skin 8mm floor penetration'));
  assert(r.failures.includes('back fixed physical support'));
  assert(r.failures.includes('Original 15mm dumbbell/body penetration'));
  assert(r.maximumBodyPenetration > 0.0249);
  assert(r.supports.find((s) => s.patch === 'back').max > 0.022);
  assert(r.edgeRatio < 6);
});
test('actual closed12-sided shaft/plate caps and side faces reject genuine geometry corruption', async () => {
  const bytes = await readFile(folder + id + '.glb'),
    g = await load(bytes),
    reference = await load(await readFile('assets/equipment/dumbbell.glb')),
    shape = dumbbellShape(
      reference.scene.getObjectsByProperty('isMesh', true)[0].geometry,
    );
  for (const side of ['left', 'right']) {
    const geometry = g.scene.getObjectByName(side + '_hand_dumbbell').geometry,
      p = geometry.attributes.position,
      index = geometry.index;
    assert.deepEqual(dumbbellShape(geometry), shape);
    assert.equal(index.count / 3, 132);
    const triangles = Array.from({ length: index.count / 3 }, (_, i) => i * 3),
      isCap = (t) =>
        p.getX(index.getX(t)) === p.getX(index.getX(t + 1)) &&
        p.getX(index.getX(t)) === p.getX(index.getX(t + 2));
    for (const t of [triangles.find(isCap), triangles.find((t) => !isCap(t))]) {
      assert.notEqual(t, undefined);
      const old = index.array[t + 1];
      index.array[t + 1] = index.array[t];
      assert.throws(() => assert.deepEqual(dumbbellShape(geometry), shape));
      index.array[t + 1] = old;
    }
    assert.throws(() =>
      assert.deepEqual(
        dumbbellShape({ ...geometry, index: { count: 0, getX: () => 0 } }),
        shape,
      ),
    );
  }
  const bad = Buffer.from(bytes),
    doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12))),
    node = doc.nodes.find((n) => n.name === 'left_hand_dumbbell'),
    primitive = doc.meshes[node.mesh].primitives[0],
    acc = doc.accessors[primitive.attributes.POSITION],
    view = doc.bufferViews[acc.bufferView],
    offset =
      28 +
      bytes.readUInt32LE(12) +
      (view.byteOffset ?? 0) +
      (acc.byteOffset ?? 0);
  assert.equal(acc.componentType, 5126);
  bad.writeFloatLE(bad.readFloatLE(offset) + 0.001, offset);
  await assert.rejects(validateActual(id, bad), /Non-target/);
});
