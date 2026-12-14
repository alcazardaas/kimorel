"""Read-only independent replay of the bounded hip-abduction rejection."""
import importlib.util
import hashlib
import json
import math
from pathlib import Path
import struct

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REPORT = HERE / 'hip-abduction-source-diagnostics-1/report.json'
BODY = HERE / 'shoulder-candidate-native-1/character.glb'


def load_catalog():
    spec = importlib.util.spec_from_file_location('hip_reach_catalog', HERE / 'catalog_motion.py')
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def reach(chain):
    hip, knee, foot = (chain[name] for name in ('hip', 'knee', 'foot'))
    if not all(math.isfinite(x) for p in (hip, knee, foot) for x in p):
        raise ValueError('Non-finite chain')
    upper, lower = math.dist(hip, knee), math.dist(knee, foot)
    distance = math.dist(hip, foot)
    horizontal = math.hypot(foot[0] - hip[0], foot[2] - hip[2])
    radius = math.sqrt((upper + lower)**2 - horizontal**2)
    dy = foot[1] - hip[1]
    interval = [dy - radius, dy + radius]
    maximum = max(map(abs, interval))
    if not horizontal**2 > abs(upper**2 - lower**2):
        raise ValueError('Cone monotonicity not established')

    def cone(a, b, d):
        return math.acos(max(-1., min(1., (a*a + d*d - b*b) / (2*a*d))))

    direction = math.asin(maximum / horizontal)
    return {'upper': upper, 'lower': lower, 'originalDistance': distance,
            'minimumDistance': horizontal, 'rootInterval': interval, 'maximumRoot': maximum,
            'upperAngle': cone(upper, lower, distance) + cone(upper, lower, horizontal) + direction,
            'lowerAngle': cone(lower, upper, distance) + cone(lower, upper, horizontal) + direction}


def lower_part(part, envelope, torso):
    name, y, radius = part['bone'], part['originalY'], part['radius']
    root = envelope['maximumRoot']
    upper = 2*math.sin(envelope['upperAngle']/2)
    lower = 2*math.sin(envelope['lowerAngle']/2)
    if name == 'pelvis':
        return y - root
    if name == 'left_thigh':
        return y - root - upper*radius
    if name == 'left_shin':
        return y - root - envelope['upper']*upper - lower*radius
    if name == 'left_foot':
        return y
    if name == 'spine':
        return torso['spineY'] - root - radius
    if name == 'chest':
        return torso['spineY'] - root - torso['length'] - radius
    raise ValueError('Unsupported pelvis-patch influence')


def bound(inputs):
    envelope = reach(inputs['chain'])
    if len(inputs['patch']) != 172 or len({r['vertex'] for r in inputs['patch']}) != 172:
        raise ValueError('Complete fixed patch required')
    rows = [{'vertex': row['vertex'],
             'lower': sum(p['weight'] * lower_part(p, envelope, inputs['torso'])
                          for p in row['parts']) - 1e-7}
            for row in inputs['patch']]
    return envelope, rows, min(rows, key=lambda row: row['lower'])


def glb(path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from('<III', data)
    if magic != 0x46546c67 or version != 2 or length != len(data):
        raise ValueError('Invalid GLB')
    size, kind = struct.unpack_from('<II', data, 12)
    if kind != 0x4e4f534a:
        raise ValueError('Expected JSON')
    doc = json.loads(data[20:20+size])
    base = 28+size
    if struct.unpack_from('<I', data, 24+size)[0] != 0x004e4942:
        raise ValueError('Expected BIN')

    def accessor(index):
        a = doc['accessors'][index]
        if a.get('normalized'):
            raise ValueError('Unnormalized input required')
        codes = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}
        count = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        fmt = '<'+codes[a['componentType']]*count
        values = [(0.,)*count for _ in range(a['count'])]
        if 'bufferView' in a:
            view = doc['bufferViews'][a['bufferView']]
            start = base + view.get('byteOffset', 0) + a.get('byteOffset', 0)
            stride = view.get('byteStride', struct.calcsize(fmt))
            values = [struct.unpack_from(fmt, data, start+i*stride) for i in range(a['count'])]
        if 'sparse' in a:
            sparse = a['sparse']
            indices, payload = sparse['indices'], sparse['values']
            iv, pv = (doc['bufferViews'][v['bufferView']] for v in (indices, payload))
            index_fmt = '<'+codes[indices['componentType']]
            io = base+iv.get('byteOffset', 0)+indices.get('byteOffset', 0)
            po = base+pv.get('byteOffset', 0)+payload.get('byteOffset', 0)
            for i in range(sparse['count']):
                index = struct.unpack_from(index_fmt, data, io+i*struct.calcsize(index_fmt))[0]
                values[index] = struct.unpack_from(fmt, data, po+i*struct.calcsize(fmt))
        return values
    return doc, accessor


