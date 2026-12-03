# Reach-preserving standing dumbbell stance candidates

Four isolated candidates change the **arm spatial plane**, not the body, weights,
source profiles or physical limits. They are virtual-only until a fresh native
export passes independent actual-GLB checks. None authorizes anatomy, clinical or
physical-device approval or default activation.

## Why a rotation, not a wrist offset

Front/lateral raises and Romanian deadlift originate from fully extended,
collinear upper/lower arms. Adding an outward wrist displacement can exceed their
exact combined reach. Kickback has a bent elbow and must retain that bend.

For each side, rotate the entire articulated arm about its fixed shoulder by a
constant opposite-signed WORLD Z rotation. Keep the original WORLD hand rotation
and the original hand-local palm/equipment offset. This preserves both segment
lengths, elbow angle/bend side, relative upper/lower phase and rotation amplitude,
original timing, repetition closure and original muscle morph envelopes. All
other semantic joints remain unchanged. The wrist's spatial trajectory and
shoulder plane deliberately change; world paths are NOT claimed unchanged.

## Analytic selection

The original upper and lower segments point below the shoulder's horizontal
plane throughout all 121 phases. Intersect their exact positive outward,
downward-segment domain; its limiting angle follows from `atan2(-dy, sign*dx)`,
not an arbitrary angle chosen until an export passes.

Under a fixed shoulder-centred rotation, every linear-blend-skinned vertex and
original-oriented load-relative coordinate is affine in sine and cosine. For
every phase, both loads and every non-grip body vertex, intersect all finite
12-sided prism face inequalities defining penetration above the original 15 mm
bound. Use a conservative 20 µm source-transform reserve: predicted depth must
not exceed 14.98 mm while the actual physical gate stays exactly 15 mm. Every
unit prism face/cap signed distance is 1-Lipschitz in the complete equipment-local
point. Independently check ALL 121 × 26,939 points against BOTH corrected load
frames at the final angle; the complete equipment-relative affine residual norm
must be below that reserve. The first off-grid proof measured only 11.4403 nm,
but is retained as evidence, not used to set a fitted tolerance.

Union the forbidden intervals and subtract them from the source domain.
Include every body's floor inequality; grip and head bounds, all 78,222 eligible
edges, fixed-sole support/drift and authored profile goals are independently
checked for the ONE resulting candidate over all 121 phases.

Select the midpoint of the first feasible component: maximum angular distance
from either of that component's boundaries, rather than a barely passing minimal
stance. This is a declared robust-margin policy, not preservation of the old
absolute arm plane. The front/RDL/kickback corrections can be visually substantial
and require inspection of the actual reimported exports. No alternative-angle
iteration or relaxed physical bound is permitted after a failed candidate.

### Final conservative virtual construction

| Exercise                   | Allowed radians         | Midpoint degrees | Non-grip depth (mm) |
| -------------------------- | ----------------------- | ---------------- | ------------------- |
| dumbbell-front-raise       | 0.166964034–0.839944190 | 28.845796        | 3.511713            |
| dumbbell-lateral-raise     | 0.130964938–0.220796342 | 10.077218        | 0.000000            |
| dumbbell-romanian-deadlift | 0.179206235–0.832284672 | 28.977080        | 3.889495            |
| dumbbell-triceps-kickback  | 0.322716015–0.944086975 | 36.291232        | 4.818198            |

All four final midpoints passed one complete nonlinear 121-frame preflight.
Worst edge ratio is 4.978146×, grip gap below 1.926 µm and head clearance above
552 mm. These are virtual-only results, not native or actual-GLB acceptance.

## Independence and retained failures

Python derives corrected semantic joints directly from immutable canonical
source functions. JavaScript independently corrects the loaded original source
and current immutable skinned body. Compare every joint, equipment declaration,
original morph and phase across all 121 samples. Preserve the exact 30 pilot
closed-grip local matrices and all native tiny influences.

The first analytic attempt is explicitly invalid: mutating a source wrist leaked
into absent/constant animation channels. Resetting to file rest also conflicts
with Three's PropertyMixer unchanged-channel cache. Restore the **previous
uncorrected sampled TRS** before evaluating the next time, then capture that
uncorrected state before the correction. Forward, reverse and permuted sampling
must produce the same complete skin, source and morph results. Failed sources
are retained as `.mjs.txt` byte-identical evidence, not runnable production tools.

The static successor core caches ORIGINAL muscle envelopes before adjusting the
source plane; every other check and tolerance is identical to the frozen core.
A mechanical source-equivalence test enforces that boundary. Actual corruptions
must include animated morph weights, shoulder/wrist rotations, grip, displaced
load tracks, unknown meshes and native raw bytes, not just node defaults.

## Native boundary and rollback

Only the parent may run approved Blender 5.2.4 LTS `cd5dc428cce1`, with factory
startup, disabled autoexec and Python exit code 1. The exporter requires exact
source/helper/plan/action/QA hashes and a fresh absent, non-symlink output folder.
It preserves prepatch GLBs, native-restoration reports and previous catalog trees,
then produces independent scene-root loads using the original geometry/action.

Actual checks cover original raw neutral geometry/topology/morph data, all named
weights/tiny influences and **every non-target byte**, original world hand and
source equipment orientation/offset, full skin floor, real load volumes, grip,
head clearance, fixed soles, loop/source identity and original edge limits.

Rollback removes this successor's new sources/tests/docs/plan/output and exact
ignore entries only. Retain all prior 61 accepted engineering IDs, old failures,
original v1 assets/profiles and original cached body. Actual acceptance and the
next work-unit commit remain parent-owned; no push, PR or review retry is implied.

## Actual exported evidence

The complete 44-file native artifact set, all manifest file hashes/lengths and 30
source bindings match the frozen source-ready candidate. The native process exit
status was not observed; no successful exit code or second export is inferred.

All four actual GLBs passed the frozen successor's full 121-frame source, raw
geometry/topology/skin, original morph, loop, 78,222-edge, whole-floor, fixed-sole
and independent actual-load-volume gates. Actual corruption tests mutate sampled
animation buffers, not ineffective node defaults. An additional independent
Python-canonical versus exported-sampler proof checks every phase, original
segment/elbow chord lengths, WORLD hand orientation, original morph envelopes,
relative angular amount and equipment orientation/offset.

| Actual candidate           | Physical non-grip depth (mm) | Physical hand gap (µm) | Segment error (µm) |
| -------------------------- | ---------------------------- | ---------------------- | ------------------ |
| dumbbell-front-raise       | 3.511223                     | 1.711923               | 0.186260           |
| dumbbell-lateral-raise     | 0.000000                     | 1.639578               | 0.109565           |
| dumbbell-romanian-deadlift | 3.889022                     | 1.476817               | 0.127880           |
| dumbbell-triceps-kickback  | 4.818091                     | 2.201248               | 0.106860           |

Raw prepatch/postpatch proof independently preserves all 26,939 native named-skin
vertices, including 735 tiny influences. Only the declared 266,160 body skin
bytes are eligible for restoration; EVERY other byte, including equipment,
animation, normals, morphs and JSON, is exact. Old source bodies/assets/failures
remain unchanged. Detailed evidence lives in this successor's `qa-report.json`,
`body-byte-proof.json` and `source-proof.json`.

Frame-61 actual reimport comparison sheets were inspected for all four candidates
in front, side and quarter views. The deliberately outward arm planes are visible;
raised/hinged/backward-extension phases remain recognizable. Existing angular
draft shoulders remain. Back views, grip/foot closeups and temporal visual review
were not performed; anatomy, clinical, human/device approval and default
activation remain separate and unclaimed.
