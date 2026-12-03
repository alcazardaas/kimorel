# Exact numeric normals unblock the six actual band checks

The six retained `catalog-v2-bands-2` exports now pass a separately named **exact finite Float32 numeric-value** proof and the complete original physical validator, with only its normal assertion replaced. No GLB, source motion, body patch, physical tolerance, or previous failure record changed. The scoped engineering inventory is 61 candidates and 39 pending; activation and human/device acceptance are separate.

## Proof contract

`kimorel.band-normal-values/v1` accepts identical finite 32-bit normal words, or two words whose magnitude bits are both zero. Thus `+0` and `-0` are equal numeric vector components. Every other bit difference, including one ULP or a subnormal, fails. NaN and Infinity fail even when their bits match. Existing unit arithmetic and source-outward predicates remain enforced.

The immutable reviewed v4 diagnostic supplies the independently constructed expected records **before actual NORMAL reads**. Its SHA-256, frozen replay source, source geometry/helper/action, plan, native manifest and six full GLB hashes are bound. All 72 POSITION encodings per asset must match exactly, with a unique mapping. The certificate records 432 numeric normal vectors and 96 opposite-zero-sign equivalences, not byte identity.

This explicit auxiliary contract corrects an overstrict representation assumption. The original validator already uses numerical vector distance, which treats signed zeros equally; the viewer consumes transformed/skinned numerical normals rather than their serialized bit patterns. The tradeoff is deliberate: this proof does **not** certify byte-identical normal encoding, bit-identical GPU execution, identical reciprocals/sign-sensitive operations, or general interchangeability of signed zeros in arbitrary programs.

## Historical evidence remains failed

The original pre-encoding normal comparison and earlier v3 exact-codec check still reject their original evidence. The v4 native exact-byte replay remains rejected: 96 signed-zero differences, zero nonzero differences and zero POSITION differences. `band-normal-encoding-certificate-4.json` remains absent. None of those failures is renamed a pass or rewritten. No further Blender job, fitted matrix, canonicalization, epsilon widening, export, or normal mutation was used.

New evidence paths:

- `pipeline/character-v2/band-normal-value-certificate.json`
- `pipeline/character-v2/catalog-v2-bands-2/actual-numeric-qa-report.json`

The new static `character-v2-bands-numeric-qa.mjs` body is regression-compared against the entire frozen `character-v2-bands-qa.mjs`, allowing only the explicit normal predicate substitution plus import/CLI separation. The checker retains raw two-skin validation, exact native body weights, every non-body/inactive byte, neutral geometry/topology/morph identity, independent band/anchor transforms, full 121-frame body/semantic-joint/deformation/palm/endpoint/loop comparisons, all eligible rest edges and physical floor/sole/clearance/contact gates. All six pass with original bounds.

| Actual export          | Maximum edge ratio | Minimum band clearance (mm) | Maximum body error (µm) | Maximum endpoint error (µm) |
| ---------------------- | -----------------: | --------------------------: | ----------------------: | --------------------------: |
| band-chest-press       |           4.978084 |                       6.970 |                   0.862 |                       0.169 |
| band-external-rotation |           4.978070 |                      11.144 |                   0.729 |                       0.107 |
| band-face-pull         |           4.978108 |                      42.413 |                   1.280 |                       0.169 |
| band-internal-rotation |           4.978096 |                      43.760 |                   0.876 |                       0.107 |
| band-pull-apart        |           4.978096 |                      34.117 |                   1.053 |                       0.133 |
| band-row               |           4.978083 |                      44.415 |                   0.813 |                       0.169 |

## Checks and boundaries

Predicate fixtures explicitly accept opposite-sign zero and reject nonzero one-ULP/subnormal/nonfinite differences. All 24 retained v3 nonzero-word discrepancies across 12 vectors still fail. Misbound source, diagnostic, manifest and actual assets fail closed. Actual body skin, independent band weights/endpoint identity, trajectory, anchor and normal corruption are rejected by the unchanged integrity/raw gates; these corruptions are not claimed to reach downstream physical gates.

The v4 diagnostic is ignored by Prettier under its exact path to preserve its native SHA, not reformatted. New JSON reports/certificate use normal project formatting. Full ordinary check results are recorded in the existing task document. Current evidence is headless engineering proof; no new temporal visual inspection, anatomy, clinical or physical-device approval is claimed.

Rollback removes only the new numeric proof/checker/report/tests/document and exact diagnostic ignore entry, retaining every original GLB, frozen checker, byte proof and failed codec diagnostic. Parent-owned commits and review remain separate.
