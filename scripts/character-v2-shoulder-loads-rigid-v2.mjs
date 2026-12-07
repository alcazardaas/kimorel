/** New-body-independent rigid cuboids: exact faces, source instances and metadata. */
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import definitions from '../pipeline/character/equipment-profiles.json' with { type: 'json' };
const key = (v) => v.map((x) => Math.round(x * 1e6)).join(',');
export function expectedTriangles(id) {
  const result = [];
  for (const [x, y, z, sx, sy, sz] of definitions[id].boxes)
    for (const [axis, sign] of [
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 1],
      [2, -1],
      [2, 1],
    ]) {
      const other = [0, 1, 2].filter((a) => a !== axis),
        points = [];
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = [x, y, z];
        p[axis] += (sign * [sx, sy, sz][axis]) / 2;
        p[other[0]] += (a * [sx, sy, sz][other[0]]) / 2;
        p[other[1]] += (b * [sx, sy, sz][other[1]]) / 2;
        points.push(p);
      }
      const order =
        sign === (axis !== 1 ? 1 : -1)
          ? [0, 1, 2, 0, 2, 3]
          : [0, 2, 1, 0, 3, 2];
      for (let i = 0; i < 6; i += 3)
        result.push(
          order
            .slice(i, i + 3)
            .map((i) => key(points[i]))
            .sort()
            .join('|'),
        );
    }
  return result.sort();
}
export function validateRigidProps(scene, profile) {
  const expected = profile.props ?? [],
    actual = scene
      .getObjectsByProperty('isMesh', true)
      .filter(
        (m) => !m.isSkinnedMesh && m.userData.kimorelLoadKind !== 'dumbbell',
      );
  assert.equal(
    actual.length,
    expected.length,
    'Missing or undeclared rigid prop mesh',
  );
  for (const instance of expected) {
    const object = scene.getObjectByName('equipment_' + instance.id);
    assert(
      object?.isMesh && !object.isSkinnedMesh,
      'Missing rigid support ' + instance.id,
    );
    assert(object.parent === scene, 'Rigid prop must be scene-root');
    assert.equal(
      object.userData.kimorelRigidEquipment,
      instance.id,
      'Missing rigid prop identity metadata',
    );
    assert(
      object.position.distanceTo(new Vector3(...instance.translation)) < 1e-6,
      'Rigid prop transform',
    );
    assert(
      object.quaternion.angleTo(new Quaternion()) < 1e-6,
      'Rigid prop rotation',
    );
    assert(
      object.scale.distanceTo(new Vector3(1, 1, 1)) < 1e-6,
      'Rigid prop scale',
    );
    const { position, normal } = object.geometry.attributes,
      index = object.geometry.index;
    assert(position && normal && index, 'Missing rigid topology');
    const triangles = [];
    for (let i = 0; i < index.count; i += 3) {
      const ids = [0, 1, 2].map((k) => index.getX(i + k)),
        points = ids.map((i) => new Vector3().fromBufferAttribute(position, i));
      assert(
        points.every((p) => p.toArray().every(Number.isFinite)),
        'Non-finite rigid geometry',
      );
      const n = points[1]
        .clone()
        .sub(points[0])
        .cross(points[2].clone().sub(points[0]))
        .normalize();
      for (const j of ids)
        assert(
          n.dot(new Vector3().fromBufferAttribute(normal, j)) > 0.99999,
          'Rigid face winding/normal',
        );
      triangles.push(
        points
          .map((p) => key(p.toArray()))
          .sort()
          .join('|'),
      );
    }
    assert.deepEqual(
      triangles.sort(),
      expectedTriangles(instance.id),
      'Rigid physical faces changed',
    );
  }
  return { rigidProps: expected.length };
}
