# Hip-abduction uniform runtime attempt

## Result: partial, not a certificate

This isolated successor preserves the committed formula diagnostic `de17656` and
Y-only rejection `42ab3ff`. Accepted engineering count remains **84**, with **16
pending**. HA-RT-A, HA-A and HA-B remain open. No exporter, native asset, pose
family change, runtime flag change in production, or migration progress exists.

The checker produces 171 candidate interval boxes in 341 evaluations with no
unresolved boxes. These are **candidate enclosures, not independently certified
runtime bounds**. The independent Python auditor reconstructs the rounded reach
preimage and checks provenance/coverage, but deliberately does not admit the
candidate skin bounds as proven. Its negative fixture demonstrates that a forged
narrower skin interval cannot be distinguished without the missing independent
actual-path replay. This limitation is a result, not a passing proof test.

## Same bounded family

Fixed Y is `-0.027169941367347926` meters. Original pelvis/torso orientation and Z,
original-pole-projection shortest-arc IK, all four original world wrist/ankle
endpoints and hand/foot orientations, exact source segment lengths and morphs
remain the declared family. No opposite knee plane or guessed placement is used.
The fixed anatomical domains remain 172 pelvis, 146 shoulder and 262 side-foot
vertices. The floor is still -8 mm, support maximum 8 mm and edge limit 6x.
Only phase-zero skin witness 19644 is bounded by the attempted kernel, not all
121 actual surface poses or every body vertex. Rejection, if eventually proven,
would concern only this bounded family, not exercise impossibility.

The necessary X superset intersects phase-zero left-arm and phase-60 right-leg
outer reach disks. Unlike the prior real-arithmetic disk, `hip-uniform-domain.mjs`
explicitly inverts rounding of start position, delta subtraction, squared terms,
left-associated sums and the square root using outward adjacent-float preimages.
Other chains and inner reach constraints may shrink this superset. Python
independently reconstructs each reported step and verifies root inequalities with
exact fractions. This remains conditional on the declared arithmetic model; it
is not an independent production-runtime transfer proof.

## Actual transform-path attempt

`hip-uniform-three-intervals.mjs` follows the installed Three 0.187.0 arithmetic:
Matrix4 inverse adjugate/determinant parsed from the pinned imported method;
affine determinant zero/sign guards; scale norms and reciprocal normalization;
all quaternion trace/diagonal cases with decisive whole-box predicates; local
decomposition/recomposition; actual recomposed parents rather than ideal parent
cancellation; morph addition, inverse bind matrices and positive-weight skinning.
Neutral prefix quaternion extraction is interval-rederived from captured rest
matrices. Source pose, rest matrices and binding/morph data remain captured
binary64 context inputs, freshly reproduced and bound to the frozen inputs.
The external non-bone root parent's actual world matrix is checked as identity.

The one-variable affine implementation preserves shared X correlation and adds
explicit nonlinear, coefficient-rounding and operation-rounding remainders.
Unresolved branch, zero determinant/scale, nonfinite value, non-normal square-root
input/output, exhausted budget or coverage gap fails closed. Earlier naive
interval and affine attempts are retained unchanged, including the naive budget
failure. Three genuine imported-path point replays are contained by the new
point intervals. These are corroboration only, never a uniform transfer bound.

## Exact restricted execution context

The checker refuses anything except pinned Node 26.13.1, V8
14.6.202.34-node.40, Darwin arm64, exact binary SHA-256, exact
`NODE_OPTIONS=--max-old-space-size=512` and the three flags
`--no-opt --no-maglev --no-sparkplug`. Test-runner selectors are excluded from the
flag comparison; they do not enable execution tiers. No production code, global
Math.sqrt guard or flag configuration is changed.

