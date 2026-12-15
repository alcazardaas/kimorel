# Upper-back source construction rejected

The shared upper-back source attempt produced **no source-ready or native exports**. Accepted engineering count stays **81, with 19 exercises pending**. The report narrows the next construction problem rather than weakening a gate or marking the five exercises complete.

## What was measured

The original 121-phase whole-skin/support constraints were reconstructed for glute-bridge, reverse-crunch, single-leg-glute-bridge, supine-pelvic-tilt and supine-trunk-rotation. Their historical constant-root conflicts were reproduced on the unchanged body. Original fixed upperBack/sole patches, morph envelopes, topology, source profiles, 8 mm floor/support bounds and 6× edge bound remain unchanged.

A rigid spine-pitch predictor failed against mixed chest/spine/neck skin. A second coupled construction preserved the ORIGINAL chest WORLD orientation while moving its origin on the exact constant-length spine arc. The inherited narrow stationary construction envelope failed. Evaluating the full bounded quarter-turn arc did not rescue that coupled family.

These failed attempts are retained as diagnostics, not accepted corrections. Their angle envelope is a source-construction hypothesis, not a physical or anatomical tolerance. No angle, patch or contact threshold was adjusted to admit an export.

## Necessary counterexample, not general impossibility

At phase 0, consider every one of the ORIGINAL nine upperBack support vertices. For a chosen support vertex to lie within 8 mm of the floor while every skin point stays above -8 mm, every skin-point/support separation must be at least -16 mm. Uniform root translation cancels from this difference.

For the coupled source family, each difference is an exact sine/cosine/constant function of spine pitch. The diagnostic intersects its allowed angular arcs over the complete quarter-turn interval. It uses only exactly leg-independent skin points; original-ankle IK therefore cannot change these necessary constraints.

**All nine support candidates have an empty intersection**, for each of the five exercise inputs at phase 0. The final limiting near-pure chest vertex is 12035; earlier mixed torso vertex 4817 also constrains the arc. Independent coefficient samples and additional posed angles reproduce the model with sub-nanometre residuals. Sparse rejection certificates retain the constraint sequence and every intermediate angular interval, rather than relying on a single optimistic support witness.

This proves that **this coupled source family cannot solve the unchanged contacts**. It does NOT prove that the exercise is inherently impossible, that every torso construction fails, or that body geometry or anatomical patches may be modified. Another independently derived torso/chest construction is required. No arbitrary neck pose or parameter-until-pass loop was introduced.

## Reproduction and limits

- `node scripts/character-v2-upper-back-feasibility.mjs --check` reproduces the saved read-only report.
- `node --test --test-concurrency=1 scripts/character-v2-upper-back-feasibility.test.mjs` verifies all five original trajectories, all nine support candidates, a different coefficient basis, exact source restoration, and malformed-certificate rejection.
- `pipeline/character-v2/upper-back-source-diagnostics-1/report.json` binds input/source identities and records zero selected exports.

Use pinned Node 26.13.1 with a 512 MiB V8 heap and one foreground job. No Blender, exporter, actual GLB, build, review, remote, dependency or runtime/default operation is part of this unit. Python/native guard tests, reimport views and device checks are not applicable because no exporter or asset was produced. Human/anatomy/device/default acceptance remains pending; the older shoulder-regions broad-suite gap and explicit UNREVIEWED status remain unchanged.

Rollback removes only the diagnostic checker, focused test, report/log/source snapshots and this document. Keep all original 81 exports, frozen v1 sources/cache and prior failed evidence intact. Parent owns independent review of the diagnostic and any work-unit commit.
