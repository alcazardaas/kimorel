# Six unchanged standing motions pass exported engineering checks; floor families remain pending

The remaining 29 basic/floor/hold IDs are mapped exactly. Six simple standing exercises can reuse the immutable shoulder/groin body without any contact correction or body rebuild. Their six actual successor GLBs pass independent source motion, raw native weights, morphs, loops, 6x deformation, fixed sole support and whole-skin penetration checks. They are not runtime-activated; the complex floor families remain pending.

## Scope

| Family       | IDs | This unit                                                                                                                     |
| ------------ | --- | ----------------------------------------------------------------------------------------------------------------------------- |
| Standing     | 6   | Source-ready: single-leg Romanian deadlift, split squat, standing hamstring stretch, standing hip abduction/extension/flexion |
| Side support | 4   | Pending anatomical side-surface and paired-contact contracts                                                                  |
| Quadruped    | 5   | Pending phase-specific palm/knee/foot patches and simultaneous support feasibility                                            |
| Supine       | 11  | Pending fixed back/pelvis support, articulation and sliding contracts                                                         |
| Prone        | 3   | Pending anterior chest/pelvis support and whole-skin feasibility                                                              |

The earlier forearm-plank and serratus repairs remain separate preserved candidates. A 29-row inventory does not mean 29 exports. `authoringSupported` only selects the six cases this bounded exporter understands; it grants no validation, review or anatomy approval.

For side-lying clamshell, the upper foot's source relationship is paired support, not a second ground contact. Quadruped support phases must retain original hand/knee switching; supine heel slide needs the original sliding foot trajectory, not a planted-foot substitute. Those contracts are explicitly pending rather than silently mapped through broad semantic skin domains or v1 vertex indices.

## Independent standing contracts

For the six selected IDs, source profiles contain only static left/right foot contacts, with no phase, paired or sliding exceptions. One clip is a static `hold`; the others retain canonical repetitions. The checker rejects unsupported profile shapes before sampling.

Each v2 sole is fixed from the independently loaded immutable neutral body: neutral Y<0.06 m and corresponding foot influence>0.8, with more than 50 vertices required. At 121 samples it measures the actual skinned patch's minimum Y, vertical drift and planar centroid drift. The unchanged 8 mm support/drift gate applies. Every actual body vertex must remain above -8 mm. Canonical full-joint trajectories, rotations, pose-derived morphs, loop closure and all 78,222 eligible deformation edges are checked independently against frozen source GLBs. No root/IK correction is declared in this unit.

The virtual preflight copies raw named joint/weight accessors from the hash-bound shoulder neutral into retained first-attempt GLB bytes in memory. It does not use loader-normalized weights as source truth, modify any file, or count virtual bytes as an actual export. It binds original attempted GLB hashes and still checks neutral geometry/topology and semantic trajectories afterward.

## Observed virtual preflight

| Exercise                     | Maximum edge ratio | Minimum skin Y | Planted sole planar drift |
| ---------------------------- | ------------------ | -------------- | ------------------------- |
| Single-leg Romanian deadlift | 4.403587x          | +0.000363 mm   | 0.000644 mm               |
| Split squat                  | 4.411669x          | -0.000094 mm   | 0.000376 mm               |
| Standing hamstring stretch   | 4.069849x          | +0.000483 mm   | 0                         |
| Standing hip abduction       | 2.620756x          | +0.000629 mm   | 0                         |
| Standing hip extension       | 1.785313x          | +0.000629 mm   | 0                         |
| Standing hip flexion         | 4.374648x          | +0.000629 mm   | 0                         |

`node scripts/character-v2-basic-surfaces-qa.mjs --preflight` reproduces this local-only calculation; it requires retained first-attempt GLBs. Source-ready pure tests verify exact 29-ID coverage, 6/4/5/11/3 family partition, one selected hold and immutable body hashes. Scoped ESLint and whitespace checks pass. No actual successor acceptance is claimed before native proof.

## Actual parent-owned native run

The guarded `build_basic_surfaces.py` uses only approved Blender 5.2.4, exact source/helper hashes and fresh `catalog-v2-basic-standing-1`. It copies source/neutral/native proof byte-for-byte, exports six actual GLBs and produces 42 matched image artifacts. Parent observed the exact guarded native job exit 0 in approximately 40 seconds, producing all six actual GLBs and 42 matched image artifacts. It preserves every existing failed, repaired and original input. It does not solve weights or overwrite a destination.

After the observed parent native run, `node scripts/character-v2-basic-surfaces-qa.mjs` binds all actual output/source/profile hashes and independently checks the six real clips. The three actual regression tests check all six, reject raw NaN/unnormalized weights before loader normalization, and reject a repetition substituted for the hold or an unsupported floor family. All six actual frame-61 front/side/quarter comparison sheets were opened; the original movements remain recognizable with draft body contours. Static sheets do not establish temporal or qualified anatomical quality. Leave all unsupported IDs and physical/anatomical acceptance pending. Full-catalog defaults remain gated on all 100 actual per-ID results.

Rollback removes only this new helper/exporter, pure/GLB QA, document and future fresh destination. Preserve the earlier six motions, both contact repairs, first31 failure evidence and all frozen v1 assets.

## Actual proof and limits

All six actual 121-frame results match the virtual preflight ranges in the table: maximum edge ratio 4.411669x, minimum whole-skin Y -0.000094 mm and maximum planted-sole planar drift 0.000644 mm. Each actual raw named weight is compared against the immutable neutral before loader normalization. Source/profile/action hashes, the exact 29-ID inventory, six selected outputs and every generated payload hash are independently bound. Body source, neutral and native proof copies are byte-identical. The QA report is separate observed evidence, not a modification of generation-time approval flags.

This completes six scoped standing engineering candidates, not the full basic batch. Together with earlier plank and serratus, eight of the 31 basic/floor/hold IDs now have scoped actual engineering proof; 23 complex IDs and all later63 remain pending. No application/runtime defaults, frozen v1 assets, anatomy/clinical/device flags, dependencies or remote state were changed.

## Verification and delivery scope

Observed full checks pass: 142 Vitest +147 Node tests, 120 Python tests, lint, typecheck, build, frozen-v1 preservation (100 exercises/420 artifacts/34 inputs), preview validation (100 examples/220 records), formatting and whitespace. Final raw single-skin/50-joint guards and documentation were followed by scoped lint, full formatting and the three actual six-clip regressions. Existing Three CJS, Vite native-config and large-chunk advisories remain non-failing. Browser/physical-device/anatomy checks are not claimed for this isolated exporter/asset unit.

The retained fresh batch contains 53 evidence files, approximately 31 MiB, including the body-copy contract, six actual GLBs, 42 matched images, generation manifest and observed QA report. Its generated provenance and images are not authored code. The source/test/documentation work is approximately 663 lines plus five formatter-ignore lines; proof was not omitted or compressed to satisfy a line heuristic. Parent owns the local work-unit commit on the existing branch and any review status. No remote publication is authorized.
