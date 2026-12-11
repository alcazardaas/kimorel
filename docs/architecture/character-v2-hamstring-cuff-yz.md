# Hamstring cuff center-YZ source construction

## Scope and status

One isolated successor serves `seated-band-hamstring-curl`. The earlier axial-only rejection remains intact; this construction extends the same cuff family to measured center-YZ placement. It is **source-ready/virtual proof, not an actual native export**. Accepted engineering progress remains 83 / 17 pending.

The original band marker, tube endpoints, source bones/choreography, native body/weights/morphs, strap geometry and physical gates remain unchanged. The source root is the original independently feasible +7.180384981 mm midpoint. Only the cuff's declared center relative to `right_shin` changes.

## Exact marker-preserving domain

The original marker `(-0.085, -0.32, 0.016)` metres lies on the cuff's outer x-wall. The original closed strap dimensions are `(0.17, 0.045, 0.23)` metres. With cuff orientation and center x fixed, marker-on-wall geometry permits center displacement:

```text
Y in [-0.0225, +0.0225] metres
Z in [-0.1150, +0.1150] metres
```

This domain is derived from the actual original wall dimensions, not a new tolerance. The marker is not moved to make contact pass; its unchanged 2 mm band-endpoint contract remains active.

## Complete constructive regions

At each of 121 original phases, all skin points are reconstructed in the canonical shin frame. For every vertex in the original fixed 979-vertex anatomical field, the unchanged cuff-gap predicate gives one or two contact rectangles in center-YZ space. Their exact union is intersected with the marker domain. Every original cuff box and every skin vertex contributes an open 3 mm penetration exclusion rectangle where applicable.

Rectangle unions, intersections and exclusions are evaluated analytically with finite event slabs, not by guessing offsets or sampling a success grid. The representation retains all positive-area feasible cells. Measure-zero event boundaries are not exported. The final intersection has 387 surviving cells. The deterministic cell with the greatest inscribed axis-aligned half-width, breaking ties by area, supplies its midpoint:

```text
cuff center displacement Y = +0.019819610304600145 m
cuff center displacement Z = -0.042452348253564996 m
new cuff center = (0, -0.30018038969539984, -0.026452348253564996) m
selected cell Y = [0.017139220609200295, 0.0225] m
selected cell Z = [-0.05230650892023747, -0.03259818758689252] m
inscribed half-width = 0.0026803896953998523 m
```

This is a substantial declared cuff placement, **not a minimum-change or anatomical claim**. The original marker stays inside the same physical outer wall. No contact patch, geometry, radius, length, weight or threshold was fitted.

## Independent physical and source checks

The chosen center is independently remeasured against all 121 actual mathematical cuff solids and original skinned surfaces:

- Maximum cuff gap: **15.145839333 mm** (unchanged limit 25 mm).
- Maximum cuff/skin penetration: **0 mm** (unchanged limit 3 mm).
- Original marker/band endpoint drift: **1.180482563 mm** (unchanged limit 2 mm).
- Original seat gap: **29.703346981 mm**.
- Original worst edge ratio: **4.309148810x**.

All other original whole-skin, sole, seat, anchor, tube clearance/floor/stretch and source-motion predicates are independently reproduced unchanged, because cuff placement changes neither the original marker nor source/band trajectories. The Python helper and original canonical JS body/tube transforms agree across all 121 phases. Negative fixtures reject the axial-only/no-transverse construction and marker-wall escape.

The exporter reuses the frozen tube/marker/closed-solid construction and body-only two-skin weight patch. A small isolated action adapter overwrites only the cuff owner's existing animation keys with the declared center; it does not modify frozen profiles or constructors. A new target-bound normal certificate reuses only pinned mathematical Float32 source records. Nonzero normal values must match exactly; only signed-zero equivalence is permitted. No byte-identity or GPU-identity claim replaces that contract.

## Checks, native boundary and rollback

Source-ready tests cover rectangle math, full-phase construction/reproduction, independent canonical source/equipment agreement, physical negatives, exact consumer/source/schema/selection identity, executed exporter main, version/build/source/fresh/symlink/installed-exporter refusal, original marker/morph/segment preservation and two-skin raw-patch regressions. Native export/render operations in Python tests are explicitly doubled; actual-only tests remain pending until parent export.

Use pinned Node 26.13.1 with a 512 MiB V8 heap cap, Node test concurrency one and Python bytecode disabled. Run only one foreground job:

```sh
node --test --test-concurrency=1 scripts/character-v2-hamstring-cuff-yz.test.mjs
python3 -m unittest pipeline/tests/test_hamstring_cuff.py pipeline/tests/test_band_body_weights.py
node scripts/character-v2-hamstring-cuff-plan.mjs --check
node scripts/character-baseline.mjs
```

The exact guarded native command is recorded in `hamstring-cuff-source-ready-1/native-command.txt`. Before one parent-owned execution, reverify approved Blender 5.2.4 LTS/build `cd5dc428cce1`, source hashes and a fresh nonsymlink `catalog-v2-hamstring-cuff-1`. The command requests one thread and disables automatic scripts. Estimate: **1–5 minutes / 12–25 MiB**; not an external wall-clock, process-priority, RSS or GPU guarantee.

After export, create the new target-bound normal certificate, actual report and independent Python canonical source proof; then run actual raw/source/morph/segment/cuff/marker/tube/support/negative/reimport-view checks, ordinary checks and independent verification before a parent work-unit commit. Human/anatomy/device/temporal/default activation remain separate. The older broad shoulder-regions Node-suite gap stays open; candidate review remains explicitly UNREVIEWED.

Rollback removes only the new YZ successor helper/action/exporter/plan/validators/tests/docs/source-ready evidence. The axial diagnostic, upper-back diagnostic, all 83 accepted assets, v1, cache, original profiles and frozen helpers remain intact.
