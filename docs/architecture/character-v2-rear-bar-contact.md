# Rear-bar contact correction: source-ready pair

## Scope and status

`barbell-back-squat` and `barbell-good-morning` share one source/equipment correction and exporter. This is **virtual/source-ready evidence, not an actual export or migration acceptance**. The accepted engineering inventory remains 81. Runtime defaults, original v1 assets, native-bound helpers and the separate upper-back diagnostics are unchanged.

## Problem and construction

The original complete 121-phase checker rejects both exercises only for bar/upper-back contact: maximum gap about 47.0806 mm exceeds the unchanged 35 mm limit. Original grips, sole support, finite-shaft clearance and 6x deformation checks pass.

At original phase zero, the nearest eligible triangle in the fixed `upperBack` domain is `[4780, 5108, 8863]`. Its nearest finite-shaft section point is `(0.004479262013, 0.030109844723, 0.050832212636)` metres in the bar frame, giving an axis distance of 59.080594028 mm. The permitted shaft-axis distance interval implied by the existing -3 mm shaft clearance and 35 mm contact limits is `[9, 47]` mm. Its midpoint is 28 mm. Moving the bar toward that original triangle by the derived difference yields the shared chest-frame offset:

```text
(0, +0.015839919612907483, +0.02674135882455648) metres
```

This is an explicit 31.080594 mm equipment/hand placement change, not a minimum-change or anatomical claim. No thresholds, patches, geometry, weights or source profiles were fitted. Original bar geometry, grip span, hand orientations and relative bar/chest-frame choreography are preserved. Bilateral two-bone arm IK retains each original bend-plane projection and exact original upper-arm/forearm lengths. All other canonical joints are unchanged. Corrective morph weights are computed from the **original canonical frames before arm IK** and never recomputed from corrected arms.

## Complete virtual proof

| Metric                           |      Back squat |    Good morning |
| -------------------------------- | --------------: | --------------: |
| Samples                          |             121 |             121 |
| Maximum bar/contact gap          |    16.000042 mm |    16.000047 mm |
| Minimum non-grip shaft clearance |     1.553422 mm |     1.553400 mm |
| Minimum plate clearance          |   164.286876 mm |   146.288227 mm |
| Maximum hand/shaft gap           |     0.053725 mm |     0.053774 mm |
| Worst posed/rest edge ratio      |       4.978099x |       4.978099x |
| Fixed sole planar drift          | below 0.0001 mm | below 0.0001 mm |

All original whole-skin, finite-shaft, plate, load-ground, grip-marker, anatomical support, authored travel and 78,222 eligible-edge checks remain active. Independent Python canonical frames and JS virtual poses/equipment agree over all 121 phases. Python tests separately prove original morph identity, exact arm lengths, unchanged non-arm joints and physical marker coincidence. Physical negative fixtures reject no correction and excessive displacement.

## Reproduction and native boundary

Use pinned Node 26.13.1 with `NODE_OPTIONS=--max-old-space-size=512` and Python with `PYTHONDONTWRITEBYTECODE=1`. Run one foreground job at a time:

```sh
node --test --test-concurrency=1 scripts/character-v2-rear-bar.test.mjs
python3 -m unittest pipeline/tests/test_rear_bar.py
node --test --test-concurrency=1 scripts/character-v2-shared-loads.test.mjs scripts/character-v2-shared-loads-qa.test.mjs
node scripts/character-v2-rear-bar-plan.mjs --check
node scripts/character-baseline.mjs
```

The full exporter main is executed in Python tests with only native export/render boundaries explicitly doubled. Those tests exercise real helper selection, manifest serialization, installed exporter hash pins, wrong version/build, changed source hashes, fresh-directory and dangling-symlink refusal. They are **not native export proof**. Actual-only binding/raw/physical/source proof tests remain skipped until the parent creates the fresh output.

`pipeline/character-v2/rear-bar-source-ready-1/native-command.txt` contains the exact guarded invocation. The parent must reverify approved Blender 5.2.4 LTS/build `cd5dc428cce1`, source hashes and absent nonsymlink `catalog-v2-rear-bar-1` before executing once. The command requests one thread and disables automatic scripts. Estimate: 1–5 minutes and 15–30 MiB, based on recent two-clip jobs; not a wall-clock, process-priority, RSS or GPU guarantee.

## Pending acceptance and rollback

Actual native files/source bindings, original native weights and non-target bytes, original morphs/segments, all actual 121-phase physical gates, genuine animated corruption fixtures, actual reimport views, applicable ordinary checks, independent verification and a parent work-unit commit are still required before accepting 83. Human/anatomy/clinical/device/full-temporal approval and runtime activation remain separate. The older broad shoulder-regions Node-suite gap stays open. This candidate remains explicitly **UNREVIEWED** under the existing refusal.

Rollback removes only the isolated rear-bar helper/exporter/plan/validators/tests/docs/source-ready evidence. It does not remove the earlier upper-back diagnostic or change any of the 81 accepted assets, caches, original profiles or frozen sources. Earlier failed lint/format and pre-final snapshot diagnostics are retained rather than rewritten.
