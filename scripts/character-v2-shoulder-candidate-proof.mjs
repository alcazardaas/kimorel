/** Check-only candidate physical evidence; never a body or exercise approval. */
import assert from 'node:assert/strict';
import { readFile, lstat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  candidateReference,
  candidateFolder,
  sha,
} from './character-v2-shoulder-candidate.mjs';
import { runNecessaryPhysical } from './character-v2-shoulder-candidate-physical.mjs';
import { runPhasePhysical } from './character-v2-shoulder-candidate-phase.mjs';
export function verifyPhysicalReports(necessary, phase, selection, contract) {
  const ids = [...Object.keys(contract.actualAssets), ...contract.pendingIds];
  assert.equal(
    necessary.schema,
    'kimorel.shoulder-candidate-necessary-physical/v1',
  );
  assert.equal(
    necessary.status,
    'necessary-only-passed-phase-specific-predicates-pending',
  );
  assert.equal(necessary.frames, 9075);
  assert.equal(necessary.eligibleEdgesPerFrame, 78222);
  assert.deepEqual(necessary.candidateNewFailureIds, []);
  assert.deepEqual(
    necessary.results.map((r) => r.id),
    ids,
  );
  assert.equal(phase.schema, 'kimorel.shoulder-candidate-phase-physical/v1');
  assert.equal(
    phase.status,
    'all72-phase-physical-pass-pending-case-results-separated-no-native',
  );
  assert.deepEqual(phase.selectedIds, ids);
  assert.deepEqual(
    phase.results.map((r) => r.id),
    ids,
  );
  assert.equal(selection.candidateCount, 1);
  for (const r of necessary.results) {
    assert.equal(r.frames, 121);
    assert(r.candidate.maximumEdgeRatio <= 6);
    if (r.id !== 'dead-bug') assert(r.candidate.minimumSkinY >= -0.008);
  }
  for (const r of phase.results) {
    assert.equal(r.candidate.frames, 121);
    if (r.id === 'dead-bug') {
      assert.equal(r.causality, 'preexisting-pending-case-failure');
      assert(r.failures.length > 0);
      assert(
        r.baseline.failures.includes('Whole-mesh 6x deformation') === false,
      ); /* floor checker itself has no edge predicate */
    } else {
      assert.deepEqual(r.failures, []);
      assert.equal(r.causality, 'no-failure');
    }
  }
  for (const report of [necessary, phase]) {
    assert.equal(report.candidateCount, 1);
    assert.equal(report.bodyWritten, false);
    assert.equal(report.nativeExported, false);
    assert.equal(report.fullPhysicalAcceptance, false);
    for (const flag of [
      'humanApproval',
      'anatomicalValidation',
      'physicalDeviceApproval',
    ])
      assert.equal(report[flag], false);
  }
  return {
    actualPhysicalTrajectories: 72,
    pendingPhysicalTrajectories: 3,
    frames: 9075,
    candidateCount: 1,
    bodyWritten: false,
    nativeExported: false,
    scopedEngineeringCount: 72,
  };
}
async function safe(file) {
  assert(
    !file.startsWith('/') &&
      !file.split('/').some((s) => s === '.' || s === '..' || !s),
  );
  const parts = file.split('/');
  for (let i = 1; i <= parts.length; i++)
    assert(!(await lstat(parts.slice(0, i).join('/'))).isSymbolicLink());
  return readFile(file);
}
export async function checkCandidatePhysical({ replay = false } = {}) {
  const ref = await candidateReference(),
    binding = JSON.parse(await safe(candidateFolder + 'native-bindings.json'));
  for (const [file, digest] of Object.entries(binding.sources))
    assert.equal(
      sha(await safe(file)),
      digest,
      'Frozen candidate binding changed ' + file,
    );
  const necessary = JSON.parse(
      await safe(candidateFolder + 'necessary-physical.json'),
    ),
    phase = JSON.parse(await safe(candidateFolder + 'phase-physical-2.json'));
  assert.equal(
    necessary.selectionSha256,
    sha(await safe(candidateFolder + 'selection.json')),
  );
  const result = verifyPhysicalReports(
    necessary,
    phase,
    ref.selection,
    ref.contract,
  );
  if (replay) {
    for (const [actual, expected] of [
      [await runNecessaryPhysical(), necessary],
      [await runPhasePhysical(), phase],
    ]) {
      delete actual.elapsedSeconds;
      const copy = { ...expected };
      delete copy.elapsedSeconds;
      assert.deepEqual(actual, copy, 'Full physical candidate replay changed');
    }
  }
  return {
    ...result,
    sourceBindings: Object.keys(binding.sources).length,
    fullReplay: replay,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  assert.deepEqual(process.argv.slice(2), ['--check']);
  console.log(JSON.stringify(await checkCandidatePhysical({ replay: true })));
}
