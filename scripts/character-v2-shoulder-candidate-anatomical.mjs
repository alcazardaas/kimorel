/** Fixed anatomical surface predicates copied without threshold or domain changes. */
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
const point = (m, i) =>
  new Vector3().fromBufferAttribute(m.geometry.attributes.position, i);
const weights = (m, i) =>
  Object.fromEntries(
    Array.from({ length: 4 }, (_, s) => [
      m.skeleton.bones[m.geometry.attributes.skinIndex.getComponent(i, s)].name,
      m.geometry.attributes.skinWeight.getComponent(i, s),
    ]).filter(([, w]) => w > 0),
  );
function patchIndices(neutral) {
  const patches = {
    leftForearm: [],
    rightForearm: [],
    back: [],
    sacrum: [],
    leftSole: [],
    rightSole: [],
  };
  for (let i = 0; i < 26939; i++) {
    const [x, y, z] = point(neutral, i).toArray(),
      w = weights(neutral, i);
    for (const s of ['left', 'right']) {
      if (
        (w[s + '_forearm'] ?? 0) > 0.8 &&
        y > 0.95 &&
        y < 1.13 &&
        Math.abs(x) > 0.32 &&
        Math.abs(x) < 0.47 &&
        z < 0.01
      )
        patches[s + 'Forearm'].push(i);
      if ((w[s + '_foot'] ?? 0) > 0.8 && y < 0.06) patches[s + 'Sole'].push(i);
    }
    if (
      Math.abs(x) < 0.1 &&
      y > 1.25 &&
      y < 1.45 &&
      z < -0.1 &&
      (w.chest ?? 0) > 0.5
    )
      patches.back.push(i);
    if (
      Math.abs(x) < 0.075 &&
      y > 0.9 &&
      y < 1.02 &&
      z < -0.12 &&
      (w.pelvis ?? 0) > 0.5
    )
      patches.sacrum.push(i);
  }
  for (const [n, v] of Object.entries(patches))
    assert(v.length > 0, 'Missing fixed anatomical patch ' + n);
  return patches;
}
export async function measureCandidateAnatomical(id, v) {
  const report = {},
    patches = patchIndices(v.mesh);
  const names =
    id === 'forearm-plank'
      ? ['leftForearm', 'rightForearm']
      : ['back', 'sacrum', 'leftSole', 'rightSole'];
  const contacts = Object.fromEntries(names.map((n) => [n, []]));
  let minY = Infinity;
  try {
    for (let f = 0; f <= 120; f++) {
      const points = v.sample(f / 30);
      minY = Math.min(minY, ...points.map((p) => p.y));
      for (const n of names)
        contacts[n].push(Math.min(...patches[n].map((i) => points[i].y)));
    }
  } finally {
    v.close();
  }
  for (const [n, values] of Object.entries(contacts)) {
    const lo = Math.min(...values),
      hi = Math.max(...values);
    assert(
      lo >= -0.008 && hi <= 0.008 && hi - lo < 0.008,
      'Fixed anatomical support ' +
        n +
        ': ' +
        JSON.stringify({ lo, hi, core: report, minimumSkinY: minY }),
    );
    contacts[n] = { minimumY: lo, maximumY: hi };
  }
  assert(minY >= -0.008, 'Whole-body floor penetration');
  return { ...report, anatomicalPatchContacts: contacts, minimumSkinY: minY };
}
