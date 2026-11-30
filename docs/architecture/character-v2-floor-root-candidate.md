# Nine actual floor migrations pass engineering checks; fourteen remain pending

All 23 remaining complex basic IDs now have explicit independent anatomical contact contracts and a full-skin feasibility result. Nine can use a declared constant root translation with the immutable shoulder/groin body. Fourteen remain pending; none is silently exported or accepted. The parent-owned native run exported nine GLBs and 63 images in approximately 69 seconds (exit 0). No runtime activation occurred.

## Exact constraint method

For each ID, the checker evaluates the actual retained first-attempt animation with the exact raw named skin of the current shoulder body in memory. It independently verifies source trajectories, morphs, loops and all 78,222 eligible edges at 121 samples. These virtual bytes are not exported assets.

The independent native-coordinate patch registry defines soles, side-foot surfaces, distal palms, patellae, forearms, posterior mid/upper back and anterior/lateral pelvic surfaces. It does not copy v1 vertex indices or coordinate boxes. Empty patches fail. Bird-dog's original alternating hand/knee phases remain explicit; no universal planted-feet rule is added. An upper paired foot is excluded from ground support, and physical pair-surface proof is marked pending rather than inferred from bone separation alone. Sliding bones retain the original full-XYZ cosine trajectory with 5 mm bone/7 mm skin gates. Existing source articulation minima remain required.

For a constant root offset d, every body point moves by d in world Y: the checker confirms no positive root-joint skin influences. This preserves all relative limb transforms, source phase, corrective weights and paired/sliding differences. The feasible interval is the intersection over **every body vertex and every active support sample**:

- Whole-skin penetration requires d >= -0.008 - minimumBodyY.
- Each support patch requires d >= -0.008 - minimumPatchY and d <= 0.008 - maximumPatchY.
- Existing 8 mm vertical/planar drift, paired/sliding and articulation gates must separately pass; a root shift cannot fix their failure.
- A +/-80 mm declaration budget bounds this translation-only method; it is not a loosened contact or deformation limit. Actual selected shifts are within 20 mm.

Choose zero if already feasible; otherwise use the interval midpoint. No iteration or threshold tuning is used. The frozen plan binds neutral-body, source-profile and independent contract/checker hashes; the native exporter can select only rows with no failures and valid independent core proof.

## Source-ready selection

| ID                          | Declared root Y | Predicted minimum skin Y | Interval half-width |
| --------------------------- | --------------- | ------------------------ | ------------------- |
| Side plank                  | 0               | -4.709217 mm             | 5.804083 mm         |
| Bird-dog                    | -8.462432 mm    | -4.663592 mm             | 3.336408 mm         |
| Cat-cow                     | -9.616314 mm    | -3.570714 mm             | 4.429286 mm         |
| Fire hydrant                | -9.130126 mm    | -3.995884 mm             | 4.004116 mm         |
| Quadruped hip extension     | -8.595914 mm    | -4.530096 mm             | 3.469904 mm         |
| Quadruped thoracic rotation | -9.194583 mm    | -4.060341 mm             | 3.939659 mm         |
| Hollow-body hold            | +16.189381 mm   | -4.572260 mm             | 3.427740 mm         |
| Prone hamstring curl        | -19.808445 mm   | -7.541358 mm             | 0.458642 mm         |
| Prone hip extension         | -19.618908 mm   | -7.351821 mm             | 0.648179 mm         |

Two are static holds. The maximum source-ready deformation ratio is 5.699895x. The narrow prone margins are numerical engineering margins, not physical/anatomical acceptance. All nine actual GLBs now pass the independent rerun; this is engineering evidence, not human acceptance.

## Honest remaining failures

