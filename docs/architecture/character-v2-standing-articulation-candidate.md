# Five actual standing articulation migrations pass engineering QA

Reuse the byte-identical accepted shoulder/groin body for ankle-dorsiflexion-rock, cervical-lateral-flexion, cervical-rotation, chin-tuck and scapular-retraction. No equipment, new weights, topology changes or motion corrections are introduced. The corrected parent-owned native run exported five GLBs and 35 images in approximately 34 seconds (exit 0). All five pass independent actual engineering QA; no runtime activation or human acceptance is claimed.

## Independent motion and floor contracts

All five are four-second repetitions, sampled at 121 frames. Neck lateral flexion retains >=0.2 rad and neck rotation >=0.4 rad. Chin-tuck retains 30–50 mm neck translation; scapular retraction retains 40–50 mm clavicle translation, with authored position channels required. Translation is measured relative to the parent in canonical world axes because the v2 bone-local basis differs from the original rig. Canonical source matching, nonzero movement, morphs, loops, exact raw named skin and all 78,222 eligible edges remain mandatory.

Ankle rock is explicitly split stance: original source IK pins feet at (+0.145,0.10,+0.32) and (-0.145,0.10,-0.26), identity end rotation, throughout the entire cycle. The pelvis moves 110–130 mm on Z. Thus both independent fixed sole patches remain support across all phases for THIS source; this is not a generic ankle-rock or heel-rise assumption. Pure tests prove all 121 canonical foot positions/orientations remain fixed. Other four cases also retain their source static feet. Actual complete-body penetration, sole gaps and planar/vertical drift remain bounded at 8 mm, deformation at 6x; no tolerances change.

## Execution and acceptance

Fresh destination: `pipeline/character-v2/catalog-v2-standing-articulation-1`. Exporter requires exact approved Blender 5.2.4 LTS build cd5dc428cce1, source/helper hashes and no existing destination; it protects all prior inputs and exports five GLBs plus 35 matched images. Parent owns native launch and commit. Estimated runtime: 35–60 seconds. Run `node scripts/character-v2-standing-articulation-qa.mjs` afterward; add actual corruption regressions, inspect sheets and run all checks. Unsupported actual geometry/contact is retained as a diagnostic rejection, never hidden with a patch alias. Native generation manifest approval flags remain false.

Source-ready checks: three pure Python inventory/full-phase/goals/proof-dependency tests and scoped JS lint pass. Actual outputs, five actual/corruption regressions and views are now observed; full software checks are recorded below after completion. Qualified anatomical and physical-device approval remain separate.

## Retained fourteen floor blockers

These are read-only constraints from the frozen floor-root plan, not new attempted corrections. Each interval below is [whole-skin/support lower, support upper] in millimeters: lower > upper means no uniform-root solution. Paired actual surface contact remains pending for clamshell/open-book. Dead-bug additionally exceeds 6x at edge 13071/13096 (6.004443x); root shifts cannot fix that edge. Any future coupled pose solution must retain every constraint, original phase semantics and independent source evidence, with a fresh declared variant.

| ID                       | Root interval (mm)     |
| ------------------------ | ---------------------- |
| side-lying-clamshell     | -5.295771, -93.427267  |
| side-lying-hip-abduction | -7.026743, -93.427267  |
| thoracic-open-book       | -5.295771, -21.056908  |
| bicycle-crunch           | 12.720499, 12.403408   |
| curl-up                  | 10.619595, 7.928109    |
| dead-bug                 | 5.195665, -14.103344   |
| glute-bridge             | 0.438468, -37.164611   |
| reverse-crunch           | 4.922846, -37.164611   |
| single-leg-glute-bridge  | 0.236064, -37.164611   |
| straight-leg-raise       | 5.045596, -13.789309   |
| supine-heel-slide        | 5.196448, -13.789309   |
| supine-pelvic-tilt       | 0.438468, -37.164611   |
| supine-trunk-rotation    | 20.713649, -37.164796  |
| superman                 | -18.858656, -19.054660 |

Native pre-export failure: the first launch exited 1 because the copied exporter referenced `s.b.BODY`, but this adapter's dependency is nested under `s.s.b`. Destination remained absent; no GLB/render was created. The fix moves provenance union into pure `active_positions()` on the helper, tested against both actual shoulder/groin proof files before native execution. All three pure tests pass. No contact/body retry, threshold adjustment or partial-output deletion occurred. Independent JS QA has no `s.b` dependency.

## Actual evidence and checker correction

All five actual GLBs pass 121-frame raw named skin/source/morph/loop/all-edge and whole-body/sole support checks. Maximum edge ratio is 3.945558x, minimum skin Y is +0.000027 mm. Actual goals: ankle pelvis travel119.999986 mm, neck lateral flexion0.250000rad, neck rotation0.450000rad, chin neck translation40.000002 mm, clavicle retraction45.000004 mm. Both translation channels exist and remain nonzero. Observed report: `catalog-v2-standing-articulation-1/qa-report.json`.

Initial actual QA correctly matched cervical-rotation source but falsely rejected its movement: joint centers lie on the neck's rotation axis, so positional movement is effectively zero. The shared repetition gate now measures independent angular movement as well as positional movement. A rotating repetition is not relabeled a hold; source matching and the separate >=0.4rad authored profile goal still apply. Frozen neck rotation, frozen neck/clavicle translation and wrong-axis choreography are rejected by actual-byte corruption regressions. All five actual tests pass. No export or anatomy correction was required.

All five frame61 front/side/quarter sheets were inspected; cervical wave motions are neutral at frame61, so still images do not establish peak motion or temporal visual acceptance. Mathematical121frame evidence supplies the motion proof. Draft angular shoulder contours remain, and qualified anatomy/physical-device review is still pending. Cumulative actual engineering candidates are28 unique exercises;14basic+58later remain pending.

Verification: `pnpm test` (142 Vitest +161 Node), `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm character:check`, `pnpm validate:preview`, `pnpm format:check`, Python unittest discovery (125 tests) and `git diff --check` all passed. Existing preview needs-review states and Vite configuration warnings are not approvals or new blockers. Parent commit/read-only assessment remain pending; old review stays explicitly unreviewed.
