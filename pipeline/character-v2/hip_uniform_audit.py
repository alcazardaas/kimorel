"""Independent fail-closed audit. NOT an independent runtime-bound proof."""
from fractions import Fraction as F
import hashlib
import json
import math
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
DIRECTORY = ROOT / 'pipeline/character-v2/hip-abduction-uniform-runtime-1'
REPORT = DIRECTORY / 'report.json'
PROOF = DIRECTORY / 'independent-audit.json'


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def finite_tree(value):
    if isinstance(value, float):
        require(math.isfinite(value), 'Non-finite report')
    elif isinstance(value, list):
        for item in value:
            finite_tree(item)
    elif isinstance(value, dict):
        for item in value.values():
            finite_tree(item)


def checked_file(path):
    relative = Path(path)
    require(not relative.is_absolute() and all(p not in ('.', '..') for p in path.split('/')), 'Unsafe binding path')
    current = ROOT
    for part in relative.parts:
        current = current / part
        require(not current.is_symlink(), 'Symlink binding')
    return current.read_bytes()


def enclosure(bounds, exact_low, exact_high, label):
    require(len(bounds) == 2 and F(bounds[0]) <= exact_low <= exact_high <= F(bounds[1]), label)


def verify_reach(row, source, fixed_y):
    """Check every reported inverse-rounding step with exact rational arithmetic."""
    h, k, f = [source[name]['position'] for name in row['names']]
    # Independently enclose actual source segment distances. A real exact norm
    # is not sufficient: each subtraction, square and left-associated add can
    # round. Reconstruct the frozen binary64 outward kernel independently.
    down = lambda x: math.nextafter(x, -math.inf)
    up = lambda x: math.nextafter(x, math.inf)
    def add(a, b): return [down(a[0]+b[0]), up(a[1]+b[1])]
    def sub(a, b): return [down(a[0]-b[1]), up(a[1]-b[0])]
    def mul(a, b):
        p = [x*y for x in a for y in b]
        return [down(min(p)), up(max(p))]
    def root(a):
        def bracket(x):
            r = math.sqrt(x)
            while F(r)*F(r) > F(x): r = down(r)
            high = r if F(r)*F(r) == F(x) else up(r)
            require(F(r)*F(r) <= F(x) <= F(high)*F(high), 'Exact root bracket')
            return r, high
        return [bracket(a[0])[0], bracket(a[1])[1]]
    def norm(a): return root(add(add(mul(a[0], a[0]), mul(a[1], a[1])), mul(a[2], a[2])))
    c = lambda x: [x, x]
    def distance(a, b): return norm([sub(c(x), c(y)) for x, y in zip(a, b)])
    upper, lower = distance(k, h), distance(f, k)
    require(row['upper'] == upper and row['lower'] == lower, 'Segment bounds mismatch')
    radius = add(upper, lower)[1]
    require(radius == row['radius'], 'Reach radius mismatch')
    dy = sub(c(f[1]), add(c(h[1]), c(fixed_y)))
    dz = sub(c(f[2]), c(h[2]))
    require(row['dy'] == dy and row['dz'] == dz, 'Reach delta mismatch')
    def sq(a):
        return [0 if a[0] <= 0 <= a[1] else down(min(a[0]**2, a[1]**2)), up(max(a[0]**2, a[1]**2))]
    maximum = mul(c(up(radius)), c(up(radius)))[1]
    before_last = sub(c(up(maximum)), c(sq(dz)[0]))[1]
    sx_max = sub(c(up(before_last)), c(sq(dy)[0]))[1]
    delta = root(c(up(sx_max)))[1]
    start = sub(c(f[0]), [down(-delta), up(delta)])
    domain = sub([down(start[0]), up(start[1])], c(h[0]))
    require(row['sumMaximum'] == maximum and row['sxMaximum'] == sx_max and row['deltaMaximum'] == delta, 'Inverse-rounding arithmetic mismatch')
    require(row['domain'] == domain, 'Reach preimage domain mismatch')
    # Exact inequalities independently guard the critical square-root inversion.
    require(F(up(radius))**2 <= F(maximum), 'Unsafe squared radius')
    require(F(delta)**2 >= F(up(sx_max)), 'Unsafe delta bound')
    return domain