- Three side-lying cases have incompatible whole-body and support bounds under uniform translation; stacked feet cannot be moved below the floor just to lower the pelvis/shoulder. Paired actual surface proof also remains pending where applicable.
- Ten supine cases need coupled trunk/root/limb contact corrections rather than uniform translation. For example, dead-bug requires root >= +5.196 mm for penetration but <= -14.103 mm for its fixed back support, so that intersection is empty.
- Dead-bug additionally remains above the unchanged whole-mesh limit at 6.004443x on chest/arm edge 13071/13096. Constant translation cannot change edge ratios; no weight field or limit was modified to hide it.
- Superman has a narrow but genuinely empty root interval: lower -18.858656 mm, upper -19.054660 mm. It stays pending rather than rounding a tolerance until it passes.

Initial diagnostics used one mid-back hypothesis for all supine chest supports. Source code/profile intent distinguishes bridge/tilt/rotation's upper-thoracic/shoulder support from a full mid-back contact during articulation. The final registry gives those cases a fixed upper-back domain; the serratus/full-back domain remains unchanged. This semantic distinction does not make those cases pass: the same nine cases remain feasible. The initial diagnostic report is preserved separately as provisional historical evidence, not current authoring authority; its obsolete source fingerprints are not a reproducibility claim for the final contract.

## Reproducible native step and checks

`build_floor_roots.py` refuses an existing `catalog-v2-floor-root-1`. It verifies exact generator/helper/plan hashes, reuses byte-identical body source/neutral/native proof, exports only the nine supported rows and produces 63 matched images. No new skin solve, cleanup, source motion rewrite, dependency or earlier-asset overwrite is performed. The actual parent-owned run completed in approximately 69 seconds.

After native completion run `node scripts/character-v2-floor-surfaces-qa.mjs`. Actual output/source/body hashes, raw weights, independently translated frozen source trajectories and all fixed surface/phase/articulation gates must pass. Add actual success/corruption regressions and inspect actual comparison views, then run full applicable checks before parent commit. The generation manifest's approval flags stay false.

Source-ready proof: five independent contract tests and two pure frame/selection tests pass. Actual exported-asset QA and four actual/corruption regressions now pass; full software checks are recorded below after completion. No physical-device, clinical, qualified anatomical or full temporal acceptance is claimed. Later 14 complex basic cases and all 63 later-family cases remain pending.

Rollback removes only this root helper/exporter, independent contract/QA/tests, frozen plan/diagnostics, document and future fresh output folder, plus its formatter-ignore entries. The actual output folder is now present and must be preserved unless rollback is explicitly requested. Preserve prior six standing candidates, both contact repairs, all earlier failed attempts and frozen v1.

## Observed actual export evidence

Independent actual-GLB QA passed all nine at 121 samples, with 78,222 eligible edges per clip. Maximum edge ratio is 5.699895x; minimum skin Y is -7.541376 mm; maximum support gap is +7.541337 mm. Maximum vertical drift is 2.081095 mm and planar drift is 1.485798 mm. Maximum canonical joint discrepancy is 0.578 micrometers. Raw named skin, source trajectories, morphs, loops and static holds pass; bird-dog retains its two explicit alternating hand/knee phases. The observed report is `catalog-v2-floor-root-1/qa-report.json`.

All nine actual frame-61 front/side/quarter sheets were inspected. Bird-dog is neutral at that frame, so these still views are not temporal proof. Draft angular body contours remain visible. Qualified anatomy, physical-device and full temporal visual acceptance remain pending. The 14 failed preflight cases were not exported. Cumulative engineering candidates are 23 unique exercises, including 17 of this 31-exercise basic batch; 14 basic and 63 later-family exercises remain pending.

Verification: `pnpm test` (142 Vitest + 156 Node), `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm character:check`, `pnpm validate:preview`, `pnpm format:check`, Python unittest discovery (122 tests) and `git diff --check` all passed. Preview reports existing needs-review states, not approval; baseline preserves 100 v1 exercises and 420 artifacts. Parent commit and read-only review assessment remain pending; old review stays explicitly unreviewed.
