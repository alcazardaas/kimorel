# Child pose: bounded bilateral foot contact

One derived, experimental source-contact construction is ready for a parent-owned native export. It is not an exported exercise yet. The accepted engineering inventory remains **74/100**.

## Construction

Keep the original hip, knee, shin and ankle WORLD transforms relative to a uniform root translation. Change only both feet's WORLD pitch. Preserve the original four-second `hold`, all 121 canonical samples, original hip/shoulder morph envelopes, neutral geometry/topology, native weights (including tiny influences), and previous assets.

| Quantity                        | Derived value                                                      |
| ------------------------------- | ------------------------------------------------------------------ |
| Original root-only intersection | Empty: lower −32.88709 mm; upper −47.16757 mm                      |
| Uniform root                    | −31.9277683688 mm                                                  |
| Fixed root interval             | [−38.6011765927, −25.2543601449] mm, with 20 µm prediction reserve |
| Common WORLD foot pitch         | 4.27690642014347 rad                                               |
| Pitch change                    | +65.048687°, substantial—not minimality or anatomy approval        |
| Complete feasible pitch arc     | [4.12862854204, 4.42518429825] rad                                 |
| Virtual minimum skin            | −4.5753 mm, unchanged 8 mm floor gate                              |
| Virtual worst eligible edge     | 5.364908×, unchanged 6× gate over 78,222 edges                     |

The root interval uses all 20,119 skin vertices with exactly zero left/right-foot influence and foot-independent palm witnesses. Patella vertices have real 0.25–0.66% foot influence; they are **not** falsely treated as independent. The complete original patella, dorsal-foot, palm and whole-skin domains remain in the analytic pitch constraints and final physical check. No support selector or tolerance is changed.

For fixed original shin/ankle transforms, each skin vertex's Y coordinate is `C + A cos(pitch) + B sin(pitch) + rootY`. Derive the three coefficients from 0, π/2 and π basis samples. Intersect the continuous feasible arcs for every vertex's floor constraint and every original contact patch across all 121 phases. Select the midpoint of the first feasible arc after selecting the fixed-root interval midpoint. This is not a sampled angle search.

Two bounded-memory passes avoid retaining 121 complete coefficient arrays: first derive the root, then intersect each phase's full arcs. Floating-point hold coefficients are not assumed bit-identical. Their measured phase variation is below 3e−16 m; the selected model residual is below 1.5 nm, within the unchanged 20 µm prediction reserve. Final full-skin contact, planar-drift and edge checks still sample all 121 phases.

## Source-ready evidence

- `pipeline/character-v2/child-pose-plan.json`: source-bound analytic result; status remains virtual, not exported.
- `pipeline/character-v2/child_pose_contact.py`: independent canonical correction; original markers/morph weights preserved.
- `pipeline/character-v2/build_child_pose_contact.py`: exact two-stage native export/restoration contract, fresh destination, approved Blender/exporter/hash guards and executed full-main manifest tests.
- `scripts/character-v2-child-pose-qa.mjs`: actual-only source/raw/native/physical checks. Reuses unchanged support predicates and byte whitelist; it does not skip provenance assertions.
- `scripts/character-v2-child-pose-report.mjs`: fresh report or read-only `--check` reproduction after export.

Only causal authoring/validation sources are bound into the new export. Test runners and documentation remain active verification tools rather than immutable export-time inputs. This avoids freezing a future test import mistake into native authority. Earlier manifests, including all historical source snapshots, are untouched.

## Parent execution and remaining checks

The fresh output is `pipeline/character-v2/catalog-v2-child-pose-1`. The writer never invokes Blender. A proposed parent command requests one Blender CPU thread; this is a resource request, not an OS/RSS/GPU cap or a guarantee against a shutdown. Export and views run sequentially, with no tests/builds running concurrently. Forecast: 30–90 seconds, 14 native files, roughly 12–20 MiB output. The parent must confirm fresh-path absence and exact ready hashes before launching.

After native exit and inventory verification: independently validate actual raw weights/non-target bytes, source/morph/hold semantics, all 121 physical phases, animated-foot corruption, reimported front/side/quarter views, and applicable sequential ordinary checks. Back/closeup/temporal/anatomical/clinical/physical-device review remains pending. The unrelated unchanged `shoulder-regions.test.mjs` coverage gap must not be silently retried or called PASS.

Rollback removes only this unit's new helper/exporter/plan/checkers/tests/docs and fresh outputs. Frozen v1, all 74 accepted engineering assets, existing body proofs and failed attempts remain unchanged. Runtime selection remains unchanged; native review remains unreviewed under the user's explicit prior refusal.
