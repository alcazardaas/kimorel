"""Independent directed-Decimal replay of formula boxes, NOT a Three runtime proof."""
from decimal import Decimal as D, Context, localcontext, ROUND_FLOOR, ROUND_CEILING
from fractions import Fraction
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / 'pipeline/character-v2/hip-abduction-runtime-diagnostics-1/report.json'
PROOF = REPORT.with_name('independent-formula-proof.json')
FLOOR = Context(prec=70, rounding=ROUND_FLOOR)
CEIL = Context(prec=70, rounding=ROUND_CEILING)
EXACT_PRODUCT = Context(prec=200)


def c(x):
    value = D.from_float(x) if isinstance(x, float) else D(x)
    if not value.is_finite():
        raise ValueError('Non-finite interval input')
    return value, value


def add(a, b):
    return FLOOR.add(a[0], b[0]), CEIL.add(a[1], b[1])


def sub(a, b):
    return FLOOR.subtract(a[0], b[1]), CEIL.subtract(a[1], b[0])


def mul(a, b):
    lo = [FLOOR.multiply(x, y) for x in a for y in b]
    hi = [CEIL.multiply(x, y) for x in a for y in b]
    return min(lo), max(hi)


def sq(a):
    lo = D(0) if a[0] <= 0 <= a[1] else min(FLOOR.multiply(x, x) for x in a)
    return lo, max(CEIL.multiply(x, x) for x in a)


def div(a, b):
    if b[0] <= 0 <= b[1]:
        raise ValueError('Zero interval denominator')
    return mul(a, (FLOOR.divide(D(1), b[1]), CEIL.divide(D(1), b[0])))


def sqrt(a):
    if a[0] < 0:
        raise ValueError('Negative square-root domain')
    with localcontext(CEIL) as ctx:
        lo = ctx.sqrt(a[0]).next_minus(ctx) if a[0] else D(0)
        hi = ctx.sqrt(a[1]).next_plus(ctx) if a[1] else D(0)
    if EXACT_PRODUCT.multiply(lo, lo) > a[0] or EXACT_PRODUCT.multiply(hi, hi) < a[1]:
        raise ValueError('Decimal square-root enclosure failed')
    return lo, hi


def total(values):
    result = c(0)
    for value in values:
        result = add(result, value)
    return result


def norm(v):
    return sqrt(total([sq(x) for x in v]))


def scale(v, s):
    return [mul(x, s) for x in v]


def unit(v):
    return scale(v, div(c(1), norm(v)))


def vadd(a, b):
    return [add(x, y) for x, y in zip(a, b)]


def vsub(a, b):
    return [sub(x, y) for x, y in zip(a, b)]


def dot(a, b):
    return total([mul(x, y) for x, y in zip(a, b)])


def cross(a, b):
    return [sub(mul(a[1], b[2]), mul(a[2], b[1])),
            sub(mul(a[2], b[0]), mul(a[0], b[2])),
            sub(mul(a[0], b[1]), mul(a[1], b[0]))]


def qmul(a, b):
    x, y, z, w = a
    X, Y, Z, W = b
    return [sub(total([mul(w, X), mul(x, W), mul(y, Z)]), mul(z, Y)),
            sub(total([mul(w, Y), mul(y, W), mul(z, X)]), mul(x, Z)),
            sub(total([mul(w, Z), mul(z, W), mul(x, Y)]), mul(y, X)),
            sub(mul(w, W), total([mul(x, X), mul(y, Y), mul(z, Z)]))]


def align(a, b):
    a, b = unit(a), unit(b)
    r = add(c(1), dot(a, b))
    if r[0] < D('1e-8'):
        raise ValueError('Near-opposite branch not enclosed')
    return unit(cross(a, b)+[r])


def rotate_y(q, p):
    x, y, z, w = q
    return total([mul(mul(c(2), add(mul(x, y), mul(z, w))), p[0]),
                  mul(sub(c(1), mul(c(2), add(sq(x), sq(z)))), p[1]),
                  mul(mul(c(2), sub(mul(y, z), mul(x, w))), p[2])])


