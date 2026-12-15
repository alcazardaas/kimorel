# Isolated floor-press correction

Engineering source preparation only until an actual native export and independent
proof complete. Accepted86/14pending remains unchanged. Fly and side-lying dumbbell
external rotation are not included. No runtime/default, anatomy, clinical or device
approval is implied.

## Construction

Original full121 source has an empty uniform-root intersection
[+0.438462,-14.103490]mm: the fixed back patch reaches22.103490mm above the floor,
and own forearm vertices penetrate the original dumbbell plates by24.994383mm.
Changing authored grip origins, handle span or hand WORLD orientations is excluded.

The elbow is rotated around the original shoulder-to-wrist line, preserving both
WORLD endpoints and the exact two original arm lengths. Upper-arm and forearm
orientations rotate together; hand and digit WORLD orientations remain original.
Each posed skin point is a constant plus cosine/sine under that rigid rotation,
including original positive blended influences. The exact finite original12-sided
shaft and plate half-spaces produce forbidden angular interval intersections for
penetration greater than14.98mm (20µm planning reserve below the unchanged15mm gate).
The complement intersects across all121 phases, separately per arm. The midpoint
of the admissible component nearest the original angle is selected, not a grid or
anatomical-domain fit. The full simultaneous two-arm physical check remains
mandatory; separate-arm construction is not a universal feasibility certificate.

A uniform root derives from the original whole-skin8mm lower bound plus20µm reserve.
The frozen bench chest-origin constant-length arc is reused with chest WORLD
orientation preserved. Complete121 fixed-back witness interval unions derive the
nearest spine pitch with20µm support reserve. Original neck zero is retained when
admitted by the complete whole-skin floor interval. No bench or new prop is added.
Original morph envelopes are computed BEFORE corrections. Source sampler state is
restored before each sample and on close, including unanimated constant channels.

The original physical validator then rechecks all26939 skin vertices,78222 rest
edges, fixed soles/sacrum/back domains, original hand-handle8mm gap/head2mm clearance,
closed12-sided dumbbell/body15mm depth and6x deformation. No gate/domain changes.
An original12-sided oriented-triangle comparator accepts native NORMAL splits
without first-vertex assumptions; missing cap/side/empty or changed geometry rejects.

## Boundaries and verification

- `scripts/character-v2-floor-press.mjs`: analytic construction and virtual proof.
- `pipeline/character-v2/floor_press.py`: independent canonical Python correction.
- `floor_press_action.py`: frozen original dumbbell action with only frame-provider
  injection; geometry and authored hand-relative offsets remain byte-for-byte code.
- `build_floor_press.py`: approved5.2.4LTS/build/source/exporter pins, fresh output,
  explicit native prepatch capture and exact native-weight restoration.
- `character-v2-floor-press-qa.mjs`: actual raw/non-target bytes, original envelopes,
  declared source placement, layout-aware geometry, full physical reimport proof.
- Focused Node/Python tests include genuine actual corruptions. Actual-only tests
  SKIP before export and do not establish native readiness themselves.

Retained failures include the initial neck endpoint selector choosing−.25 despite
an interval containing original zero (back11.784588mm rejected unchanged8mm gate),
the missing canonical motion-strength source pin detected by manifest consumer,
and the test-only synthetic clavicle lookup absent from this original source rig.
No frozen proof, body, original grip or threshold was repaired to hide a failure.

Rollback removes only the isolated floor-press helper/action/exporter/plan, JS proof
and tests/docs/new fresh outputs as a coherent unit. Earlier86 assets25reports,
bench109bindings110source-ready snapshots, all prior native/hip/upper-back diagnostic
bytes remain protected. Parent owns one actual native invocation and independent
commit; the writer does not run Blender or Git. Exact guarded command, snapshot,
check logs and preservation audit live under `floor-press-source-ready-1` when ready.

## Observed source preparation (2026-12-14)

Full121 selected virtual physical proof passes with root+0.458462242mm,
spineX−0.073718854rad, neck0 and elbow planes left−0.381889762/right+0.342723861rad.
Back7.98mm maximum, whole-skin−6.470092mm minimum, dumbbell/body14.955044mm,
hand-handle1.901µm maximum gap, edge4.978127312x. These are virtual measurements,
not exported results. Actual reimport and actual-only corruption tests remain pending.

Observed6NodePASS/5actual-onlySKIP45.199s,8PythonPASS3.007s (native/export/render
boundaries explicitly doubled),6matching reused-load regressionsPASS0skip0.322s,
exact plan reproduction/baseline/scoped ESLint/Prettier/4PythonASTPASS. Initial
ESLint undefined Node globals and a test-only Python string quote error are retained
in logs; imports/global qualification and quoting were corrected before freeze.
Source-ready remains distinct from actual-native completion and independent commit.
