# Hip-abduction reproducible runtime-path diagnostic

## Status: PARTIAL

This unit makes the earlier in-memory calculation reproducible, pins the installed Three implementation, and independently checks the mathematical formula. It **does not establish a uniform bound for the actual Three hierarchy**. `bridge.status` is `unavailable`; `uniformRuntimeRejectionProven` is `false`. HA-RT-A, HA-A source-ready and HA-B migration remain open. Accepted engineering progress stays **84/100**. No exporter, native asset or new pose family is created.

## Exact bounded family

Only `side-lying-hip-abduction` is selected. Pelvis and torso retain original orientation and Z. Pelvis Y translation is **−27.169941367347926 mm**, constructed as the unchanged +8mm contact maximum minus the original121-phase maximum pelvis-patch minimum. X is variable. All four original ankle/wrist WORLD endpoints and orientations, exact segment lengths, original corrective morph inputs and source pole choices remain fixed. IK projects the original `K−H` pole perpendicular to the new endpoint direction and uses shortest-arc segment transport, without additional axial twist.

Necessary phase0 left-arm and phase60 right-leg reach disks enclose the complete four-chain X locus in approximately **[−403.009135761,−21.553208889] mm**. The enclosure deliberately may include unreachable points from other constraints: rejecting a superset is sufficient for the formula-only result. The fixed anatomical selectors remain172pelvis/146shoulder/262side-foot vertices. This is not a general exercise impossibility claim and does not cover pelvis rotation, other Y/Z values, moved endpoints, another pole, altered morphs, weights or domains.

## Formula result and arithmetic

The explicit source-pose quaternion/bind/LBS formula bounds skin vertex **19644**, influenced only by left thigh/shin/foot. Its Y upper bound is at most **−8.408262372 mm** over **263 closed covering boxes**,525 evaluations, depth9, zero unresolved boxes. The physical floor gate remains **−8mm**. Closed boxes touch at their endpoints; gaps, positive overlaps, duplicated boxes, wrong domains and forged bounds are rejected.

This result uses outward binary64 arithmetic. Square-root bounds do **not** assume an accuracy limit for native `Math.sqrt`: the implementation checks the guessed root's exact dyadic square with BigInt arithmetic, verifies adjacent bracketing values, and uses a bounded exact bit-order fallback if the guess is wrong. Tests deliberately supply zero, NaN and a wrong finite guess. Negative domains, nonfinite values, zero denominators and unsupported near-opposite quaternion branches fail closed. Subdivision exhaustion remains unresolved, never rejection.

The independent Python verifier uses70-digit directed Decimal intervals with separately checked square-root enclosures. It replays every box, independently reconstructs the binary64 reachable-domain enclosure, and checks raw GLB geometry, sparse morphs, inverse binds and positive named weights including the loader's Float32 normalization. Source and neutral quaternions remain explicitly identified as captured byte-bound Node-prefix constants; Python does not claim to interval-rederive their extraction. This is an independent **formula** proof, not an actual-runtime certificate.

JSON report numbers canonicalize signed zero; exact input and installed-source hashes retain byte identity. This is a numeric-value report, not a Float64 bit certificate. The initial strict JSON reproduction test exposed signed-zero serialization, and its failure, old report and checker snapshots are retained. The fix changes only new report encoding, not any source motion, asset or physical tolerance.

## Actual imported Three path

The checker pins **11 installed package files and21 actual imported method bodies** for Three0.187.0. It records source hierarchy, neutral matrices, binds, morphs and weights. Three package-manager links are resolved only through the already imported, fixed package; ordinary project inputs reject traversal and symlinks. No install or update occurs.

Three genuine point replays at deterministic interior quarter/midpoint/three-quarter X values execute:

1. Exact source-pole endpoint IK and desired WORLD matrix construction.
2. Desired-parent `Matrix4.invert()` and parent/local multiplication.
3. Actual `Matrix4.decompose()`, local `compose()` and `Object3D.updateMatrixWorld()`.
4. The installed morph and `SkinnedMesh.applyBoneTransform()` path with current weights.

For the five relevant ancestors, each replay records determinant, scale norms, normalized trace and quaternion branch. Observed point branches are trace-positive for root/pelvis/shin and diagonal-X for thigh/foot. These observations **do not prove those branches remain valid throughout the X interval**.

All three actual point values lie outside their much narrower formula-point intervals. At the midpoint:

- Formula: approximately **−194.665400748 mm**.
- Actual hierarchy: **−194.665380585 mm**.
- Difference: approximately **20.163 nanometers**.

That difference is a counterexample to identity between the two paths. It is **not a uniform error bound**, and no maximum observed error or arbitrary epsilon is used to bridge them.

## Exact missing proof obligations

The bounded implementation attempt did not establish branch-complete interval extensions or a uniform transfer theorem for:

- `Matrix4.invert()`: determinant nonsingularity and the installed adjugate operation sequence.
- `Matrix4.decompose()`: `determinantAffine()` zero fallback/sign, column norms and reciprocal scale normalization.
- `Quaternion.setFromRotationMatrix()`: trace and diagonal comparison branches and their output ranges.
- Parent/local recomposition: actual-parent products after decomposition, rather than cancelling ideal desired-parent matrices.
- Unguarded native `Math.sqrt`: source/method hashes and finitely many exact checks do not prove its output bound on every possible runtime argument. The diagnostic's exact root-bracketing kernel does not replace Three's native calls.

Consequently, a formula rejection cannot be relabeled runtime rejection. Native Float32 export, GPU skinning and all121 actual surface proof are excluded. Context7 had no0.187.0 documentation and served current documentation; its general non-uniform-parent decomposition warning was contextual only. The byte-pinned installed source is authoritative for the recorded path.

## Reproduction and limits

Run sequentially with Node26.13.1,512MiB V8, test concurrency1 and Python bytecode disabled:

```sh
node --test --test-concurrency=1 scripts/character-v2-hip-runtime-diagnostic.test.mjs
python3 -m unittest pipeline/tests/test_hip_runtime_proof.py
node scripts/character-v2-hip-runtime-diagnostic.mjs --check
python3 pipeline/character-v2/hip_runtime_proof.py --check
```

The report and independent proof use fresh-create writes during authorized preparation; checks do not overwrite evidence. Initial metadata-only package resolution under ambient Node20 failed on an unexported package.json subpath; no test, mathematical calculation or asset job used that runtime. All reported checks use the pinned toolchain.

Next work is the missing **same-family uniform runtime-path proof**, not another pose, another family or export. Prior84 assets/23reports,140source-ready sources/137nativebindings, the committed Y-only rejection, upper-back diagnostics and v1 remain exact. Roll back only this isolated runtime-diagnostic checker/kernel/pins/proof/tests/document/evidence unit and its ledger section. No runtime/default, dependency, review, remote, anatomy or device approval changes follow. The older shoulder-regions full-suite gap remains open.
