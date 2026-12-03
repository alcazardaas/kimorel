/** Explicit one-shot analytic construction; fresh plan only, no exporter execution. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  analyzeSupportRoot,
  supportRootIds,
} from './character-v2-support-root-intervals.mjs';
import { preflightSupportRoot } from './character-v2-support-root-preflight.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex'),
  old = JSON.parse(
    await readFile('pipeline/character-v2/support-mobility-plan.json'),
  );
const files = [
  ...Object.keys(old.sources),
  'pipeline/character-v2/support_roots.py',
  'pipeline/character-v2/rigid_support_props.py',
  'pipeline/character-v2/build_catalog.py',
  'pipeline/character-v2/catalog_motion.py',
  ...['intervals', 'preflight', 'virtual', 'qa', 'plan'].map(
    (n) => 'scripts/character-v2-support-root-' + n + '.mjs',
  ),
];
const catalog = JSON.parse(await readFile('packages/data/src/exercises.json'));
for (const id of supportRootIds)
  files.push('assets/' + catalog.find((r) => r.id === id).animation.file);
const results = [];
for (const id of supportRootIds) {
  const analysis = await analyzeSupportRoot(id);
  let rootY = analysis.rootY,
    pinRight = false,
    construction = null;
  if (!analysis.feasible && id === 'seated-knee-extension') {
    const baseline = old.results.find((r) => r.id === id),
      seat = baseline.supports.find((r) => r.patch === 'seat'),
      forbidden = analysis.forbiddenUnion.find(([a, b]) => a < 0 && b > 0),
      lower = forbidden[1],
      upper = seat.tolerance - seat.maximumGap;
    if (lower < upper) {
      rootY = (lower + upper) / 2;
      pinRight = true;
      construction = {
        mode: 'root-with-stationary-right-foot-IK',
        lower,
        upper,
        lowerEvidence:
          'Top boundary of exact all-frame15mm prop forbidden union',
        upperEvidence:
          'Original35mm seat bound minus worst original finite-face seat gap',
        selection:
          'Midpoint of analytic constructive interval; exactly one full-skin candidate evaluated',
      };
    }
  }
  if (rootY === null) {
    results.push({
      id,
      status: 'corrective-preflight-rejected',
      rootY,
      pinRight,
      analysis,
      failures: ['No constructive analytic correction'],
    });
    continue;
  }
  results.push({
    rootY,
    pinRight,
    construction,
    analysis,
    ...(await preflightSupportRoot(id, rootY, pinRight)),
  });
}
const sources = Object.fromEntries(
  await Promise.all(
    [...new Set(files)].sort().map(async (f) => [f, sha(await readFile(f))]),
  ),
);
await writeFile(
  'pipeline/character-v2/support-root-plan.json',
  JSON.stringify(
    {
      schema: 'kimorel.support-root-preflight/v1',
      status: 'virtual-diagnostics-not-exports',
      bodySha256: sha(await readFile(bodyFile)),
      sources,
      results,
    },
    null,
    2,
  ) + '\n',
  { flag: 'wx' },
);
console.log(results.map((r) => [r.id, r.status, r.rootY, r.failures]));
