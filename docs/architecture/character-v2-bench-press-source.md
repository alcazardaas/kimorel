# Bench-press source-ready construction

## Scope

Source-ready only; accepted85/15pending remains unchanged until actual export,
independent proof and commit. Original root and feet remain unchanged. Two static
source arcs change spine and neck orientations while preserving original chest
and head WORLD orientations, respectively. All limb segment lengths, original
hand orientations, grip span, original morph envelopes and relative arm/bar motion
remain unchanged. The original flat bench/head pad stays fixed. No anatomy,
clinical, temporal-motion, device or default-activation approval is inferred.

## Historical contact-checker gap

The fixed chestFront anatomical domain contains11 actual skin vertices but zero
triangles with all three corners inside that domain. The frozen shared checker
therefore reports Infinity (serialized as null) for chest contact regardless of
placement. This is a classifier limitation, not missing physical contact or a
proof of exercise impossibility. Frozen helpers and anatomical selectors remain
unchanged.

The isolated adapter uses a conservative sufficient witness: an eligible vertex
must belong to a nondegenerate actual skin face, then its distance to the finite
closed original12-sided shaft mesh must be at most the unchanged35mm contact
gate. All44 shaft triangles, including both caps, are retained. The same11 fixed
vertices and original endpoint phases0/1 are used. No domain expansion, infinite
axis proxy, threshold fitting or empty-domain acceptance occurs. All original
whole-body triangle shaft/head/plate/grip clearance checks remain unchanged.
Original actual-surface contact already measures20.112477mm.

## Constructive placement

The original sole remaining physical failure is raised support49.881975mm>35mm.
A world-X spine arc moves the chest origin along its original constant-length
segment. Its whole subtree and the bar translate by the resulting chest delta;
chest WORLD orientation remains original. Complete121 fixed upper-back witness
interval unions select the nearest-to-original admissible angle with20micrometre
support reserve: spineX−0.0635359818739647rad. This torso-only candidate is retained
as a failed construction: head-pad penetration19.403409mm>15mm, vertex1210.

An independently derived neck arc moves the head origin on its original
constant-length neck/head segment while preserving original head WORLD
orientation. Complete121 original head-pad-footprint skin lower-plane constraints
select neckX+0.03335736088499486rad, with20micrometre penetration reserve. These
analytic sine/cosine selection intervals construct one pose family, not a
universal feasibility or runtime certificate. Membership and all actual moved
skin points against all finite bench boxes are rechecked at the selected angles
across every121 sampled phase. No sampled optimizer, guessed offset or bar
geometry change is used.

Full121 selected construction passes all physical gates: support34.830459972mm,
bench penetration14.980000000mm, closed-shaft chest witness20.442729023mm,
whole-skin floor+0.000157428mm, shaft clearance19.967620208mm, plate
clearance115.886244269mm, hand gap0.053724656mm, grip drift0.082784271µm,
edge4.978093823x, original bar travel340.000033379mm. Original feet stay stationary.

## Source preservation and execution

Original morphs are computed before correction and copied unchanged. Python
canonical reconstruction independently agrees with JS for every121 frame and
checks original segment lengths and unchanged rotations except declared spine
and neck arcs. The source sampler explicitly restores constant channels before
the next mixer sample; otherwise omitted constant animation tracks would
accumulate the correction. Repeat/scrub/close regression checks cover this edge.

The fresh isolated exporter reuses frozen shared bar/palm action and original
bench geometry, retains prepatch/native restoration evidence, and requires exact
source/helper/plan/action/QA hashes, approved5.2.4LTS/cd5dc428cce1 identity, fresh
nonsymlink output and installed exporter pins. Export/render boundaries are
explicitly doubled in full-main unit tests; those tests are not native evidence.
Actual-only tests remain skipped until the parent's real export exists.

After parent identity/hash/fresh-path verification, use the exact guarded
`bench-press-source-ready-1/native-command.txt` once. Forecast1–5minutes/12–25MiB
from prior single-clip exports, not a wall-clock/RSS/GPU guarantee. Threads1 is
requested and autoexec disabled. Expected13 native files plus manifest.

Actual checks must independently reimport the exact GLB and prove raw native
named weights, all non-target bytes, topology/morph identity, original source
and segments, fixed bench/head pad, finite shaft/contact/caps/grips and all121
physical gates. Then inspect reimport views, run applicable ordinary checks and
independent verification before acceptance. No native-bound source edit or
retry-to-pass is authorized by a virtual PASS.

## Reproduction and rollback

PinnedNode26.13.1/pnpm10.15.0,512MiB V8, concurrency1 and Python bytecode off.
Use `node scripts/character-v2-bench-press-plan.mjs --check`, focused Node/Python
tests and the guarded native handoff. Roll back only the isolated bench-press
unit. Preserve85/v1/cache/frozen helpers, all failed and partial hip diagnostics
and separate upper-back diagnostics. Explicit UNREVIEWED remains unchanged.
