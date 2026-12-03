# Two physical support corrections pass actual QA

`seated-knee-extension` and `step-up` now pass independent actual physical/source QA after one analytically selected correction each. Cumulative actual engineering candidates are55uniqueIDs,45pending. Preserve all earlier sources/outputs, rejected attempts and frozen v1. No geometry, weight, tolerance or original profile changes are introduced; anatomical, clinical and device acceptance remain pending.

## Why a constant root works for one case, not both

The new interval solver samples all121 source phases against the unchanged anatomical patches, finite bench/box faces, whole-skin floor and real prop cuboids. A point can penetrate a box by more than15mm only if its inward X/Z distances exceed15mm AND its shifted Y lies in the open interval between the box's inset horizontal faces. Subtracting these open forbidden intervals from the complete support interval preserves disconnected alternatives and exact15mm boundaries; it is not repeated offset fitting.

| Case                  | Constant-root proof                                                                                                     | Declared correction                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| step-up               | Feasible root interval[3.360143636,7.928221425]mm                                                                       | Midpoint+5.644182530mm, no IK                     |
| seated-knee-extension | Empty: stationary right sole caps root at+7.928260790mm, while all-frame prop clearance requires at least+9.333911875mm | Root+10.905474857mm with stationary-right-foot IK |

For seated knee extension, the original finite bench seat gap gives an upper root bound+12.477037840mm (35mm minus the worst original22.522962160mm seat gap). The single constructive root is the midpoint between that bound and the exact prop-clearance lower bound. Right-foot IK then preserves the original ankle world position/orientation, both segment lengths and source knee bend side, with minimum all-phase reachability margin37.365957mm. The left exercise leg preserves its entire original relative choreography. Maximum right-thigh/right-shin world-rotation changes are only0.036535335/0.016787112rad. There is no iterative fitting or second candidate attempt.

The native Python construction and independent JavaScript source transform agree at ALL121 frames within2micrometers, across all canonical joints. The actual-QA declaration is separately tested to apply and restore those world transforms exactly. Original corrective envelopes are retained and independently recomputed from corrected joints: the source's maximum-driven morph selection is unchanged at every frame. This prevents a root/IK declaration from becoming permission to edit morphs or source choreography silently.

## Observed complete virtual proof

| Case                  | Edge ratio   | Prop penetration | Floor/support                                                                             | Maximum phase patch planar drift |
| --------------------- | ------------ | ---------------- | ----------------------------------------------------------------------------------------- | -------------------------------- |
| seated-knee-extension | 4.325135145x | 13.428436880mm   | Right sole+0.071739210mm; seat maximum33.223343478mm                                      | 0.373174651mm                    |
| step-up               | 4.355991006x | 13.323116426mm   | Whole-skin minimum+5.644318610mm; fixed right sole+5.715961105mm; box soles within5.716mm | 0.000051328mm                    |

Each candidate samples26,939 skin vertices and78,222 edges over121 frames. Original6x edge,15mm prop penetration,35mm finite-face support and8mm floor/drift bounds remain exact. Step-up's original right-floor phases0..1/6 and5/6..1, left-box phase1/6..5/6 and right-box midpoint remain unchanged. Both phase floor and elevated box patches are measured; seat planar drift is also measured rather than omitted. A bone-height marker is not a replacement for these actual physical skin surfaces.

## Guarded native handoff

Fresh destination: `pipeline/character-v2/catalog-v2-support-roots-1`; it must be absent, including dangling symlinks. Parent alone executes the approved Blender5.2.4 LTS/buildcd5dc428cce1 command with factory startup, autoexec disabled and Python exit code1. Required exporter/helper/plan/rigid-prop/QA SHA guards precede any output. The plan binds original source GLBs, native adapter, fixed contracts, analytic construction and independent checker. The exporter reuses the immutable processed source body, restores exact native named weights including tiny influences, saves each prepatch GLB/restoration report and snapshots ALL earlier catalog attempts for preservation.

Expected runtime30–60seconds; two actual GLBs, two prepatch GLBs, two restoration JSONs, fourteen reimported review images, three copied body/proof inputs and manifest; roughly18–28MB. No per-clip solve, installation, remote transfer, v1 mutation or runtime/default activation. Preserve any failed fresh output; no overwrite/retry-until-pass.

