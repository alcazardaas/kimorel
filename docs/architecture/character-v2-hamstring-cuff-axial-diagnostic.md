# Hamstring cuff axial-family diagnostic

## Result

**The tested cuff-center-only axial family is infeasible. This is not a general impossibility result for the exercise or all cuff placements.** No source-ready exporter, native command or migrated asset was produced. Accepted engineering progress remains 83 / 17 pending.

The original complete 121-phase checker reproduces one rejection for `seated-band-hamstring-curl`: maximum cuff/skin gap **27.426800371 mm**, above the unchanged 25 mm limit. Endpoint drift is 1.180482563 mm, seat gap 29.703346981 mm, worst edge ratio 4.309148810x and all other original gates pass. The original feasible root midpoint is +7.180384981 mm. No source bones, marker, tube, native weights, geometry, profiles or physical gates changed.

## Tested family and exact derivation

The original shin cuff has a 45 mm axial length. Its original band marker `(-0.085, -0.32, 0.016)` metres lies on the outer x-wall. Holding that marker and the band endpoint fixed permits the cuff center to slide axially by **[-22.5, +22.5] mm** while the marker remains on the same physical wall. Cuff orientation and transverse center coordinates stay fixed in this tested family.

The existing anatomical cuff field contains 979 vertices selected from the immutable neutral body, independently of legacy skin bounds. Dynamic shin/foot blends mean a static pure-shin radius is not a sufficient model. Every phase reconstructs all original skinned points in the canonical shin frame.

For each original anatomical vertex whose transverse inner-cuff gap is at most 25 mm, axial eligibility gives one closed interval of possible cuff-center displacements. The phase's contact-feasible set is their exact union, intersected with the marker-preserving domain. Whole-skin 3 mm penetration exclusions are open intervals obtained from every vertex and each original closed cuff box; they are subtracted without deleting their permitted endpoints. The final set intersects all 121 phase sets. No grid search, guessed offset, threshold fitting, patch replacement or discarded limiting vertices is involved.

## Necessary rejection certificate

Contact alone already rejects the family, independently of penetration exclusions:

- At frame 15, the positive contact branch starts at **+22.675380752 mm**, beyond the allowed +22.5 mm limit.
- At frame 37, the only contact branches are **[-211.456884726, -113.660307889] mm** and **[+28.421101861, +272.333591704] mm**. Neither intersects [-22.5, +22.5] mm.
- Over every marker-preserving axial placement, frame 37's **minimum possible** cuff gap is **26.376235394 mm**, still above 25 mm. Vertex 24837 supplies the tight witness. Independent composed cuff matrices reproduce this bound inside the permitted domain.

The empty intersection is a rejection of this specific one-dimensional placement family, not evidence that a different measured transverse/coupled placement cannot work. In particular, declaring a different transverse center would require a new complete-domain proof; moving the original marker is not a free correction because the unchanged endpoint contract is 2 mm.

## Verification and limits

The focused Node tests prove closed unions/open exclusions, reproduce every original phase and the complete certificate, independently reconstruct the tight frame-37 gap with cuff matrices, and reject malformed or falsely feasible certificates. The existing attachment regression suite, frozen-v1 preservation, scoped lint/format and exact report reproduction are also checked sequentially with pinned Node 26.13.1 and a 512 MiB V8 heap cap.

There is no new Python exporter, executed native boundary, two-skin body patch, target-bound band-normal certificate, actual GLB, reimport view or device result: these are **not applicable to this rejected diagnostic**, not passing implementation checks. Any future successful family still needs all those actual contracts, including original tube values, original marker/endpoint, body-only byte boundaries, full-phase support/clearance/stretch, independent verification and a parent work-unit commit.

```sh
node --test --test-concurrency=1 scripts/character-v2-hamstring-cuff.test.mjs
node scripts/character-v2-hamstring-cuff-report.mjs --check
node scripts/character-baseline.mjs
```

All 83 accepted assets, prior reports, v1, cached body, frozen native-bound helpers and the separate upper-back diagnostics remain unchanged. The older broad shoulder-regions Node-suite gap stays open. Human/anatomy/device/runtime activation remain pending; this diagnostic remains explicitly UNREVIEWED. Rollback removes only the new diagnostic checker/report/test/docs/logs and does not change any original source or migrated asset.
