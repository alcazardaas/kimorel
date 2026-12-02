# Six native band exports remain rejected diagnostics

Six palm-band GLBs were exported, but their normal-representation proof failed.
They are **not engineering-validated candidates**. The project remains at 52
engineering candidates with scoped actual proof and 48 pending exercises. No
human, anatomical, clinical, temporal or physical-device acceptance is implied.

## What the diagnostic unit proves

- The uniquely named body has 50 semantic joints; the independent band has two.
- The narrow body adapter restores only declared active JOINTS/WEIGHTS elements.
  Independent raw checks compare every inactive/non-body byte exactly before and
  after patching, including the complete band skin, sparse morphs, JSON, images
  and animations. All six byte proofs and raw native named body-weight checks pass.
- Neutral body geometry/topology and native morph targets pass before the normal
  gate rejects each actual candidate. Later posed-body and physical gates are
  **not reached**, not silently approved.
- All twelve first-attempt source text/hash snapshots and five partial output
  hashes are retained and verified. Both native attempt directories remain intact.

The body geometry/weights, original band geometry, fixed anchors and canonical
motion inputs were not changed to force a pass. The original single-skin helper
remains unchanged. The new adapter validates legal unrelated implicit-zero/sparse
morph storage without modifying it; body POSITION/JOINTS/WEIGHTS remain dense.
Sparse aliases, overlaps, bad indices and invalid bounds fail closed.

## Why normal proof is rejected

The frozen actual checker first rejected source-to-native tube normal differences.
Three replay scripts and their failures are retained; no certificate was issued.
The final source replay diagnostic covers every normal in all six actual assets:

| Complete diagnostic              |       Count |
| -------------------------------- | ----------: |
| Normal vectors / Float32 words   | 432 / 1,296 |
| Mismatching vectors / words      |   108 / 120 |
| Signed-zero-only differing words |          96 |
| Nonzero-value differing words    |      **24** |

Every asset has four nonzero differing words at terminal source vertices 65 and 71. For example, expected `0x3f3504f4` differs from actual `0x3f35083b` or
`0x3f3501ad`. Canonicalizing only zero sign STILL leaves all 24 nonzero mismatches.
The cause of those terminal-ring differences is unresolved. The diagnostic
records matrix multiplication dtype **float32**; an earlier float64 assumption
was disproven and is not retained as a technical fact.

The pinned exporter reads custom corner normals, rounds to four decimals,
normalizes, applies the normal matrix, normalizes again and converts to Y-up. The
attempted replay has not established exact equivalence with that complete native
path. No fourth native job, fitted normal values, epsilon widening, zero-sign
bypass, normal-byte patch or re-export is performed by this closeout.

`scripts/character-v2-band-normal-codec.mjs` imports without requiring a nonexistent certificate, so
ordinary test collection works. Its proof getters still reject the current
24-word failure explicitly. Strict fixtures reject magnitude-bit changes,
signed-zero differences and nonfinite values. This is diagnostic test success,
NOT actual asset acceptance.

## Virtual feasibility is separate

The six palm cases are row, chest press, pull-apart, face pull, external rotation
and internal rotation. Their earlier complete virtual 121-frame plans remain
retained. A constant body correction of approximately +7.1445 mm is the midpoint
of the all-frame whole-skin/sole 8 mm and fixed-endpoint 2 mm intersection,
approximately [6.3609, 7.9282] mm. Source anchors and band trajectories do not move.

Virtual maxima/minima: edge ratio 4.978112× against 6×; marker drift 1.2164 mm
against 2 mm; palm/tube gap 0.2950 mm against the conservative 2 mm gate; tube/body
triangle clearance 6.9704 mm against the original −3 mm allowance. Anchor-post
AABB separation is a conservative certificate, at least 186.5688 mm, not an exact
closest-surface measurement. The original 9 mm tube radius and appropriate 10 cm
terminal hand trim remain unchanged. V1 skin boxes are not new-body selectors.

Those virtual results do not replace the unreached actual 121-frame body source,
digit/morph/loop, whole-skin/contact, endpoint/anchor and full tube-clearance gates.

## Reproduce the rejected result

1. `node scripts/character-v2-bands-diagnostic.mjs --check` revalidates the frozen
   native source/output hashes, six raw byte/native-body proofs, complete normal
   diagnostic and six expected normal-proof rejections against `qa-report.json`.
2. The frozen `character-v2-bands-qa.mjs` still fails its original normal check.
   The static `character-v2-bands-actual-qa.mjs` also refuses current normal proof.
   Neither command is a successful asset-validation command.
3. Run ordinary software/preservation checks separately. Passing tests or builds
   quality-gates this **rejected diagnostic work unit**, not the six assets.

All six actual frame-61 front/side/quarter sheets were inspected: the visible
band/post and unilateral/paired hand poses are present. No temporal, back,
hand-close-up, qualified anatomy or physical-device acceptance was obtained.

## Pending work and rollback

| Pending family | Exercises |
| -------------- | --------: |
| Basic          |        14 |
| Support        |         6 |
| Loaded         |        14 |
| Band           |        13 |
| Wheel          |         1 |

All thirteen band cases remain pending: these six have rejected normal proof;
the other seven still require independent cuff/handle/seated-support contracts.
Their partial body-floor/sole intervals do not establish attachment feasibility.
The wheel's previous infeasibility and other family rejections remain unchanged.

Codec investigation is frozen. A separately authorized investigation must resolve
the native normal representation before actual band proof can continue. No
all-100 completion or default activation occurs here; v1 fallback and all frozen
v1 assets remain unchanged. Parent owns commits and native operations; this work
is UNREVIEWED, without a review retry or switch change.

Rollback removes only the isolated band sources, plans, diagnostic scripts/tests,
document and two new attempt directories. Keep earlier helpers, attempts and v1.

## Observed software quality gate

The rejected diagnostic unit passes 142 Vitest tests, 228 Node tests and 152
Python unittest cases. Lint, typecheck, build, format, frozen-v1 preservation,
preview validation and `git diff --check` also pass. Preservation verifies all
100 v1 exercises, 420 artifacts and 34 legacy inputs; preview retains needs-review
status for 220 records. These results do not turn the six rejected GLBs into
engineering-validated candidates.
