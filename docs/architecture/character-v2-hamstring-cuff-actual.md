# Hamstring cuff actual engineering evidence

## Status and scope

The parent ran the guarded native invocation once with Blender 5.2.4 LTS,
build `cd5dc428cce1`, producing the isolated
`catalog-v2-hamstring-cuff-1` target. This is actual candidate 84, not accepted
progress: accepted engineering remains **83 / 17 pending** until independent
parent verification and the work-unit commit. CF-B remains open.

The original marker, tube, body, morphs, semantic joints, segment lengths and
contact thresholds remain unchanged. The declared cuff-center YZ construction
is the existing source-ready construction, not a new native-time correction.
All 140 source-ready snapshots and 137 native source bindings must remain exact.

## Actual 121-phase measurements

| Check                             | Observed value                |
| --------------------------------- | ----------------------------- |
| Cuff gap                          | 15.145668298 mm (25 mm limit) |
| Cuff penetration                  | 0 mm (3 mm limit)             |
| Original marker/endpoint drift    | 1.180456932 mm (2 mm limit)   |
| Seat gap                          | 29.703596151 mm               |
| Worst edge ratio                  | 4.309148795x (6x limit)       |
| Minimum band/body clearance       | 14.654878139 mm               |
| Full-surface source error         | 0.827156877 micrometres       |
| Independent canonical joint error | 0.720577513 micrometres       |
| Original segment-length error     | 0.311576451 micrometres       |
| Original morph envelope error     | 0                             |

Actual raw two-skin validation preserves the independent two-endpoint tube skin,
native named body weights, topology, neutral geometry, native morph targets and
all bytes outside the declared body JOINTS/WEIGHTS patch. The new target-bound
normal certificate permits signed-zero equivalence only: nonzero Float32 values
remain exact. This is not a byte-identity or GPU-identity claim.

The separate unbound `character-v2-hamstring-cuff-actual.test.mjs` rejects actual
JSON/body POSITION/tube NORMAL/tube WEIGHTS corruption, and modifies real native
animation tracks in memory to prove cuff-contact and original endpoint rejection.
It does not modify native-bound tests or outputs.

## Reimport-view inspection and limits

The actual comparison sheet and separate v2 side image were opened and inspected.
The sampled seated pose, bench, extended working lower leg and cuff/tube are
visible in front/side/quarter views. Existing angular shoulder, upper-arm,
underarm and waist draft shape remains apparent. The cuff and tube are pale and
small at this scale. No back/closeup/wireframe or temporal sequence was inspected;
these images do not establish anatomical, clinical, physical-device or runtime
activation approval.

## Verification and provenance

Durable worker logs are in `pipeline/character-v2/hamstring-cuff-closure-1/`.
The parent native stdout exists only in the parent tool transcript; the retained
parent-observation summary is explicitly not original stdout. No native rerun was
performed. A brief accidental overlap between actual-report completion and the
source-proof process was disclosed; both exited zero, with later checks sequential.

Full formatting initially flagged four new proof JSON files. Four exact
`.prettierignore` entries preserve their bytes; no directory wildcard, native
rewrite or historical source-ready rewrite was used. The initial failure is
retained. The older broad shoulder-regions Node-suite gap remains open; this is
not a full historical Node-matrix claim. Candidate review remains explicitly
UNREVIEWED, without START/STATUS/toggle.

For fresh independent checking, use pinned Node 26.13.1/pnpm 10.15.0,
`NODE_OPTIONS=--max-old-space-size=512`, `PYTHONDONTWRITEBYTECODE=1`, and one
foreground job:

```sh
node --test --test-concurrency=1 scripts/character-v2-hamstring-cuff-yz.test.mjs scripts/character-v2-hamstring-cuff-actual.test.mjs
python3 -m unittest pipeline/tests/test_hamstring_cuff.py pipeline/tests/test_band_body_weights.py
node scripts/character-v2-hamstring-cuff-actual-report.mjs --check
node scripts/character-v2-hamstring-cuff-source-proof.mjs --check
node scripts/character-baseline.mjs
```

Do not rerun fresh-create normal/report/proof commands against existing evidence.
Rollback removes only the coherent cuff work unit and its actual target; preserve
the separate upper-back diagnostic, all prior 83 accepted assets, v1, original
cache and frozen helpers.
