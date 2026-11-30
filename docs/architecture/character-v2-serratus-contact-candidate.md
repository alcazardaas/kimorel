# Serratus contact-only successor passes exported-asset engineering checks

One declared root/spine contact correction reuses the exact shoulder-repaired source body. The actual exported GLB passes the independently sampled trajectory, morph, deformation and fixed-surface contact gates. No weights, geometry, anatomical patches or tolerances changed. The earlier 14 mm rejection stays preserved; full-catalog rollout, temporal/human/device acceptance remain pending.

## Causal constraint solve

The existing actual upper-back patch floats 14.0003 mm. Increasing spine flexion alone lowers the head faster than this patch, so it is not a safe solution. A read-only -0.001-radian differential measured approximately 0.1593 m/rad at the fixed back patch and 0.5668 m/rad at the head. An initial two-plane solve with rootY -3.32 mm/spineX -0.0764 radians produced back +6.0363 mm and sacrum -5.8697 mm but failed whole-skin penetration at -9.1865 mm. No native export was attempted from that intermediate proposal.

The complete constraint analysis then included all 26,939 actual body vertices, not just head/back or chosen support masks. A +0.1 mm root differential at that pose supplied a local root Jacobian. Every vertex's -8 mm penetration inequality and the fixed support-patch +8 mm inequalities produced an allowed additional root interval:

| Bound                 | Observed value                          | Binding evidence                                                      |
| --------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| Lower additional root | +1.222817 mm                            | Native vertex 14166, posterior pelvis/groin transition                |
| Upper additional root | +1.963673 mm                            | Fixed upper-back patch vertex 15038                                   |
| Interval width        | 0.740856 mm                             | Positive finite numerical feasibility, not physical-device acceptance |
| Chosen declaration    | rootY -1.727 mm, spineX -0.0764 radians | Rounded interval midpoint relative to the -3.32 mm proposal           |

Sacrum and sole constraints do not narrow that interval. The physical feet remain at the original source world transforms through a declared two-bone IK closure; leg segment lengths, rep identity, source phase and loop are retained. This is a single bounded constraint solve before candidate freeze, not repeated native attempts or threshold tuning.

## Exact final read-only preflight

The final declared pose was applied in memory to the hash-bound actual neutral GLB, with pose-derived morph envelopes, and sampled at all 121 canonical times. All 78,222 eligible rest edges were checked. The fixed anatomical patch selectors are unchanged from the independent earlier checker: back has abs(X)<0.10 m, Y in (1.25,1.45) m, Z<-0.10 m and chest weight>0.5; it contains 15 vertices. Sacrum has 126 vertices; the sole patches contain 573/577 vertices.

| Measurement                         | Observed range                 |
| ----------------------------------- | ------------------------------ |
| Fixed upper-back support            | +7.629327 mm                   |
| Fixed sacrum support                | -4.307859 mm                   |
| Left/right sole                     | +0.000133 / +0.071775 mm       |
| Entire skin minimum                 | -7.640823 mm                   |
| Whole-mesh edge ratio               | 5.426442x (unchanged limit 6x) |
| Closest penetration/support margins | 0.359177 / 0.370673 mm         |

These margins exceed numerical transform errors from the earlier export but are narrow engineering margins. They do not establish physical contact realism or anatomical acceptance. All values above are preflight calculations, not a generated successor GLB or a pass for all 100 exercises.

## Actual parent-owned native execution

Parent ran the exact source-ready invocation on approved Blender 5.2.4 LTS / cd5dc428cce1: exit 0 in approximately 14 seconds, one real GLB and seven matched reimport images. `build_serratus_contact.py` refuses an existing `catalog-v2-serratus-contact-1`; it copies the source/neutral/native proof byte-for-byte from the shoulder variant, exports only supine-serratus-punch, produces matched reimport views and preserves every earlier failed payload. It does not run a body field or solve.

To reproduce the observed independent check run `node scripts/character-v2-serratus-contact-qa.mjs`. This binds all output hashes, exact body-copy identity and source hashes, then uses independent frozen-source GLB transformation and the unchanged fixed anatomical patches. The declaration is fixed in the QA module, not accepted from arbitrary manifest values. Keep the earlier expected-failure fixture tests unchanged. The new three-test actual regression suite proves success, preserves the previous expected 14 mm rejection and rejects mismatched contact declarations in both directions.

Source-ready checks: four earlier actual repair tests and four combined pure contact/repair tests pass; scoped ESLint and whitespace checks pass. The actual frame-61 front/side/quarter comparison sheet was opened after native completion; recognizable arm pose and body contacts remain, with draft shoulder contours. A static sheet does not establish temporal or qualified anatomical quality. Full verification evidence is recorded below. Runtime defaults, the rest of the 31 batch, later 63 clips and human/device approval remain pending.

Rollback removes only the new contact helper/exporter/QA/pure tests/document and future fresh destination, restoring the previous QA helper's optional declaration parameter. Preserve all existing body/clip/failed-attempt assets and the earlier rejection evidence.

## Actual exported-byte measurements

Candidate GLB SHA-256: `aba4585fef61d10b87553269e82f56272543412a466da4229ccdf3739e2915ca`. Output body source, neutral GLB and native proof are byte-identical copies of the previous hash-bound shoulder variant; the new checker verifies every generated payload hash and the exact declared source hashes.

| Actual check            | Observed result                                                              |
| ----------------------- | ---------------------------------------------------------------------------- |
| Source joint trajectory | Maximum 0.411468 micrometers against independently transformed frozen source |
| Rotation / morph error  | 3.85136e-8 / 4.14175e-8                                                      |
| Repetition / loop       | 55.0000 mm motion, zero loop error                                           |
| Whole-mesh deformation  | 5.426442x across 78,222 edges, 121 samples                                   |
| Fixed upper-back patch  | +7.629166 mm                                                                 |
| Fixed sacrum patch      | -4.307888 mm                                                                 |
| Left/right sole         | +0.000350 / +0.071994 mm                                                     |
| Whole-skin minimum      | -7.640847 mm                                                                 |

The approximately 0.359/0.371 mm penetration/support margins are narrow. Engineering tolerances still permit several millimeters of penetration or gap; they are not a physical realism or clinical safety guarantee. No default activation follows from this one passing clip.

## Verification and remaining work

Observed full checks: `pnpm test` passes 142 Vitest and 144 Node tests; Python unittest discovery passes 118 tests. Lint, typecheck, build, frozen-v1 preservation (100 exercises/420 artifacts/34 inputs), preview validation (100 examples/220 records), formatting and whitespace checks pass. The final QA-only hard-coded input-body identity check was followed by scoped lint, full formatting and the three actual successor tests. Existing Three CJS, Vite native-config and chunk-size warnings remain non-failing. No browser/physical-device run is claimed for this isolated exporter/asset unit.

This closes only the bounded serratus contact engineering repair. Together with the earlier plank repair, two of the 31 basic/floor/hold IDs now have scoped actual engineering checks on the shoulder body. Remaining 29 basic IDs still need phase-specific support, pair/sliding, deformation and visual evidence; the later 19 support/mobility, 26 load and 18 elastic/hanging/wheel IDs remain pending. A catalog inventory and reused body are not evidence that those 92 exports are accepted. Runtime v2-default/fallback rollout remains gated on complete per-ID engineering proof; qualified anatomy/clinical/device flags stay false/pending.