def evaluate(inputs, box):
    v = lambda a: [c(x) for x in a]
    H, K, F = [v(inputs['source0'][n]['position']) for n in ('left_thigh', 'left_shin', 'left_foot')]
    upper, lower = norm(vsub(K, H)), norm(vsub(F, K))
    x = (D.from_float(box[0]), D.from_float(box[1]))
    start = vadd(H, [x, c(inputs['fixedY']), c(0)])
    delta = vsub(F, start)
    distance = norm(delta)
    axis = scale(delta, div(c(1), distance))
    along = div(add(sub(sq(upper), sq(lower)), sq(distance)), mul(c(2), distance))
    height = sqrt(sub(sq(upper), sq(along)))
    pole0 = vsub(K, H)
    pole = unit(vsub(pole0, scale(axis, dot(pole0, axis))))
    knee = vadd(vadd(start, scale(axis, along)), scale(pole, height))
    rotations = {'left_thigh': align(vsub(K, H), vsub(knee, start)),
                 'left_shin': align(vsub(F, K), vsub(F, knee))}
    point = v(inputs['geometry']['position'])
    for morph, amount in zip(inputs['geometry']['morphs'], inputs['geometry']['amounts']):
        point = vadd(point, scale(v(morph), c(amount)))
    y = c(0)
    for part in inputs['parts']:
        matrix = part['inverseBind']
        local = [add(total([mul(c(matrix[k*4+r]), point[k]) for k in range(3)]), c(matrix[12+r])) for r in range(3)]
        source, neutral = v(inputs['source0'][part['bone']]['quaternion']), v(part['neutralQuaternion'])
        q = qmul(source, neutral) if part['bone'] == 'left_foot' else qmul(qmul(rotations[part['bone']], source), neutral)
        origin = start if part['bone'] == 'left_thigh' else knee if part['bone'] == 'left_shin' else F
        py = add(add(origin[1], c(inputs['datum'][1])), rotate_y(q, local))
        y = add(y, mul(c(part['weight']), py))
    return y


def coverage(domain, rows):
    end = domain[0]
    for row in rows:
        lo, hi = row['x']
        if not (lo == end and lo < hi <= domain[1]):
            raise ValueError('Gap, overlap, order or domain mismatch')
        end = hi
    if not rows or end != domain[1]:
        raise ValueError('Incomplete coverage')


def binary_domain(inputs):
    """Independent exact-dyadic bracket replay of the small binary64 domain solve."""
    nd = lambda x: math.nextafter(x, -math.inf)
    nu = lambda x: math.nextafter(x, math.inf)
    plus = lambda a, b: (nd(a[0]+b[0]), nu(a[1]+b[1]))
    minus = lambda a, b: (nd(a[0]-b[1]), nu(a[1]-b[0]))

    def square(a):
        return (0. if a[0] <= 0 <= a[1] else nd(min(a[0]*a[0], a[1]*a[1])),
                nu(max(a[0]*a[0], a[1]*a[1])))

    def bracket(x):
        if not math.isfinite(x) or x < 0:
            raise ValueError('Invalid binary square-root input')
        if x == 0:
            return 0., 0.
        low = math.sqrt(x)
        exact = Fraction(x)
        for _ in range(100):
            if Fraction(low)**2 > exact:
                low = nd(low)
            elif Fraction(nu(low))**2 < exact:
                low = nu(low)
            else:
                return (low, low) if Fraction(low)**2 == exact else (low, nu(low))
        raise ValueError('Exact binary square-root bracket unavailable')

    def root(a):
        return bracket(a[0])[0], bracket(a[1])[1]

    def length(a):
        value = (0., 0.)
        for axis in a:
            value = plus(value, square(axis))
        return root((max(0., value[0]), value[1]))

    def outer(source, names):
        h, k, f = [[(x, x) for x in source[n]['position']] for n in names]
        subtract = lambda a, b: [minus(x, y) for x, y in zip(a, b)]
        u, l, d = length(subtract(k, h)), length(subtract(f, k)), subtract(f, h)
        y = inputs['fixedY']
        radius = root(minus(minus(square(plus(u, l)), square(minus(d[1], (y, y)))), square(d[2])))
        return nd(d[0][0]-radius[1]), nu(d[0][1]+radius[1])

    left = outer(inputs['source0'], ['left_upper_arm', 'left_forearm', 'left_hand'])
    right = outer(inputs['source60'], ['right_thigh', 'right_shin', 'right_foot'])
    return [max(left[0], right[0]), min(left[1], right[1])]


