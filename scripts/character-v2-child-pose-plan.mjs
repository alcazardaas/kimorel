/** Explicit fresh plan from complete analytic source/body constraints; never exports. */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { deriveChildPose } from './character-v2-child-pose-preflight.mjs';
import { bodyFile } from './character-v2-virtual-retarget.mjs';
const sha = (b) => createHash('sha256').update(b).digest('hex');
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
export async function buildChildPosePlan() {
  const old = JSON.parse(
    await readFile('pipeline/character-v2/support-root-plan.json'),
  );
  const files = [
    ...Object.keys(old.sources),
    'assets/exercises/childs-pose.glb',
    'pipeline/character-v2/child_pose_contact.py',
    'pipeline/character-v2/exercise-pilot/native-weight-proof.json',
    'pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json',
    'pipeline/character-v2/catalog-v2-basic-repair-1/native-weight-proof.json',
    'pipeline/character-v2/catalog-v2-basic-repair-1/source.blend',
    ...['plan', 'preflight', 'virtual', 'qa', 'byte-proof', 'report'].map(
      (n) => 'scripts/character-v2-child-pose-' + n + '.mjs',
    ),
  ];
  // Bind causal authoring/validation sources, not mutable test runners or documentation.
  files.push(
    ...[
      'build_child_pose_contact',
      'basic_surfaces',
      'basic_catalog',
      'basic_repairs',
      'standing_articulation',
      'groin_weights',
      'pilot_motion',
      'build_exercise_pilot',
      'build_deformation',
      'shoulder_weights',
    ].map((n) => 'pipeline/character-v2/' + n + '.py'),
  );
  const seen = new Set();
  async function dependencies(file) {
    if (seen.has(file)) return;
    seen.add(file);
    const text = await readFile(file, 'utf8');
    if (!file.endsWith('.mjs')) return;
    for (const match of text.matchAll(
      /(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g,
    )) {
      const next = path.posix.normalize(
        path.posix.join(path.posix.dirname(file), match[1]),
      );
      if (next.endsWith('.mjs') || next.endsWith('.json'))
        await dependencies(next);
    }
  }
  for (const file of [...files]) await dependencies(file);
  files.push(...seen);
  const results = [await deriveChildPose()];
  const sources = Object.fromEntries(
    await Promise.all(
      [...new Set(files)].sort().map(async (f) => [f, sha(await readFile(f))]),
    ),
  );
  return {
    schema: 'kimorel.child-pose-preflight/v1',
    status: 'virtual-diagnostics-not-exports',
    bodySha256: sha(await readFile(bodyFile)),
    sources,
    results,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const value = await buildChildPosePlan(),
    file = 'pipeline/character-v2/child-pose-plan.json';
  if (process.argv.includes('--check'))
    assert(
      isDeepStrictEqual(JSON.parse(await readFile(file)), value),
      'Child pose plan differs',
    );
  else
    await writeFile(file, JSON.stringify(value, null, 2) + '\n', {
      flag: 'wx',
    });
  console.log(
    value.results.map((r) => [r.id, r.status, r.footPitch, r.failures]),
  );
}
