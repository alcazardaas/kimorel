# Shoulder-load checker correction

The active two-exercise test uses the corrected real-scene checker. No test is skipped to hide the original checker defect, and no export or asset is regenerated.

## What changed

- The original supported-load checker supplied a filtered scene wrapper to a strict `object.parent === scene` check. The real bench parent cannot equal that wrapper.
- The successor passes the actual scene and filters the rigid inventory independently. The independent dumbbell checks and every physical threshold remain unchanged.
- The active actual test imports the successor report and checks `core.testedEdges`, the actual core report field.
- The successor's identity assertion retains the exact `===` predicate but reports a boolean failure rather than serializing a scene graph.

The original checker still fails on the exact native bench in a small scene fixture. Genuine reparenting, undeclared meshes and missing geometry still reject. Actual animation checks continue to sample both complete exports at 121 phases and all 78,222 eligible edges.

## Export-time history versus active verification

The original manifest and its 382 source hashes remain unchanged. Four active source files now differ from the bytes used at export time:

| Active source                                         | Export-time evidence |
| ----------------------------------------------------- | -------------------- |
| `scripts/character-v2-shoulder-loads-reference.mjs`   | Snapshot 1           |
| `scripts/character-v2-shoulder-loads-actual.test.mjs` | Snapshot 2           |
| `pipeline/character-v2/shoulder_loads.py`             | Snapshot 3           |
| `pipeline/tests/test_shoulder_loads.py`               | Snapshot 4           |

Their exact old bytes are stored in `pipeline/character-v2/shoulder-load-checker-fix-1/sources/`. The narrow JS/Python bridge accepts only these four original path/hash pairs. All other 378 original source paths are still checked at their current locations. There is no missing-file, wrong-hash or arbitrary snapshot fallback.

`active-source-proof.json` separately binds the twelve active checker/helper/test sources and the fixed historical map to the original manifest SHA-256. Paths, symlink components, snapshots, manifest identity, active source drift and scope changes are checked. This is change-detection evidence, not a cryptographic signature against an attacker who can rewrite code and hashes together.

Because the bridge requires the existing original manifest and the old exporter requires a fresh output directory, it does not make the old native command silently reusable against evolved helper code. No native command was executed for this correction.

## Low-load verification

Following the reported unexpected shutdown, checks run sequentially with one test file/worker at a time and a 1 GiB V8 heap cap. The default parallel `pnpm test` is not claimed to have run. Package-build and Vitest passed sequentially. The complete Node file set was attempted in sequential segments; the coverage ledger records 71 of 72 files confirmed and one unchanged historical file left unconfirmed after a stall. This is not a whole-suite PASS or a newly skipped test. Each command's log is under `shoulder-load-checker-fix-1/`.

Two earlier intentional full-scene failure runs terminated at file level; one reported `SIGKILL`. Their cause is not established, and they are not counted as the expected assertion regression. The bounded native-bench fixture proves the actual wrapper identity error without replaying the unrelated full rig in an intentional assertion diff. The active reference checks also retain exact `isDeepStrictEqual` comparisons while reporting boolean failures instead of constructing large Buffer/attribute diffs. The existing corruption cases still reject.

The unrelated, unchanged `character-v2-shoulder-regions.test.mjs` file did not complete during the low-load run. Its exact source still matches the earlier native binding. No retry or edit to that file was made; its gap remains explicit in `node-coverage-segments.json`.

## Boundaries

- Original native manifest, GLBs, prepatch files, source cache, weight proofs and views remain byte-exact.
- No geometry, named weights, morphs, choreography, contact bounds or provenance inventory is relaxed.
- New engineering candidates are not counted until parent closure and commit.
- Anatomy, clinical, physical-device and complete temporal review remain pending. Runtime/default selection is unchanged.
- Rollback removes the new fix proof/snapshots/helper/tests and restores the four active files from their snapshots together; do not remove snapshots while the bridge is in use.
