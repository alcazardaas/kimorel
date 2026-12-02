# Four actual fixed-frame candidates pass engineering QA; wheel and bands remain pending

Four hanging exercises pass complete121-frame virtual native-body preflight with one declared constant root correction each. Parent exported all four; independent actual engineering QA passes. This is not anatomical or physical-device acceptance. The rolling-wheel candidate is rejected; thirteen elastic exercises remain unexported pending targeted multi-skin restoration and attachment/clearance proof.

## Verified selection

| Exercise           | Root correction | Constraint                                                       |
| ------------------ | --------------- | ---------------------------------------------------------------- |
| dead-hang          | +8.360825972mm  | Fixed2mm grip spheres and whole-skin/suspended-foot inequalities |
| hanging-knee-raise | +8.360825972mm  | Same fixed frame and source knee trajectory                      |
| inverted-row       | +7.144527022mm  | Fixed2mm grips intersect unchanged8mm sole constraints           |
| pull-up            | +8.360872086mm  | All-frame fixed grip intersection and original pelvis travel     |

Each root is the midpoint of the all121-frame feasible interval. Hanging intervals are approximately[6.3608,10.3608]mm. Inverted-row interval is[6.360890,7.928164]mm with0.783637mm midpoint margin. The original frames, bars and targets never move. Relative limb lengths, rotation, morphs, rep/hold identity and source phase remain unchanged. No weight, geometry or tolerance change is made.

## Independent physical contracts

- Exact original visible hanging/low-frame geometry, topology, normals and static root transforms; two real bone-parent palm markers compensate neutral v2 hand rest orientation.
- All native26939 body vertices, all78222 eligible edges (6x limit), whole-skin floor8mm and suspended foot120mm clearance.
- Original fixed grip2mm, palm35mm and finite shaft triangle penetration allowance3mm. Only true named-weight hand triangles near declared grips may contact the shaft. V1 human indices are never reused.
- Inverted-row fixed sole domains use full phase clearance and planar drift8mm. Original joint-travel bounds remain active. Dead-hang remains a static `hold`, not a frozen repetition.
- Wheel infrastructure preserves original48-vertex closed mesh,0.18m axle, bilateral0.18m axle grips, source rolling path and no-slip rotation `(z - 0.32) / 0.18`; wheel is not selected for export.

## Retained exclusions

Wheel root feasibility is empty: fixed axle grips require at least+6.360947mm but dorsal feet need at most-47.167641mm to meet8mm floor support. Independent patella gaps reach19.689157mm; dorsal feet55.167641mm. A constant root cannot solve these coupled constraints. The initial mistaken sole-oriented proposal is retained separately in diagnostics; the final fixed dorsal-foot/patella contract follows existing kneeling v2 intent and still rejects. No selector is changed to conceal failure.

Thirteen bands are explicitly deferred, not passed by the rigid-support checker. They need a new raw accessor adapter selecting exactly one semantic50-joint body skin and proving all other two-joint skins and non-target bytes unchanged, plus original endpoint/cuff/handle/anchor geometry and specialized clearance. Frozen single-skin restoration code is unchanged and must not be used on multi-skin exports.

## Observed actual evidence

Parent native execution completed in approximately38seconds with four GLBs and28 images under approved Blender5.2.4 LTS buildcd5dc428cce1. Frozen generator/helper/action/plan/checker hashes remain unchanged. Actual QA samples121 frames, all50 named body joints and all78222 eligible edges, exact native weights/neutral geometry/morphs, canonical root-adjusted source motion, hold/rep identity, real frame geometry, actual bone-parent palm markers and skin support constraints.

| Actual metric            | Worst observed                          |
| ------------------------ | --------------------------------------- |
| Edge ratio               | 5.434489x (limit6x)                     |
| Source joint error       | 1.327 micrometers                       |
| Fixed marker drift       | 1.216579mm (limit2mm)                   |
| Palm point/target gap    | 11.310114mm (original limit35mm)        |
| Finite shaft clearance   | +26.340250mm                            |
| Inverted-row sole gap    | 7.216877mm (limit8mm; margin0.783123mm) |
| Suspended foot clearance | 343.361205mm (minimum120mm)             |

A separate read-only121-frame certificate covers every non-grip frame post/base cuboid: actual skin/triangle bounding boxes remain at least251.607869mm separated from actual transformed cuboid bounds. This conservative positive separation proves no intersection; the central grip bar is covered separately by the full triangle/capsule checks. An overlapping-box negative fixture returns zero rather than a positive certificate.

Dead-hang actual movement is0m and remains a `hold`; the other three preserve canonical moving repetitions. All four frame61 front/side/quarter sheets were inspected. Frames and suspended/grounded support intent are visible; finger appearance needs human close-up review. No temporal, qualified anatomical or physical-device acceptance is claimed.

## Retained checker diagnostic and successor

The frozen native-bound checker omitted the shared core's top-level `clip`/`kind` options and incorrectly expected correct dead-hang `hold` to be `rep`. The first profile-only adapter also retained that failure; inspection confirmed these are separate top-level options, not profile fields. Neither attempt changed assets or acceptance limits.

`character-v2-final-supports-actual-qa.mjs` preserves the full physical validator with only the canonical top-level timeline options added. A regression compares both function bodies after this exact replacement, proving no physical gate changed. The copied validator is deliberate because the native-bound checker is frozen; its successor hash is recorded independently in `qa-report.json`. Actual command:

```bash
node scripts/character-v2-final-supports-actual-qa.mjs
```

Four source-ready Node tests and three pure Python tests passed before export. Twelve actual positive/corruption tests PASS, including exact successor-function equivalence, hold/rep identity, moved/missing/invisible frame, missing provenance, wrong hand parent, animated marker offset, rawNaN skin and reversed winding. Full142 Vitest+217 Node, lint, typecheck, build, frozen baseline, preview, formatting,135 Python and whitespace checks PASS. The baseline preserves100 v1 exercises and420 frozen artifacts; preview remains needs-review, not approval. Prior48 plus these four make52 unique engineering candidates, leaving48 pending (14 basic,6 support,14 loaded,13 elastic and1 wheel). No default activation, clinical/anatomy/device approval or native review retry is implied. Old native review remains explicitly unreviewed.

Rollback removes only new final-support source/plan/QA/tests/docs/output and its formatter-ignore entries. Parent owns commits/native; no child escalations, dependency, branch or remote operations occurred.
