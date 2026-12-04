# Reference-owned shoulder edge proof

The authorized two-region shoulder model has a feasible **necessary mathematical
witness** across 72 retained actual trajectories and three pending source
trajectories. No quantized candidate, body variant, export, physical acceptance,
or runtime activation has been produced by this unit.

## Verify the proof

1. Run `node --test scripts/character-v2-shoulder-regions*.test.mjs` for reference,
   certificate, raw-body, corruption and independent Python/JavaScript checks.
2. Run `node scripts/character-v2-shoulder-regions-proof.mjs --check` to reproduce
   all 75 trajectories and compare every mathematical result with the saved proof.
   The initial matrix took approximately 142 seconds; this is check-only.
3. Keep the 72 accepted engineering candidates unchanged. The next unit must
   validate one quantized candidate against the full physical contracts before
   preparing any fresh native export.

## Frozen model and result

| Item                                  | Contract                                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Domain                                | Existing XY/posterior C1 collar; anterior endpoints derived from immutable neutral chest/upper-arm co-influence extents |
| Anterior core / outer Z               | `0.01979544386267662` / `0.11695960909128189` metres                                                                    |
| Ownership                             | `q = originalChest / (originalChest + originalSameSideUpperArm)`; complementary smoothstep responses                    |
| Targets                               | Existing chest slot for torso-owned response; existing same-side upper-arm slot for arm-owned response                  |
| Parameters                            | Two independent strengths in `[0, nextafter(1, 0)]`, frozen before trajectory constraints                               |
| Active / exterior vertices            | 1,114 / 25,825                                                                                                          |
| Affected eligible edges               | 3,596 of 78,222 whole-mesh edges with rest length at least 1 mm                                                         |
| Samples / constraints                 | 9,075 / 32,633,700, all 75 trajectories × 121 phases                                                                    |
| Mathematical witness                  | Torso `0.6546403754259351`; arm `0.42061284152130207`                                                                   |
| Maximum per-vertex reserve            | `9.088469949200026e-7` metres                                                                                           |
| Independent zero-strength model error | At most `8.177520416090943e-8` metres, within the reserve                                                               |
| Candidate / physical status           | Not selected / not tested                                                                                               |

The neutral geometric and semantic rule contains no exercise IDs, failing vertex
indices, pose inputs, or tunable pose-specific weights. Both Python and JavaScript
implementations preserve the existing positive semantic slots. All active tiny
slots remain positive in the tested Float32 conversions, including the upper
parameter corner. Geometry, topology, original morphs and choreography are fixed.

A future candidate adapter must apply the original-reference formula **only to
the 1,114 active extension vertices**. All other current body weights and bytes,
including the existing groin and posterior shoulder corrections, stay unchanged.
Applying the original native reference globally would incorrectly erase prior
corrections; passing current weights back through the derivation would compound it.

### Numerical contract

For each affected edge, skinning gives `A + torso*T + arm*U`. Its necessary
constraint is `norm(...) <= 6*restLength - vertexErrorA - vertexErrorB`. The six-times
limit is unchanged; subtracting the error reserve makes the condition stricter.
Convex supporting half-planes conservatively retain every feasible parameter
point. Saved planes replay from the original parameter square; the final witness
also satisfies every stored original norm constraint. Full reproduction checks
all constraints, including those already satisfied throughout the outer polygon.

The affine sampler follows the installed Three.js CPU implementation's Double
bone-world × bone-inverse transforms, not the GPU Float32 bone texture. Its error
bound covers three stages: Blender native-group Float32 storage, restored
normalized Float32 export, and normalized Float32 loader storage. Exact raw
weights and position order of all 72 actual assets are checked before the first
pose constraint; lossy loader weights are never the native reference.

There are 26,939 body positions but 26,545 unique original-native proof records.
The same coordinate must resolve to identical native semantics. Two mistaken
entry cardinality assertions failed **before any pose constraints**. Their source,
contract and logs remain under `shoulder-regions-1/`; `contract-3.json` corrects
only those setup assertions. The neutral model, parameter bounds, error reserve,
sampling and six-times condition did not change between entries.

The existing baseline is not simply `fround(ideal weight)`: 124 active vertices
differ from that shortcut because native Float32 weights are normalized again
during restoration. Normalizing the retained existing native proof reproduces
the raw baseline exactly. The affine baseline's bounded rounding difference is
explicitly measured, never concealed by rewriting old assets or refreshing proof.

## Boundaries and next gate

The earlier one-scalar field is retained as a rejected diagnostic under
`pipeline/character-v2/shoulder-scalar-rejected/`. Its empty interval is not reused
as authority for the new model. The new evidence is bound by
`pipeline/character-v2/shoulder-regions-1/contract-3.json` and
`edge-feasibility.json`.

This proof is necessary, **not sufficient**: it does not establish support,
grip, cuff, band, equipment clearance, floor contact, anatomical suitability,
clinical correctness, physical-device behavior or full temporal visual acceptance.
The pending dead-bug and pullover source trajectories still have independent
physical failures. A single quantized candidate must undergo complete virtual
physical regression against all 72 retained actual trajectories before export.
Existing validators bind the old body, so a new reference-aware checker must
preserve their physical predicates rather than bypass their provenance assertions.

Rollback removes only this unit's new shoulder model, proof/checker/tests,
diagnostic files, documentation and specific formatting exclusions. All prior
assets, sources, failed evidence and runtime behavior remain unchanged. The parent
owns any commit and native work. Scope remains explicitly **UNREVIEWED** under the
user's earlier refusal to retry native review; no review approval is claimed.