After export run `node scripts/character-v2-support-root-qa.mjs`. It checks actual raw native skin, unchanged geometry/topology/morph targets, declared source root/IK transforms, canonical loop/morph identity, all edges, phase contact/planar drift, visible real finite cuboids, every-frame prop identity/geometry/rigidity and whole-skin prop/floor bounds. Boolean parent checks precede cyclic object diagnostics, using the REAL scene, not a proxy. Actual corruption fixtures, before/after raw-byte proof, exact-asset views and full ordinary gates remain pending. These virtual results are not human, anatomical, clinical or device acceptance. UNREVIEWED; no native review retry or switch change.

Rollback removes only this unit's new support-root solver/virtual/preflight/plan/helper/exporter/QA/tests/doc/output and generated-format ignore entries. Retain all53 earlier engineering candidates and rejected diagnostics.

## Observed actual evidence

Parent native execution completed in approximately25seconds, exporting both candidates and fourteen review images. All five source-ready hashes remain unchanged. The frozen actual checker passes121frames/78,222edges per candidate; supplemental original-source morph and leg/side trajectory checks also pass.

| Actual case           | Maximum edge ratio | Prop penetration | Contact and trajectory proof                                                                       |
| --------------------- | ------------------ | ---------------- | -------------------------------------------------------------------------------------------------- |
| seated-knee-extension | 4.325137398x       | 13.428200230mm   | Stationary sole+0.071969413mm; seat maximum33.223566689mm; phase patch planar drift0.373174366mm   |
| step-up               | 4.355991899x       | 13.323198022mm   | Ground sole+5.715702473mm; finite box gap at most5.715834mm; phase patch planar drift0.000337484mm |

The actual pinned right foot differs from its ORIGINAL source target by at most0.235703micrometers; both original leg segment lengths are preserved within0.113087micrometers. Reachability margin remains37.365957mm. Actual right-foot travel is0 while the left exercise foot moves398.133262mm. Step-up retains side-specific original trajectories: left497.393551mm versus right724.499957mm travel. Supplemental checks compare every canonical joint against the declared root/IK transformation, not merely a movement minimum. Original morph envelope error is0 for knee extension and1.064638e-7 for step-up. Generic canonical source errors stay below0.84micrometers; loops close within0.089micrometers. No morph or source-phase adjustment was used to pass these checks.

Independent raw before/after proof checks all26,939 native named-skin vertices against the immutable raw reference. Each export restores13,308 vertices and preserves735 tiny influences. Only266,160 declared body-weight/joint bytes are eligible; EVERY other GLB byte, including real props, normals, morphs, animation and JSON, is identical. Two Python regression groups cover both positives and non-target normal/JSON mutations.

Five actual Node groups pass: both full positives, missing root lift/moved fixed ankle, exchanged dynamic step-up side trajectories, frozen original morph envelopes, and displaced/invisible/extra physical props. The first side-exchange fixture swapped only local foot tracks and had no effect because articulation is carried by their parent leg bones; the effective fixture swaps the articulating thigh tracks and is rejected. This fixture correction does not change checker tolerances or candidate bytes.

Exact actual frame61 front/side/quarter v2 views for both candidates were inspected. The seated extension visibly retains one extended left leg and supported right foot; the step-up midpoint shows both feet on the real box. Draft angular shoulders remain. No back/close-up/temporal/anatomical/clinical/device approval is claimed. Cumulative actual engineering candidates are55uniqueIDs,45pending; default/runtime activation remains unchanged. Parent work-unit commit and full ordinary closure gates are recorded separately.

Final ordinary checks PASS:142Vitest+249Node,162Python unittests, lint, typecheck, build, format, frozen-v1 preservation100IDs/420artifacts/34inputs and preview100examples/220records. All27 frozen source bindings and23 manifest-tracked native files verify unchanged; the native manifest itself plus two independent actual reports are also retained. Five original source-ready SHA guards remain exact. Parent git diff/spotcheck/commit remain pending. Existing build chunk warnings and preview needs-review states are not approvals or new blockers. UNREVIEWED; no native review retry/switch change.