def audit(report):
    finite_tree(report)
    require(report['schema'] == 'kimorel.hip-uniform-attempt/v1', 'Wrong schema')
    require(report['status'] == 'partial-independent-runtime-proof-unavailable', 'Unsupported certificate claim')
    require(report['requestedRuntimeProofCompleted'] is False and report['restrictedContextCertified'] is False, 'Unsupported proof completion')
    require(report['acceptedEngineeringCount'] == 84 and not report['nativeExecuted'] and report['exports'] == [], 'Unauthorized progress')
    for path, digest in report['sources'].items():
        require(hashlib.sha256(checked_file(path)).hexdigest() == digest, 'Source binding mismatch')
    for path, digest in report['inputBindings']['sources'].items():
        require(hashlib.sha256(checked_file(path)).hexdigest() == digest, 'Frozen input binding mismatch')
    installed = report['inputBindings']['runtime']
    require(installed['version'] == '0.187.0' and installed['packageLocator'] == 'node_modules/.pnpm/three@0.187.0/node_modules/three', 'Unsafe installed source locator')
    for path, digest in installed['files'].items():
        require(hashlib.sha256(checked_file(installed['packageLocator'] + '/' + path)).hexdigest() == digest, 'Installed Three binding mismatch')
    context = report['runtime']
    pins = json.loads((DIRECTORY / 'arithmetic-context-pins.json').read_text())
    require(context['pins'] == pins, 'Arithmetic pin mismatch')
    current = context['current']
    for name in ('node', 'v8', 'platform', 'arch', 'nodeBinarySha256'):
        require(current[name] == pins[name], 'Runtime identity mismatch')
    require(sorted(current['flags']) == sorted(pins['requiredFlags']), 'Wrong diagnostic flags')
    require(current['nodeOptions'] == pins['requiredNodeOptions'], 'Wrong heap/options')
    require(current['builtin'] == pins['mathSqrtBuiltin'], 'Builtin mismatch')
    text = (DIRECTORY / 'math-sqrt-builtin-ignition.txt').read_text()
    opcodes = re.findall(r'^0x[0-9a-f]+\s+[0-9a-f]+\s+([0-9a-f]{8})\s+', text, re.M)
    require(len(opcodes) == 65 and hashlib.sha256(''.join(opcodes).encode()).hexdigest() == pins['mathSqrtBuiltin']['instructionSha256'], 'Raw builtin evidence mismatch')
    inputs, reach = report['inputs'], report['reach']
    left = verify_reach(reach['leftArm'], inputs['source0'], inputs['fixedY'])
    right = verify_reach(reach['rightLeg'], inputs['source60'], inputs['fixedY'])
    domain = [max(left[0], right[0]), min(left[1], right[1])]
    require(reach['domain'] == domain and report['cover']['domain'] == domain, 'Wrong complete domain')
    end = domain[0]
    for row in report['cover']['rows']:
        lo, hi = row['x']
        require(lo == end and lo < hi <= domain[1], 'Coverage gap/overlap/domain')
        end = hi
        require(row['status'] == 'candidate-bound-only', 'Unresolved or unsupported row')
        require(row['runtimeY'][0] <= row['runtimeY'][1] < -.008, 'Invalid candidate bound')
        require(row['sqrtMinimum'] >= 2**-1022 and row['sqrtMaximum'] >= row['sqrtMinimum'], 'Unsafe sqrt range')
        require(len(row['branches']) == 10, 'Missing branch record')
    require(end == domain[1], 'Incomplete cover')
    # Explicitly do NOT admit the candidate upper bounds as independently proven.
    return {'schema': 'kimorel.hip-uniform-independent-audit/v1',
            'status': 'partial-domain-provenance-audited-runtime-bounds-not-replayed',
            'reportSha256': hashlib.sha256(REPORT.read_bytes()).hexdigest(),
            'rowsAudited': len(report['cover']['rows']), 'domain': domain,
            'runtimeBoundsIndependentlyReplayed': False,
            'restrictedContextCertified': False, 'requestedRuntimeProofCompleted': False,
            'missing': 'Independent affine operation-order actual-path replay and complete VM arithmetic/context transfer proof.'}


if __name__ == '__main__':
    require(len(sys.argv) == 2 and sys.argv[1] in ('--write', '--check'), 'Expected --write or --check')
    result = audit(json.loads(REPORT.read_text()))
    if sys.argv[1] == '--write':
        with PROOF.open('x') as output:
            output.write(json.dumps(result, indent=2) + '\n')
    else:
        require(json.loads(PROOF.read_text()) == result, 'Independent audit reproduction differs')
    print('HIP_UNIFORM_AUDIT_PARTIAL', result['rowsAudited'], 'runtime-bound replay unavailable')
