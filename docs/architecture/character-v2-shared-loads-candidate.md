# Five actual shared-load candidates pass engineering QA; five remain rejected

All eight shared bars and two landmines received independent121-frame new-body preflight. Front squat and bent-over row pass unchanged. Conventional deadlift and both landmines pass one declared constant-root correction derived analytically from every sampled flat support/grip constraint, followed by full nonlinear physical checks. Parent native export succeeded; independent actual GLB QA passes all five. This is not anatomical or physical-device acceptance.

## Verified selection

| ID                            | Root correction | Why                                                                  |
| ----------------------------- | --------------- | -------------------------------------------------------------------- |
| barbell-bent-over-row         | +0.000000000 mm | Unchanged source                                                     |
| barbell-conventional-deadlift | +5.644516321 mm | All-frame feasible interval midpoint; full physical candidate passes |
| barbell-front-squat           | +0.000000000 mm | Unchanged source                                                     |
| landmine-press                | +5.644546281 mm | All-frame feasible interval midpoint; full physical candidate passes |
| landmine-row                  | +5.644535989 mm | All-frame feasible interval midpoint; full physical candidate passes |

The approximately+5.6445mm corrections balance the existing body datum against fixed landmine grip spheres or declared deadlift plate endpoints. Intersections are approximately[+3.3609,+7.9282]mm, with midpoint flat/grip margins around2.284mm. The full body, soles, marker norms and physical load are measured at121 frames. Landmine pivots/anchors never move. Body limb lengths, relative poses, morphs and phase remain unchanged. The chosen candidate is then checked against every eligible edge and nonlinear shaft/plate/head/palm/prop/support constraint; the flat interval alone is not acceptance.

## Physical and source contracts

- One actual independent root bar, never hand-parented duplicates. Two real palm/bar marker pairs; front-rack span0.45m, other shared bars0.33m, distal landmine grip1.79m verified from original source.
- Fixed new-body semantic palm/digit domains and native anatomical contact patches, not v1 human vertex indices. Complete non-grip triangle shaft/head checks, plate/pad volumes, real hand/shaft contact, actual raised-support planes and rigid-prop penetration.
- Original limits retained:6x all-edge deformation,8mm floor/sole and hand surface contact,5mm marker drift and plate endpoint phase error,3mm shaft/landmine plate/pad penetration allowance,15mm bar horizontal plate clearance and rigid-support penetration,35mm physical body/support contact gap. These are engineering checks, not anatomy approval.
- Original closed geometry and canonical `equipment_pose`, exact pilot digit bases and lossless named weights. Bone-parent palm markers compensate the actual neutral rest basis; imported rotation quaternions are normalized before inversion, not hidden behind a looser tolerance. Native world-transform guards fail before export if bone parenting loses the canonical palm frame.

## Retained failures

Back squat and good morning retain approximately47mm upper-back/bar contact gaps (limit35mm). Bench press retains bar and raised-support failures; hip thrust retains raised-support failure. Overhead press retains6.107908x deformation. They are excluded from export selection; no patch switching, weight rebuilding or tolerance changes conceal them. The plan retains the initial uncorrected ten-case diagnostics and the three single analytic root candidates.

## Observed actual evidence

Parent native execution completed in approximately49seconds: five GLBs and35 images using approved Blender5.2.4 LTS buildcd5dc428cce1. Frozen authoring/helper/action/plan/checker hashes remain unchanged after export. `qa-report.json` records actual results and false human/anatomical/device flags separately from the immutable native manifest.

Every actual GLB passes raw named-skin/native proof and neutral geometry, all50 semantic joints, original canonical motion with only declared root corrections, morphs, rep loop and all78,222 eligible edges sampled121 times. Physical checks use the reimported load and marker world matrices and actual skin triangles, not a canonical-transform alias. Real root load, bone-parent hand markers, physical grip spacing, oriented geometry, digit matrices, fixed pivots/anchors and source equipment transforms are checked independently.

| Actual metric               | Worst observed                       |
| --------------------------- | ------------------------------------ |
| Posed/rest edge ratio       | 5.121866x (limit6x)                  |
| Semantic source joint error | 1.046 micrometers                    |
| Palm/load marker drift      | 2.716964mm (limit5mm)                |
| Physical hand/shaft gap     | 0.296685mm (limit8mm)                |
| Shaft clearance             | -1.097968mm (original allowance-3mm) |
| Front-rack contact gap      | 15.028013mm (limit35mm)              |

Landmine soles retain approximately+5.645mm clearance: only about2.283mm remains under the unchanged8mm sole limit. Actual float roundoff is measured, not rounded into acceptance. No source, body, weight, tolerance or failed-case changes follow the export.

All five actual frame61 comparison sheets were inspected (front/side/quarter). The single shared bars and fixed anchored landmines are visible; unloaded landmine hands remain neutral. These sampled views are not a temporal, grip close-up or qualified anatomical review. Upper-limb and finger appearance remains subject to human review.

## Verification and remaining scope

A supplemental raw parent-identity guard rejects hand-parented shared loads and incorrect marker parentage before complex cyclic scene-object diagnostics. Its source hash is bound in the observed report; the native-bound checker remains unchanged. The first malformed-parent fixture stalled during object-equality diagnostic rendering and was interrupted, not counted as a pass.

Four scoped JS tests and three pure Python tests passed before native execution. Ten actual positive/corruption tests PASS: five positives, hand-parent substitution, wrong front-rack spacing, animated palm offset, moved pivot/anchor, omitted declared root, invisible bar, rawNaN skin and reversed winding. Full142 Vitest+201 Node, lint, typecheck, build, frozen baseline, preview, formatting,132 Python and whitespace checks PASS. The baseline preserves100 v1 exercises and420 frozen artifacts; preview remains needs-review, not approval. Five excluded shared cases retain their original rejection evidence; this is not all ten shared loads complete. Cumulative48 unique engineering candidates leave52 pending:14 basic,6 support,14 loaded and18 elastic/hanging/wheel. No default activation or human/device approval is implied. Old native review remains explicitly unreviewed without retry.

Rollback removes only this unit's new shared-load helpers, plan, QA/tests, document/output and formatter-ignore entries. Parent owns commits; no child native rerun, escalation, branch or remote operation occurred.
