# Coupled kneeling contact candidate

The half-kneeling candidate is a derived source-contact correction, **not an anatomical approval**. It preserves the immutable v2 body and original hold, but deliberately changes the rear ankle position and foot pitch. All prior 71 engineering candidates and original v1 assets remain unchanged. No runtime activation occurs here.

## Construction

A constant root cannot satisfy the original left sole, rear patella and rear dorsal foot simultaneously: the original root interval is empty. Dropping only the ankle creates whole-skin penetration; changing only foot pitch leaves incompatible floor/contact regions.

The new construction keeps the original hip and knee fixed and places the ankle on the posterior equator of the exact source shin sphere. Thus the ankle shares the knee height and the original shin length is preserved exactly. The thigh, pelvis, left leg and upper body are unchanged. Only the rear shin WORLD orientation and rear foot WORLD position/orientation change. Original shoulder/hip corrective envelopes remain exact because their source inputs are unchanged.

At that fixed geometric construction, linear blend skinning yields `Y = a*cos(pitch) + b*sin(pitch) + c` for every vertex. Three exact basis transforms recover those coefficients; they are not a sampled pitch fit. The solver intersects all 26,939 floor constraints and the unchanged original sole/dorsal-foot/patella contact domains over all 121 phases. A 20 µm prediction reserve is stricter than the unchanged 8 mm physical bounds. The single nonlinear candidate is the midpoint of the first feasible pitch arc.

| Virtual quantity                | Result                       |
| ------------------------------- | ---------------------------- |
| Feasible WORLD pitch            | 4.183950012–4.460246661 rad  |
| Selected WORLD pitch            | 4.322098337 rad              |
| Change from original foot pitch | **+67.638°**, substantial    |
| Whole-skin minimum Y            | −1.604 mm                    |
| Rear dorsal-foot gap            | 4.112 mm                     |
| Rear patella gap                | 7.648 mm                     |
| Left sole gap                   | 0.000139 mm                  |
| Worst eligible posed/rest edge  | 4.463425×, unchanged 6× gate |
| Phase planar drift              | 0                            |
| Affine Y residual               | 1.67e−16 m                   |

This is not a globally minimal pose change. The equator is a declared, knee-fixed geometric construction, not a medical range-of-motion recommendation. Human inspection of the substantial foot-pitch reinterpretation remains pending. Child's pose and the other supports are not implicitly covered.

## Proof and execution boundaries

- `support_coupled.py`: canonical semantic source transformation and exact morph-envelope preservation.
- `character-v2-support-coupled-preflight.mjs`: independent all-phase, all-vertex analytic interval and nonlinear physical checks.
- `build_support_coupled.py`: one fresh output directory, approved Blender identity, pinned exporter sources and hash-bound source plan; no generic cleanup.
- `character-v2-support-coupled-qa.mjs`: actual exported source/raw/body/physical checks using the existing unchanged validators.
- `character-v2-support-coupled-byte-proof.mjs`: original active-field union; only 13,308 native vertices/266,160 eligible skin bytes may change. Every other byte must remain exact.
- Complete-main orchestration tests execute real helper ownership through serialized manifest; only native API boundaries are doubled. They do not prove an actual export.

Parent-owned command exports to `pipeline/character-v2/catalog-v2-support-coupled-1`; an existing directory or symlink refuses. Preserve every previous output and rejected diagnostic. Actual QA/report, actual mutation fixtures, reimported views, ordinary full checks and independent verification are required after native execution. Until then this remains **virtual/source-ready only**, and the verified union stays 71/100.

## Rollback and pending acceptance

Remove only this unit's new coupled-support sources, tests, document and fresh output. No prior asset, source, permission or runtime default needs restoration. Native review remains unreviewed under the user's prior explicit refusal; this unit does not restart or disable it. Anatomical, clinical, physical-device and complete temporal inspection flags remain pending.

## Actual export evidence

The parent observed the exact guarded native command complete with **exit 0** on approved Blender 5.2.4 LTS/build `cd5dc428cce1`. All 13 native file hashes and 38 source bindings verify; the manifest is the fourteenth native artifact. No re-export occurred.

The first independent checker exposed two plural-replacement typos in its output-folder and schema literals. Preserve that native-bound checker and its failed diagnostic. `character-v2-support-coupled-qa-v2.mjs` changes **only those two literals**; an exact source-equivalence test verifies every raw, source and physical predicate remains unchanged. The accepted fresh actual report is generated by `character-v2-support-coupled-report-v2.mjs`; its `--check` mode reproduces the saved report read-only. The failure record retains the old actual fixture; its only update is the checker import.

| Actual 121-phase quantity                  | Result                                |
| ------------------------------------------ | ------------------------------------- |
| Whole-skin minimum Y                       | −1.60358 mm                           |
| Rear dorsal-foot gap                       | 4.11226 mm                            |
| Rear patella gap                           | 7.64795 mm                            |
| Left sole gap                              | 0.000126 mm                           |
| Worst eligible edge ratio                  | 4.463426×                             |
| Source joint error                         | 0.560 µm                              |
| Morph error / hold movement / planar drift | 0 / 0 / 0                             |
| Raw restoration                            | 13,308 vertices, 735 tiny influences  |
| Eligible byte boundary                     | 266,160 bytes; every other byte exact |

Three actual fixture groups pass: full raw/source/body/contact proof, independent non-target byte rejection, and an animated rear-foot WORLD rotation mutation that reaches the unchanged physical support rejection. The separate path/schema/equivalence test also passes.

Actual frame61 reimported front, side and quarter comparison views were inspected. The v2 rear foot is visibly **upturned** relative to v1; that is the declared substantial source-contact reinterpretation, not proof of a flat rear foot or anatomical suitability. The angular draft shoulders remain visible. Back, foot closeup and temporal visual review were not performed. Human/anatomical/clinical/physical-device approval remains pending. Ordinary full checks and parent independent verification/commit are recorded separately at closure.

Closure checks: 142 Vitest and 307 Node tests passed; the six historical skips belong only to the preserved failed first band-attachment attempt. Full Python passed 189 tests. Typecheck, build, lint, formatting, frozen-v1 preservation and preview validation passed. Existing Vite chunk/native-config warnings remain. All 71 previous actual asset hashes remain unchanged; this one disjoint candidate yields a scoped engineering union of 72, with 28 migration IDs still pending. Parent independent verification and commit remain required; no runtime/default or acceptance flag changes are made.
