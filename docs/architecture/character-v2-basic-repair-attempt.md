# Bounded repair: plank improved, serratus remains rejected

The fresh eight-clip repair was actually exported and independently sampled. Six previous motions and forearm-plank pass the implemented engineering checks. Supine-serratus-punch remains rejected: its fixed upper-back patch floats 14.00 mm, above the unchanged 8 mm support limit. Nothing is activated. This is not completion of the 31-exercise batch or ALL100 migration.

## Reproduce

- `node --test scripts/character-v2-basic-repair-qa.test.mjs` checks the retained body/proof and two actual clips, including the expected serratus rejection.
- `node scripts/character-v2-basic-repair-qa.mjs` checks all eight and all generation-manifest hashes. It exits 1 for the retained serratus failure; complete local artifacts are required.
- `PYTHONDONTWRITEBYTECODE=1 python3 -m unittest pipeline/tests/test_basic_repairs.py` checks pure reference and rigid-contact invariants.

The source, neutral GLB, native proof, manifest/report and two repair clips are tracked. Six regression copies and all 56 generated images remain unchanged locally under narrow ignores; a fresh checkout does not contain complete batch evidence. Do not rerun into the existing destination or refresh a baseline to erase rejection.

## Observed evidence

Parent observed the approved Blender 5.2.4 LTS / cd5dc428cce1 guarded native job exit 0 in approximately 69 seconds. The generator reused the hash-bound derived cache, created a fresh source/neutral/proof and eight GLBs, and rendered 48 matched views plus eight sheets. Earlier assets and failed attempts remain immutable.

| Check                         | Result                                                                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native shoulder derivation    | 951 changed vertices; 426 complete support-boundary edges independently recomputed                                                                       |
| Exterior and tiny influences  | Exact old-GLB exterior; same positive semantic slots within compact field, independently reconstructed from original native proof plus prior groin field |
| Geometry/topology/correctives | Neutral geometry, normals, index order and corrective deltas equal the prior body                                                                        |
| Existing six motions          | All 121-frame source trajectory, morph, loop, support and unchanged 6x whole-mesh gates pass; highest edge ratio 5.842981x                               |
| Forearm-plank                 | Static hold preserved; source correction matches within 0.258 micrometers; edge ratio 4.416324x; forearms +0.041/-0.107 mm                               |
| Supine-serratus-punch         | Declared-source trajectory, morph, loop and 6x gates pass before contact rejection; fixed upper-back support +14.000 mm fails 8 mm limit                 |

The checker independently applies the declared root translation/spine rotation and analytic two-bone foot closure to the frozen source GLB. It restores source local transforms after every sample so static holds cannot accumulate corrections when the animation mixer skips unchanged tracks. It then compares actual exported joint world transforms and morphs, not generated helper-frame JSON. The optional reference/source-transform hooks do not change earlier default validator behavior; its existing regression suite remains applicable.

## Why the earlier preflight was insufficient

The inherited preflight reported a 6.50 mm "back" value but did not preserve a reproducible patch selector in source. That observation cannot establish support of a particular anatomical region. The new checker fixes a bounded posterior upper-chest patch from neutral coordinates and native chest influence: abs(X) < 0.10 m, Y in (1.25, 1.45) m, Z < -0.10 m and chest weight > 0.5. This anatomical patch gives the retained 14 mm failure. It was not replaced with a convenient lower-back or broad semantic domain to obtain a pass.

Forearm patches are independently bounded in the native distal-forearm region with dominant forearm influence; sacrum and sole patches have separate fixed coordinates/semantics. Empty patches fail. This is a first scoped engineering specification, not human anatomical acceptance. Forearm-plank passes its forearm patches and whole-body penetration check, but full temporal/visual and physiological acceptance remains separate.

Actual frame-61 front/side/quarter comparison sheets were opened for plank and serratus. The poses remain recognizable and the arms/shoulders remain draft-quality; these two static sheets do not prove temporal quality. The six earlier-motion comparison sheets were also inspected at frame 61; recognizable squat, push-up, press, lunges and calf poses remain. These views are not temporal or qualified anatomy acceptance. No device, clinical or qualified anatomical acceptance is claimed.

## Scope and next step

No tolerances were loosened and no repeated native repair was run. Preserve this rejection. A later separately scoped correction must address the independently defined upper-back contact without moving other support patches, changing source intent or hiding penetration. Other basic exercises, the later 63 exercises and default rollout remain pending.

Rollback removes this fresh repair variant, its two helper/generator files, pure and GLB tests, QA module/document and narrow ignore entries; revert the shared validator's optional hooks with it. Preserve every earlier pilot, cache, failed attempt, frozen v1 and application behavior.

## Verification

Observed: full `pnpm test` passes 142 Vitest and 141 Node tests; full Python unittest discovery passes 116. Lint, typecheck, build, formatting, frozen-v1 preservation (100 exercises/420 artifacts/34 inputs), preview validation (100 examples/220 records) and whitespace checks pass. The initial full lint caught two unqualified `structuredClone` calls in the new test; explicit `globalThis` fixed those diagnostics without changing rules. Focused four repair tests were rerun after final diagnostic-only message changes. The all-eight actual QA command deliberately exits 1 for the one retained contact failure. Existing Three CJS, Vite native-config and chunk-size warnings remain non-failing.
