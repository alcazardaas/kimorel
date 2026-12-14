# Hip-thrust measured root placement

## Scope and status

Source-ready only: no native export or actual-GLB acceptance yet. Accepted count
remains84/16pending. This unit changes only the uniform world-Y placement of the
original body and bar/pad/grip assembly. The original bench stays fixed. Original
relative joints, rotations, segment lengths, morphs, geometry, native weights,
source profiles and motion remain unchanged. No anatomy/device/default approval.

## Construction

At each of121 canonical samples, project the fixed nine eligible upper-back
vertices inside the original finite bench-top footprint. Each vertex contributes
a closed root interval for its unchanged35mm support bound. Intersect the unions
across every phase with whole-skin and both fixed-sole8mm bounds and the declared
bounded root domain. Subtract open whole-skin bench-volume intervals where the
unchanged15mm penetration limit would be exceeded. Boundaries remain permitted.

The complete feasible interval is[-8.000053584025175,-4.607161508294655]mm. Its
midpoint is−6.303607546159915mm: a measured interval choice, not a guessed offset,
minimum-displacement claim, search or tolerance fitting. The excluded bench
penetration union[-635.1642354093265,-23.849407158651414]mm is disjoint from it.
The original root0 fails only raised support:39.607161508mm exceeds35mm.

At the selected root, full121 physical preflight has no failures: support
33.303553962mm; whole-skin floor−6.303553962mm; bench penetration2.850460353mm;
pad contact26.863738281mm; pad clearance8.433985361mm; shaft clearance33.424357119mm;
plate clearance179.291663713mm; grip drift0.077612645µm; hand gap0.053642962mm;
edge4.978113054x; original pelvis travel209.074854851mm.

## Reproduction and independent boundaries

Use pinned Node26.13.1/pnpm10.15.0,512MiB V8, concurrency1 and Python bytecode off.
`node scripts/character-v2-hip-thrust-plan.mjs --check` reproduces the full plan.
`node --test --test-concurrency=1 scripts/character-v2-hip-thrust.test.mjs scripts/character-v2-hip-thrust-actual.test.mjs`
checks interval boundaries, complete original/corrected/bad roots, independent
Python canonical joints/rotation/morph/physical bar correspondence and consumer
identity. Actual-only checks remain skipped until the native output exists.
`python3 -m unittest pipeline/tests/test_hip_thrust.py` executes pure source and
full exporter-main identity/hash/version/build/fresh/symlink/exporter-pin guards;
only native export/render/action boundaries are explicitly doubled.

The isolated exporter reuses frozen shared-load action, physical bench geometry
and exact pilot export options. It retains a prepatch GLB and restoration report.
Actual QA requires raw native named weights before loader normalization and exact
non-target-byte preservation, finite original geometry/hierarchy, fixed bench,
body+bar root delta, full121 physical gates and original source/morph/segment
reimport proof. Actual corruption fixtures cover raw JSON/POSITION, animated bar,
original morph envelope and displaced bench physical support.

After the parent verifies the approved Blender5.2.4LTS/cd5dc428cce1 identity and
hashes, the exact guarded invocation is in the source-ready directory. Fresh
`catalog-v2-hip-thrust-1` must be absent and nonsymlink. It requests threads1 and
no autoexec. Forecast1–5minutes/12–25MiB from recent one-clip exports, not a
wall-clock/RSS/GPU guarantee. Expected13 native files plus manifest. No retries or
overwrite; preserve any failed output.

After native export, sequentially run the actual report and source-proof entry
points, then focused tests, reimport view inspection, applicable ordinary checks,
independent proof and parent commit before count85. No source-bound mutation to
fit an exported result. Rollback only this isolated unit; preserve prior84/v1,
frozen helpers, all earlier diagnostics and separate upper-back paths.
