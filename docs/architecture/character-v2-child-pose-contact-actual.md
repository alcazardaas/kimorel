# Actual child pose contact proof

The parent-owned native export exited successfully. One actual child-pose clip passes the unchanged engineering gates; independent verification and the parent commit remain pending. The 74 previous assets are unchanged. This gives **75 scoped engineering candidates**, not anatomical or device approval.

## Observed proof

| Check                      | Result                                                                            |
| -------------------------- | --------------------------------------------------------------------------------- |
| Native provenance          | 13 native files, 53 causal source bindings, exact hashes                          |
| Actual source and geometry | Original four-second `hold`, 121 samples, 26,939 positions, 78,222 eligible edges |
| Whole-skin floor           | −4.57518 mm, unchanged 8 mm bound                                                 |
| Whole-mesh edge ratio      | 5.364905×, unchanged 6× bound                                                     |
| Contact phase planar drift | 0                                                                                 |
| Raw restoration boundary   | 13,308 vertices / 266,160 eligible bytes; every non-target byte exact             |
| Focused Node               | 8 passed, no skips; 13.43 seconds                                                 |
| Relevant Python            | 11 passed (6 new + 5 sibling); 3.76 seconds; native boundaries doubled            |
| Vitest                     | 142 passed; one worker, file parallelism disabled                                 |
| Other ordinary checks      | Build, typecheck, lint, formatting, frozen-v1 and preview validation passed       |

Checks ran one at a time with a 512 MiB V8 old-space cap where applicable. Recursive package concurrency was requested as one. These are execution settings, not measured OS/RSS/GPU caps. Native CPU threads were requested as one; the parent observed exit0. No native rerun occurred during writer closure. Existing Vite chunk-size warnings remain.

Only two exact formatting-ignore entries preserve the copied native proof and observed QA-report JSON serialization. No source validator, test or native byte is rewritten for formatting. Tests and documentation were deliberately excluded from native causal-source bindings; active executable tests require no historical exception or new skip.

## Visual limits

The actual frame61 v1/v2 front, side and quarter comparison sheet was inspected. Hands and knees are near the floor. Rear feet are visibly strongly upturned by about 65 degrees; this is **not flat-foot or anatomical approval**. The existing angular shoulder, back and axillary draft remains. Back/closeup/temporal/clinical/physical-device review was not performed. All human/anatomical/device flags stay false.

## Scope and remaining work

Actual, original-v1 and reference-body GLBs were checked for external buffer/image URIs: none. Prior 74 asset and16 priorreport hashes are unchanged; childspose is a disjoint new ID. Twenty-five migrations remain:14 basic, 2 support, 7 loaded, 1 band and 1 wheel.

The unrelated unchanged `shoulder-regions.test.mjs` coverage gap remains unconfirmed and was not retried. The broad Node prefix, full 205-test Python suite, all 75-trajectory matrix and browser/device checks were not rerun. No full-suite PASS is claimed.

Final evidence: `pipeline/character-v2/catalog-v2-child-pose-1/closure-evidence.json`. Durable sequential logs: `pipeline/character-v2/child-pose-closure-1/`. Native actual report: `qa-report.json`; its read-only reproduction command is `node --max-old-space-size=512 scripts/character-v2-child-pose-report.mjs --check`.

Runtime selection remains unchanged, and native review remains explicitly unreviewed. Rollback removes only this unit's new source/export/proof/checker/test/doc/output paths and its two formatting-ignore entries, never the existing assets.