def multiply(a, b):
    return [sum(a[k*4+row]*b[col*4+k] for k in range(4))
            for col in range(4) for row in range(4)]


def compose(node):
    x, y, z, w = node.get('rotation', [0., 0., 0., 1.])
    sx, sy, sz = node.get('scale', [1., 1., 1.])
    tx, ty, tz = node.get('translation', [0., 0., 0.])
    return [(1-2*(y*y+z*z))*sx, 2*(x*y+z*w)*sx, 2*(x*z-y*w)*sx, 0.,
            2*(x*y-z*w)*sy, (1-2*(x*x+z*z))*sy, 2*(y*z+x*w)*sy, 0.,
            2*(x*z+y*w)*sz, 2*(y*z-x*w)*sz, (1-2*(x*x+y*y))*sz, 0., tx, ty, tz, 1.]


def quaternion(matrix):
    # Match the neutral rotation-basis extraction, NOT normalized loader weights.
    m11, m12, m13 = matrix[0], matrix[4], matrix[8]
    m21, m22, m23 = matrix[1], matrix[5], matrix[9]
    m31, m32, m33 = matrix[2], matrix[6], matrix[10]
    trace = m11+m22+m33
    if trace > 0:
        s = .5/math.sqrt(trace+1.)
        return ((m32-m23)*s, (m13-m31)*s, (m21-m12)*s, .25/s)
    if m11 > m22 and m11 > m33:
        s = 2*math.sqrt(1+m11-m22-m33)
        return (.25*s, (m12+m21)/s, (m13+m31)/s, (m32-m23)/s)
    if m22 > m33:
        s = 2*math.sqrt(1+m22-m11-m33)
        return ((m12+m21)/s, .25*s, (m23+m32)/s, (m13-m31)/s)
    s = 2*math.sqrt(1+m33-m11-m22)
    return ((m13+m31)/s, (m23+m32)/s, .25*s, (m21-m12)/s)


def transform(matrix, point):
    return tuple(sum(matrix[k*4+r]*point[k] for k in range(3)) + matrix[12+r] for r in range(3))