def raw_witness(inputs):
    spec = importlib.util.spec_from_file_location('preserved_hip_raw_reader', ROOT/'pipeline/character-v2/hip_abduction_reach.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    base, a = module.glb(ROOT/'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb')
    node = next(n for n in base['nodes'] if 'skin' in n and len(base['skins'][n['skin']]['joints']) == 50)
    skin = base['skins'][node['skin']]
    names = [base['nodes'][i]['name'] for i in skin['joints']]
    primitive = base['meshes'][node['mesh']]['primitives'][0]
    if list(a(primitive['attributes']['POSITION'])[19644]) != inputs['geometry']['position']:
        raise ValueError('Raw witness geometry mismatch')
    morphs = [list(a(t['POSITION'])[19644]) for t in primitive.get('targets', [])]
    if morphs != inputs['geometry']['morphs']:
        raise ValueError('Raw morph witness mismatch')
    inverses = a(skin['inverseBindMatrices'])
    for part in inputs['parts']:
        if list(inverses[names.index(part['bone'])]) != part['inverseBind']:
            raise ValueError('Raw inverse-bind mismatch')
    current, r = module.glb(ROOT/'pipeline/character-v2/shoulder-candidate-native-1/character.glb')
    n = next(n for n in current['nodes'] if 'skin' in n and len(current['skins'][n['skin']]['joints']) == 50)
    s = current['skins'][n['skin']]
    p = current['meshes'][n['mesh']]['primitives'][0]
    weights = r(p['attributes']['WEIGHTS_0'])[19644]
    indices = r(p['attributes']['JOINTS_0'])[19644]
    f32 = lambda v: struct.unpack('<f', struct.pack('<f', v))[0]
    factor = 1/sum(abs(w) for w in weights)
    normalized = [f32(w*factor) for w in weights]
    expected = [(current['nodes'][s['joints'][j]]['name'], w) for j, w in zip(indices, normalized) if w > 0]
    if expected != [(p['bone'], p['weight']) for p in inputs['parts']]:
        raise ValueError('Raw named weight/loader-normalization mismatch')
    return {'vertex': 19644, 'geometryMorphBindAndNamedWeightsVerified': True,
            'neutralAndSourceQuaternions': 'captured byte-bound Node prefix constants; not independently interval-rederived'}


def verify(report):
    if (report['schema'] != 'kimorel.hip-runtime-diagnostic/v1' or report['id'] != 'side-lying-hip-abduction'
            or report['status'] != 'partial-formula-proof-runtime-bridge-unavailable'
            or report['bridge']['status'] != 'unavailable'
            or report['bridge']['uniformRuntimeRejectionProven'] is not False):
        raise ValueError('Wrong identity or unsupported runtime-proof claim')
    if report['floorMinimum'] != -.008:
        raise ValueError('Physical floor gate changed')
    if report['familyKey'] != 'fixed-y-original-orientation-z-original-pole-four-world-endpoints/v1':
        raise ValueError('Wrong placement family')
    for path, expected in report['bindings']['sources'].items():
        p = ROOT/path
        if (Path(path).is_absolute() or '..' in Path(path).parts or p.is_symlink()
                or not p.resolve().is_relative_to(ROOT)
                or hashlib.sha256(p.read_bytes()).hexdigest() != expected):
            raise ValueError('Source binding mismatch')
    runtime = report['bindings']['runtime']
    runtime_files = {'package.json', 'build/three.module.js', 'build/three.core.js',
                     'src/math/Matrix4.js', 'src/math/Quaternion.js', 'src/math/Vector3.js',
                     'src/math/Vector4.js', 'src/core/Object3D.js', 'src/objects/SkinnedMesh.js',
                     'src/objects/Mesh.js', 'examples/jsm/loaders/GLTFLoader.js'}
    if set(runtime['files']) != runtime_files or runtime['version'] != '0.187.0':
        raise ValueError('Runtime file identity/path mismatch')
    package_root = ROOT/'node_modules/three'
    if json.loads((package_root/'package.json').read_text())['version'] != '0.187.0':
        raise ValueError('Installed runtime version mismatch')
    for path, expected in runtime['files'].items():
        if hashlib.sha256((package_root/path).read_bytes()).hexdigest() != expected:
            raise ValueError('Runtime file byte mismatch')
    rows = report['formula']['rows']
    prior = json.loads((ROOT/'pipeline/character-v2/hip-abduction-source-diagnostics-1/report.json').read_text())
    original_high = max(next(s['y'] for s in p['supports'] if s['patch'] == 'pelvisSide')
                        for p in prior['original']['phases'])
    if report['inputs']['fixedY'] != .008-original_high:
        raise ValueError('Fixed Y construction changed')
    if report['formula']['domain'] != binary_domain(report['inputs']):
        raise ValueError('Incorrect reachable-domain enclosure')
    coverage(report['formula']['domain'], rows)
    maximum = D('-Infinity')
    for row in rows:
        if row['status'] != 'formula-rejected-only':
            raise ValueError('Unresolved formula box')
        py = evaluate(report['inputs'], row['x'])
        if (py[0] < D.from_float(row['formulaY'][0]) or py[1] > D.from_float(row['formulaY'][1])
                or py[1] >= D('-.008')):
            raise ValueError('Forged bound or no independent formula rejection')
        maximum = max(maximum, py[1])
    witness = raw_witness(report['inputs'])
    return {'schema': 'kimorel.hip-runtime-independent-formula-proof/v1',
            'status': 'partial-formula-verified-runtime-unavailable', 'rows': len(rows),
            'maximumDecimalFormulaUpperY': str(maximum),
            'rawWitness': witness, 'uniformActualRuntimeProof': False,
            'installedRuntimeFilesVerified': len(runtime_files),
            'importedMethodPins': 'verified by the byte-bound Node checker; not executed by Python',
            'reportSha256': hashlib.sha256(REPORT.read_bytes()).hexdigest(),
            'proofSourceSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}


if __name__ == '__main__':
    if sys.argv[1:] not in ([], ['--write'], ['--check']):
        raise SystemExit('Expected --write or --check')
    result = verify(json.loads(REPORT.read_text()))
    if sys.argv[1:] == ['--write']:
        with PROOF.open('x') as out:
            json.dump(result, out, indent=2)
            out.write('\n')
    elif sys.argv[1:] == ['--check']:
        if json.loads(PROOF.read_text()) != result:
            raise SystemExit('Saved independent proof differs')
    print(json.dumps(result, indent=2))
