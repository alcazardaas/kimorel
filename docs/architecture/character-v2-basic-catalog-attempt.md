# Basic catalog attempt: exports exist, migration is not accepted

The first remaining batch produced 31 real v2 GLBs and 217 matched v1/v2 render artifacts from the unchanged derived body. Independent QA rejects 24 candidates. Seven pass the implemented core and semantic-support checks only; none is activated or counted as newly accepted. CV2-09ALL-02 remains incomplete, and v1 remains unchanged.

## Reproduce the retained regressions

1. Run `node --test scripts/character-v2-basic-qa.test.mjs` for the two retained actual negative GLBs: static forearm-plank support and supine-serratus-punch shoulder deformation.
2. Run `node --test scripts/character-v2-catalog-qa.test.mjs` to preserve all six earlier candidates and their corruption checks.
3. Run `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest pipeline/tests/test_basic_catalog.py` and `node scripts/character-baseline.mjs` for batch/input guards and frozen-v1 preservation.

`node scripts/character-v2-basic-qa.mjs` audits the complete retained local attempt. Most attempt payloads and all PNGs are intentionally ignored, not deleted; a fresh checkout has only the manifest, observed QA report and two regression GLBs. The whole-batch command therefore requires those local evidence files and does not claim portable full-batch reproducibility. The generator refuses an existing destination; do not delete evidence or overwrite it to rerun.

## Observed results

Approved Blender 5.2.4 LTS / `cd5dc428cce1` generated all 31 from the exact processed `catalog-v2-groin-1/source.blend`, without rebuilding or repairing the body. Native generation/rendering exited 0 in approximately 197 seconds. The generated manifest binds the source/helper/action/adapter, original source profiles, immutable v1 clips, derived source/neutral/native proof, toolchain and actual output hashes.

| Check                         | Observed result                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Independent actual batch QA   | 31 clips sampled at 121 times: 24 rejected, seven core/support-only passes                                                              |
| Frozen canonical trajectories | Rejected clips still have joint errors below 0.9 micrometers; not evidence of contact correctness                                       |
| Morph envelope                | Maximum observed error below 4.5e-7 in rejected clips                                                                                   |
| Whole-mesh deformation        | Four candidates exceed the unchanged 6x bound at the same native edge                                                                   |
| Forearm-plank hold            | Correct static `hold`, zero loop/motion drift; forearms float 11.34/11.19 mm, exceeding 8 mm support tolerance                          |
| Existing six candidates       | Seven original regression tests pass unchanged                                                                                          |
| Full software checks          | 142 Vitest + 136 Node tests, 114 Python tests; lint/typecheck/build/format/baseline/preview pass before final added shoulder regression |

The seven provisional core/support-only passes are side-plank, single-leg-romanian-deadlift, split-squat, standing-hamstring-stretch, standing-hip-abduction, standing-hip-extension and standing-hip-flexion. A provisional diagnostic pass is NOT export acceptance: complete phase-specific patch, paired/sliding contact and scoped visual/temporal proof remain required. No actual physical-device or qualified anatomy review occurred.

## Causal evidence and correction boundary

The common failing edge is 12634/12658, rest length 4.79653 mm, in the left chest/upper-arm transition. The unchanged neutral positions and named weights are:

- 12634: `(0.18657741, 1.26997232, -0.09293704)` meters; chest 0.79027951, left_upper_arm 0.20972051.
- 12658: `(0.18380155, 1.26823223, -0.09644037)` meters; chest 0.84783781, left_upper_arm 0.15216218.

Maximum ratios: bicycle-crunch 6.0268x, bird-dog 6.1168x, dead-bug 6.0944x and supine-serratus-punch 6.4426x. Faithful semantic trajectories and unchanged geometry/skin indicate an existing derived-body shoulder transition exposed by these new poses, not a reason to weaken the deformation limit. This is bounded evidence, not a completed root-cause repair.

Floor/support errors occur across supine, prone and quadruped families. Old source profiles describe support intent; their v1 skin selectors are not v2 vertex identities. Current diagnostics derive native semantic domains from independently loaded neutral weights, not supplied exporter masks. These broad domains are conservative rejection diagnostics, not sufficient final contact-patch definitions. For example, a pelvis semantic domain can include the groin collar; exact new-body contact patches must be independently specified before deciding correction magnitude. The forearm gap is measured on native forearm-dominant vertices and remains a concrete support mismatch to investigate.

Proposed next authorized correction: independently define new-body support patches per phase, distinguish v1 profile intent from actual skin support, then apply only declared bounded contact IK/root corrections where necessary; separately inspect a compact reference-bound shoulder correction with full support-boundary and exterior-preservation proof. Preserve this whole failed attempt, the earlier cache, all six prior candidates and frozen v1 bytes; use a fresh derived variant for any repair. No repair, threshold adjustment or source-motion change was performed in this attempt.

## Visual scope and rollback

Inspected actual frame-61 front/side/quarter comparison sheets for forearm-plank, supine-heel-slide and supine-serratus-punch. They retain recognizable original poses; the serratus transition visibly compresses the shoulder. The other 28 sheets were generated but not visually reviewed; no temporal/clinical/device acceptance is claimed.

Rollback removes the new basic exporter/helper/tests/diagnostic CLI, optional shared-validator additions, documentation and this isolated attempt's tracked evidence. Revert the narrow ignore/format-ignore additions with it. Do not change the original pilot, derived body, prior failed attempts, assets, application default or approval flags. Later 19 support/mobility, 26 loaded and 18 elastic/hanging/wheel motions remain pending; rollout remains gated on all 100 actual accepted exports.
