# Superman actual-export engineering evidence

## Scope and identity

The parent ran the exact source-ready command once with the approved Blender 5.2.4 LTS/build `cd5dc428cce1`; parent observed exit 0. `--threads 1` was requested, not proof of an effective RSS/GPU/process-priority cap. The native log's last render timestamp is approximately 8:38, exceeding the earlier 30–90 second forecast; no tighter cost guarantee is inferred.

Fresh output is isolated in `pipeline/character-v2/catalog-v2-superman-1`. The manifest's 13 native files and 58 causal source bindings match exactly. Source-ready proof and every bound source remain unchanged. Actual exercise GLB SHA-256:

`6451e1462b001130fd959b008ff7c1b3e493c6d71381972d4873e58198fcf508`

## Observed actual checks

All 121 canonical repetition phases over four seconds pass the unchanged whole-skin, pelvis-front support, drift, chest articulation and 6× deformation gates:

| Metric                                                 |                Actual result |
| ------------------------------------------------------ | ---------------------------: |
| Minimum whole-skin Y                                   |              -7.501175774 mm |
| Pelvis-front support minimum / maximum                 | 4.783578644 / 7.500847307 mm |
| Chest articulation                                     |              0.120000109 rad |
| Worst posed/rest edge ratio, all 78,222 eligible edges |                 5.218147015× |
| Core source joint error                                |                  0.430927 µm |
| Core original morph error                              |                            0 |
| Independent Python canonical joint error               |                  0.394603 µm |
| Independent original segment-length error              |                  0.196907 µm |
| Independent original morph error                       |                            0 |

Raw named weights retain 735 tiny positive influences. The explicit body restoration changes 146,787 bytes within the 266,160-byte JOINTS/WEIGHTS whitelist across 13,308 restored vertices; all non-target bytes remain exact. No native artifact was rewritten after export.

Eight focused Node tests pass with zero skips, including genuine animated root-down/root-up physical rejection, animated original-morph corruption rejection, non-target byte corruption, exact consumer identity and full source/physical proof. Twelve relevant Python tests pass; their native export/render boundaries are explicitly doubled, not additional Blender runs. Independent actual-report and Python-source-proof exact reproduction pass.

Sequential ordinary checks pass: 142 Vitest tests in 16 files, typecheck, build, lint, formatting, frozen-v1 preservation, and preview identity validation. Existing Vite chunk-size and Vitest deprecation warnings remain. Formatting initially flagged only the copied native weight proof and observed actual QA JSON; two exact ignore entries preserve their bytes. The old incomplete shoulder-regions Node-suite check remains open; no broad Node/full-suite, browser or device pass is claimed.

## Visual evidence and limits

The actual reimport comparison sheet was inspected at frame 61 in front, side and quarter views, using the same view framing for v1/v2. The pelvis appears near the reference plane with chest/limbs raised; the v2 body retains visible angular/ridged shoulder, elbow and upper-back draft characteristics. The views do not establish anatomical quality or full-motion acceptability. Back views, closeups and temporal review were not performed.

## Closure and rollback

`closure-evidence.json` binds native identity, actual results, source proof, logs, the previous 76 accepted assets and 18 reports, pending IDs and human flags. Scoped actual candidate count is 77, with 23 still pending; accepted engineering count stays 76 until parent independent verification and work-unit commit.

Runtime/default activation and human/anatomical/clinical/physical-device/full-temporal approval remain pending. Explicit UNREVIEWED status is preserved. Rollback removes only this isolated superman unit and its fresh candidate output; it does not modify v1, cached body inputs, the previous 76 exports, or failed historical evidence.
