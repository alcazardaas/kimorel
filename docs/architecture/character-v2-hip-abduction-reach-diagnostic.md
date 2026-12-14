# Hip-abduction placement-family rejection

## Result and scope

The bounded **pelvis WORLD-Y translation plus torso placement** family is rejected for `side-lying-hip-abduction`. This is a necessary-condition proof, **not a general impossibility result for the exercise**, a source-ready exporter, a migrated asset, or anatomical approval. Accepted engineering progress stays **84/100**.

The family retains original pelvis orientation and X/Z, the original left ankle WORLD position/orientation, exact thigh/shin lengths, original corrective morph inputs, and shortest-arc segment transport without additional axial twist. The proof permits every knee bend plane and arbitrary spine/chest orientation, a conservative superset of a single torso-side-bend parameter. The spine origin follows the original pelvis; the spine-to-chest segment length is fixed. Arm endpoint-preserving IK cannot alter these patch vertices: none has an arm influence. This rejection does **not** cover pelvis X/Z translation, pelvis rotation, endpoint changes, new axial twist, altered weights, or changed contact domains.

## Derivation

Let `H`, `K`, `F` be the original left hip, knee and fixed ankle; `u=|K-H|`, `l=|F-K|`, and `d=(F-H)`. For a vertical hip displacement `r`, even an unrestricted two-segment knee must satisfy

```text
dx² + (dy-r)² + dz² <= (u+l)²
r in [dy - sqrt((u+l)²-dx²-dz²),
      dy + sqrt((u+l)²-dx²-dz²)]
```

Phase0 therefore restricts root Y to **[-5.829846690,+5.829931140] mm**. The allowed reach sphere is deliberately closed, including the straight-leg boundary; no strict-IK exclusion is needed to reject the family.

The original and maximum permitted thigh/shin cone angles follow the cosine rule. Over this near-extended chain, the cone decreases with chain distance; the checker verifies the monotonicity condition. Adding the maximum direction change encloses segment rotation for every knee bend plane. Shortest-arc transport bounds a point's displacement by the chord `2*rho*sin(theta/2)`. The knee origin displacement additionally includes the upper-segment chord. The pelvis contribution only translates; the fixed foot contribution does not move. A spine-weighted contribution is bounded below by the spine origin minus its radius; a chest-weighted contribution additionally subtracts the original spine-to-chest length. These torso spheres permit arbitrary orientations rather than a sampled successful angle.

Apply these inequalities independently to every positive native skin contribution, then sum its nonnegative weight. All **172 original fixed pelvisSide vertices** remain at least **13.883509496 mm** above the floor; limiting vertex **14296**. The unchanged contact upper bound is **8 mm**. A conservative **0.0001 mm arithmetic allowance** is subtracted from every resulting bound; it is not an increase to a physical tolerance. Thus even the lowest possible patch contribution remains **5.883509496 mm** too high.

The original source is already overconstrained before attempting to ground the shoulder. No guessed root drop or torso offset is exported.

## Independent reconstruction and checks

- The Node checker reloads pinned original source bytes and current shoulder-native neutral body, preserves the fixed 172/146 pelvis/shoulder selectors, and reconstructs all121 phases, all26,939 skin vertices and all78,222 eligible edges. Original whole-skin and edge gates pass; pelvis/shoulder gaps remain. Its independent bulk skin calculation agrees with installed Three replay at each phase's extrema.
- The Python verifier independently parses raw GLB geometry, positive named weights, inverse bind matrices and sparse corrective morph targets. It obtains original canonical phase0 joints/morphs from the original Python motion registry, not the Node report's coordinates. Its minimum is **13.883537704 mm** at the same vertex; the largest per-vertex lower-bound difference is **0.000032819 mm**, and the largest canonical chain difference is **0.000070016 mm**. Both independently reject the same family.
- Corruption fixtures reject forged contact gates, widened reach intervals, altered bounds, incomplete/duplicated patch vertices, unsupported influences, negative weights, nonfinite chain data and another exercise/frame identity. A deliberately expanded torso sphere destroys rejection, proving the result is not a hard-coded verdict.
- Independent original121-phase Python checks preserve original left ankle transforms and bilateral segment lengths. No corrected action, exporter or native asset exists; native full-main/export/render/actual-GLB tests are **not applicable**, not passed or skipped actual evidence.

Commands (Node26.13.1, 512MiB V8, concurrency1; Python bytecode disabled), sequentially:

```sh
node --test --test-concurrency=1 scripts/character-v2-hip-abduction-feasibility.test.mjs
python3 -m unittest pipeline/tests/test_hip_abduction_reach.py
node scripts/character-v2-hip-abduction-feasibility.mjs --check
python3 pipeline/character-v2/hip_abduction_reach.py
node --test --test-concurrency=1 scripts/character-v2-floor-surfaces-qa.test.mjs
node scripts/character-baseline.mjs
```

The initial Python replay rejected sparse morph accessors rather than silently ignoring them; its failure and pre-fix source/report snapshots are retained. The final raw reader supports explicit sparse payloads. Initial lint found only unqualified `structuredClone` in the new test; the corrected test uses `globalThis.structuredClone`. Neither correction changed any physical gate or existing source.

## Preservation, rollback and next boundary

Evidence is isolated in `pipeline/character-v2/hip-abduction-source-diagnostics-1/`, the two new checker/test pairs and this document. Prior84 assets/reports, native-bound sources, v1 inputs, cuff/axial diagnostics and the separate upper-back diagnostics remain unchanged. No native command or export forecast is offered for a rejected family. Roll back only this new diagnostic unit and its task-ledger section; no asset or runtime rollback is needed.

HA-A source-ready and HA-B actual migration remain open. A different placement family would need a separately bounded derivation and fresh proof; this unit does not choose or authorize one. No clamshell/open-book implementation, native job, review, remote operation, dependency/default change, anatomy/clinical/device approval or full-suite claim follows. The existing shoulder-regions broad-suite gap remains open.