def independent_inputs():
    c = load_catalog()
    frame = c.frames('side-lying-hip-abduction')[0]
    joints = frame['joints']
    doc, a = glb(BODY)
    nodes = doc['nodes']
    node = next(n for n in nodes if 'skin' in n and len(doc['skins'][n['skin']]['joints']) == 50)
    if any(key in node for key in ('matrix', 'translation', 'rotation', 'scale')):
        raise ValueError('Identity body mesh transform required')
    skin = doc['skins'][node['skin']]
    prim = doc['meshes'][node['mesh']]['primitives'][0]
    attrs = prim['attributes']
    positions, indices, weights = (a(attrs[n]) for n in ('POSITION', 'JOINTS_0', 'WEIGHTS_0'))
    inverse = a(skin['inverseBindMatrices'])
    names = [nodes[i]['name'] for i in skin['joints']]
    parents = {child: i for i, n in enumerate(nodes) for child in n.get('children', [])}
    worlds = {}

    def world(index):
        if index not in worlds:
            local = nodes[index].get('matrix', compose(nodes[index]))
            worlds[index] = multiply(world(parents[index]), local) if index in parents else local
        return worlds[index]

    neutral = [quaternion(world(i)) for i in skin['joints']]
    morphs = [a(t['POSITION']) for t in prim.get('targets', [])]
    morph_names = doc['meshes'][node['mesh']]['extras']['targetNames']
    amounts = [frame['morphWeights'][name] for name in morph_names]
    patch = []
    for i, (x, y, z) in enumerate(positions):
        ws = {names[j]: w for j, w in zip(indices[i], weights[i]) if w > 0}
        if not (x > .17 and .9 < y < 1.05 and abs(z) < .09
                and ws.get('pelvis', 0)+ws.get('left_thigh', 0) > .8):
            continue
        point = tuple(p + sum(m[i][axis]*amount for m, amount in zip(morphs, amounts))
                      for axis, p in enumerate((x, y, z)))
        parts = []
        for index, weight in zip(indices[i], weights[i]):
            if not weight:
                continue
            name = names[index]
            local = transform(inverse[index], point)
            # compose() handles the same non-unit neutral basis as Matrix4.compose.
            rotation = c.k.multiply(joints[name]['rotation'], neutral[index])
            original = transform(compose({'rotation': rotation, 'translation': joints[name]['position']}), local)
            placed_origin = tuple(joints[name]['position'][k]+c.ROOT_OFFSET[k] for k in range(3))
            placed = tuple(original[k]+c.ROOT_OFFSET[k] for k in range(3))
            parts.append({'bone': name, 'weight': weight, 'radius': math.dist(placed, placed_origin),
                          'originalY': placed[1]})
        patch.append({'vertex': i, 'parts': parts})
    return {'chain': {n: [x+c.ROOT_OFFSET[k] for k, x in enumerate(joints['left_'+b]['position'])]
                      for n, b in [('hip', 'thigh'), ('knee', 'shin'), ('foot', 'foot')]},
            'torso': {'spineY': joints['spine']['position'][1]+c.ROOT_OFFSET[1],
                      'length': math.dist(joints['spine']['position'], joints['chest']['position'])},
            'patch': patch}


def verify(report):
    if report['schema'] != 'kimorel.hip-abduction-family-rejection/v1' or report['id'] != 'side-lying-hip-abduction':
        raise ValueError('Wrong diagnostic identity')
    envelope, rows, limiting = bound(report['inputs'])
    proof = report['proof']
    if (len(proof['rows']) != 172
            or [r['vertex'] for r in rows] != [r['vertex'] for r in proof['rows']]
            or proof['arithmeticAllowance'] != 1e-7 or proof['rejected'] is not True
            or proof['limiting']['vertex'] != limiting['vertex']
            or abs(proof['limiting']['lower']-limiting['lower']) > 1e-11
            or max(abs(a['lower']-b['lower']) for a, b in zip(rows, proof['rows'])) > 1e-11):
        raise ValueError('Forged bound')
    for key, value in envelope.items():
        expected = proof['reach'][key]
        error = max(abs(a-b) for a, b in zip(value, expected)) if isinstance(value, list) else abs(value-expected)
        if error > 1e-11:
            raise ValueError('Forged reach envelope')
    if limiting['lower'] <= .008 or proof['contactMaximum'] != .008:
        raise ValueError('Not a rejection under the original contact gate')
    for relative, expected in report['sources'].items():
        path = ROOT / relative
        if (path.resolve().is_relative_to(ROOT) is False or path.is_symlink()
                or hashlib.sha256(path.read_bytes()).hexdigest() != expected):
            raise ValueError('Source binding changed')
    inputs = independent_inputs()
    other, raw_rows, raw_limit = bound(inputs)
    if [r['vertex'] for r in inputs['patch']] != [r['vertex'] for r in report['inputs']['patch']]:
        raise ValueError('Fixed raw patch changed')
    error = max(abs(a['lower']-b['lower']) for a, b in zip(rows, raw_rows))
    chain_error = max(math.dist(inputs['chain'][n], report['inputs']['chain'][n]) for n in inputs['chain'])
    if error > 2e-6 or chain_error > 2e-6 or raw_limit['lower'] <= .008:
        raise ValueError('Independent canonical/raw reconstruction disagrees')
    return {'rows': len(rows), 'minimum': limiting, 'canonicalRawMinimum': raw_limit,
            'maximumLowerBoundDifference': error, 'maximumChainDifference': chain_error,
            'rootInterval': envelope['rootInterval'], 'canonicalRootInterval': other['rootInterval']}


if __name__ == '__main__':
    print(json.dumps(verify(json.loads(REPORT.read_text())), indent=2))
