/** One analytic clearance construction per ID. No angle search or tune-until-pass loop. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import {
  stanceVirtual,
  stanceIds,
  coefficients,
  polyForbidden,
  subtract,
  trigPositive,
  union,
} from './character-v2-load-stance.mjs';
import { dumbbellTransform } from './character-v2-loaded-virtual.mjs';
import { semanticDomains } from './character-v2-loaded-contracts.mjs';
import { measureLoaded } from './character-v2-loaded-preflight.mjs';
export async function deriveStance(id) {
  const views = await Promise.all(
    [0, Math.PI / 2, Math.PI].map((a) => stanceVirtual(id, a)),
  );
  const domains = semanticDomains(views[0].mesh),
    own = Object.fromEntries(
      ['left', 'right'].map((s) => [s, new Set(domains.hand[s])]),
    );
  let maximum = Math.PI / 2,
    limiting = null,
    forbidden = [],
    floorForbidden = [],
    constraints = 0;

  try {
    // Source-goal domain: every original downward upper/lower segment stays downward;
    // positive left/right stance does not cross the shoulder's horizontal plane.
    for (let f = 0; f <= 120; f++) {
      views[0].sample(f / 30);
      for (const side of ['left', 'right'])
        for (const [start, end] of [
          ['upper_arm', 'forearm'],
          ['forearm', 'hand'],
        ]) {
          const scene = views[0].source.scene;
          const d = scene
            .getObjectByName(side + '_' + end)
            .getWorldPosition(new Vector3())
            .sub(
              scene
                .getObjectByName(side + '_' + start)
                .getWorldPosition(new Vector3()),
            );
          const outward = d.x * (side === 'left' ? 1 : -1);
          assert(
            d.y < 0 && outward >= -1e-8,
            'Source is not in the downward/outward stance domain',
          );
          const bound = Math.atan2(-d.y, Math.max(0, outward));
          if (bound < maximum) {
            maximum = bound;
            limiting = {
              frame: f,
              side,
              segment: start,
              direction: d.toArray(),
            };
          }
        }
    }
    assert(maximum > 0);
    for (let f = 0; f <= 120; f++) {
      // Re-sample zero so source transform and skin pose match the cached points.
      const sets = [
        views[0].sample(f / 30),
        views[1].sample(f / 30),
        views[2].sample(f / 30),
      ];
      for (let i = 0; i < 26939; i++) {
        const { a, b, c } = coefficients(...sets.map((p) => p[i]));
        floorForbidden.push(...trigPositive(-a.y, -b.y, -0.008 - c.y, maximum));
      }
      floorForbidden = union(floorForbidden);
      for (const side of ['left', 'right']) {
        const inverses = views.map((v) =>
          dumbbellTransform(v.source.scene, side).invert(),
        );
        for (let i = 0; i < 26939; i++)
          if (!own[side].has(i)) {
            const local = sets.map((p, j) =>
              p[i].clone().applyMatrix4(inverses[j]),
            );
            forbidden.push(
              ...polyForbidden(
                coefficients(...local),
                maximum,
                0.015 - 0.00002,
              ),
            );
            constraints++;
          }
        forbidden = union(forbidden);
      }
    }
  } finally {
    for (const v of views) v.close();
  }
  const bodyForbidden = union(forbidden),
    floor = union(floorForbidden);
  const allowed = subtract([[0, maximum]], [...bodyForbidden, ...floor]);
  const angle = allowed.length ? (allowed[0][0] + allowed[0][1]) / 2 : null;
  let measured = null;
  if (angle !== null)
    measured = await measureLoaded(id, await stanceVirtual(id, angle));
  return {
    id,
    affineResidualReserveMeters: 0.00002,
    predictionDepthLimitMeters: 0.01498,
    status: measured?.status ?? 'analytic-infeasible-not-exportable',
    angle,
    maximum,
    limiting,
    bodyForbidden,
    floorForbidden: floor,
    allowed,
    selection:
      'midpoint of first complete body/floor-feasible component in source downward-segment domain; one nonlinear candidate only',
    constraints,
    measured,
    failures: measured?.failures ?? ['Empty analytic stance interval'],
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const output = 'pipeline/character-v2/load-stance-plan-3.json';
  try {
    await readFile(output);
    throw Error('Fresh plan required');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const sources = {};
  for (const path of [
    'scripts/character-v2-load-stance.mjs',
    'scripts/character-v2-load-stance-preflight.mjs',
    'scripts/character-v2-loaded-virtual.mjs',
    'scripts/character-v2-loaded-preflight.mjs',
    'scripts/character-v2-loaded-contracts.mjs',
    'scripts/character-v2-virtual-retarget.mjs',
    'pipeline/character/motions.py',
    'pipeline/character/motion_legacy.py',
    'pipeline/character/motion_strength.py',
    'pipeline/character/motion-profiles.json',
    'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    'pipeline/character-v2/loaded-grip.json',
  ])
    sources[path] = createHash('sha256')
      .update(await readFile(path))
      .digest('hex');
  const results = [];
  for (const id of stanceIds) {
    const result = await deriveStance(id);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  await writeFile(
    output,
    JSON.stringify(
      {
        schema: 'kimorel.load-stance-preflight/v1',
        status: 'virtual-only-not-exported',
        sources,
        results,
      },
      null,
      2,
    ) + '\n',
    { flag: 'wx' },
  );
}