The pinned MathSqrt builtin has 65 instructions (260 bytes), raw opcode digest
`2383fd6ad06001b24e9db2065eb2c3b5671219c14ad2f274ae6ace4660006ee1`.
It contains `fsqrt d0,d0` at byte 56 and saves/restores d0 around slow allocation
at 236/248. The embedded builtin's `compiler=turbofan` label does not mean the
user JavaScript ran in that tier. Transcript addresses are not identity pins;
the ordered opcodes are. The checker freshly disassembles and hashes the builtin.

Arm's [A64 FSQRT definition](https://support.arm.com/documentation/ddi0602/2022-12/SIMD-FP-Instructions/FSQRT--scalar---Floating-point-Square-Root--scalar--)
and [FPCR controls](https://support.arm.com/documentation/ddi0601/2023-12/AArch64-Registers/FPCR--Floating-point-Control-Register)
identify the hardware operation and rounding controls. The
[Arm floating-point model](https://support.arm.com/documentation/ddi0487/mc/-Part-E-The-AArch32-Application-Level-Architecture/-Chapter-E1-The-AArch32-Application-Level-Programmers--Model/-E1-3-Advanced-SIMD-and-floating-point-instructions/-E1-3-11-Pseudocode-description-of-floating-point-operations?lang=en)
was consulted; an [older Armv7 pseudocode reference](https://documentation-service.arm.com/static/5f8daeb7f86e16515cdb8c4e#page=86)
is contextual evidence only, not a standalone A64 proof. [V8's tier discussion](https://v8.dev/blog/sparkplug)
explains why disabling optimization alone is not the same as disabling its
baseline tier. Support pages were not fully text-extractable; no unsupported
claim of complete architecture-source inspection is made.

The proposed arithmetic envelope includes all rounding directions rather than
assuming nearest. Normal square-root input/output checks address sqrt flushing,
not every interpreter arithmetic operation. ISA/ABI conformance, trusted pinned
VM dispatch, lack of native hooks/builtin replacement and completed nontrapping
execution remain explicit trust premises. Disassembling this builtin alone does
**not** prove every interpreter arithmetic path, prefix operation or FPCR effect.
Consequently even the restricted context is **not certified** by this artifact.
The original default optimizing production runtime obligation remains open and
cannot be replaced by this flagged context. Float32 native export, GPU, other
architectures/versions, all-121 surfaces and anatomical acceptance are excluded.

## Remaining bounded obligations

1. Independently replay the actual-path affine computation and exact reported
   bounds for every box, including all coefficient/remainder inequalities.
2. Close arithmetic/context transfer for every used operation and prefix step,
   rather than extrapolating one builtin disassembly or empirical differences.
3. Close the original default optimizing runtime obligation separately. Restricted
   diagnostic execution cannot establish it.

No new pose/export attempt is recommended from the candidate cover. The next
useful task is an independently checkable arithmetic expression/affine trace
certificate for this exact path; until then the report remains partial.

## Reproduction and rollback

From the repository root, prefix Node commands with the pinned binary directory
and `NODE_OPTIONS=--max-old-space-size=512`. Run the successor checker with the
three required flags and `--check`; run Python with `PYTHONDONTWRITEBYTECODE=1`:

```sh
node --no-opt --no-maglev --no-sparkplug scripts/character-v2-hip-uniform-diagnostic.mjs --check
python3 pipeline/character-v2/hip_uniform_audit.py --check
node --no-opt --no-maglev --no-sparkplug --test --test-concurrency=1 scripts/character-v2-hip-uniform-diagnostic.test.mjs
python3 -m unittest pipeline/tests/test_hip_uniform_audit.py
```

The Python artifact is named `independent-audit.json`, deliberately not a runtime
proof. Its schema always reports `runtimeBoundsIndependentlyReplayed: false`.
Rollback removes only the isolated successor modules, tests, documentation,
new evidence directory and corresponding ledger section. Preserve the prior
partial/Y-only diagnostics, all accepted84 assets/reports/native bindings, v1,
and unrelated upper-back/axial diagnostics exactly. Parent proof/commit pending.
