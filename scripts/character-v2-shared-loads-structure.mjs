/** Read raw parent identities before loader/assertion diagnostics traverse a cyclic scene. */
import assert from 'node:assert/strict';
import { validateSharedLoad } from './character-v2-shared-loads-qa.mjs';
export function assertSharedParentIdentity(bytes) {
  const size = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.subarray(20, 20 + size)),
    parents = new Map();
  for (const [index, node] of doc.nodes.entries())
    for (const child of node.children ?? []) {
      assert.ok(!parents.has(child), 'Shared node has multiple parents');
      parents.set(child, index);
    }
  const find = (name) => {
    const matches = doc.nodes.flatMap((n, i) => (n.name === name ? [i] : []));
    assert.equal(
      matches.length,
      1,
      'Missing or duplicate shared node: ' + name,
    );
    return matches[0];
  };
  const landmine = doc.nodes.some((n) => n.name === 'landmine'),
    load = find(landmine ? 'landmine' : 'barbell'),
    roots = doc.scenes[doc.scene ?? 0].nodes;
  assert.ok(
    !parents.has(load) && roots.includes(load),
    'Shared load is not independent root',
  );
  for (const side of landmine ? ['right'] : ['left', 'right']) {
    const hand = find(side + '_hand'),
      marker = find(
        side + '_hand_' + (landmine ? 'landmine_grip' : 'bar_grip'),
      ),
      own = find(landmine ? 'landmine_distal_grip' : side + '_bar_grip');
    assert.ok(
      parents.get(marker) === hand,
      'Missing real bone-parent palm marker',
    );
    assert.ok(parents.get(own) === load, 'Missing shared load grip marker');
  }
}
export async function validateActualSharedLoad(id, bytes, rootY = 0) {
  assertSharedParentIdentity(bytes);
  return validateSharedLoad(id, bytes, rootY);
}
