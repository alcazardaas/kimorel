"""Independent exact body-only byte mask and native named skin proof; no asset edits."""
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('supported_proof_helper', HERE / 'supported_loads.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
OUT = HERE / 'catalog-v2-supported-loads-1'


def validate(before, after):
    if len(before) != len(after):
        raise ValueError('GLB length changed')
    size = struct.unpack_from('<I', before, 12)[0]
    start = 28 + size
    if before[:start] != after[:start]:
        raise ValueError('JSON/header changed')
    doc = json.loads(before[20:20+size])
    nodes = [n for n in doc['nodes'] if 'skin' in n]
    if len(nodes) != 1:
        raise ValueError('Expected exactly one body skin')
    body = nodes[0]
    names = [doc['nodes'][i]['name'] for i in doc['skins'][body['skin']]['joints']]
    if len(names) != 50 or len(set(names)) != 50:
        raise ValueError('Wrong semantic skin')
    attrs = doc['meshes'][body['mesh']]['primitives'][0]['attributes']
    def layout(name):
        a = doc['accessors'][attrs[name]]
        v = doc['bufferViews'][a['bufferView']]
        width = 3 if name == 'POSITION' else 4
        scalar = {5121: 1, 5123: 2, 5126: 4}[a['componentType']]
        return a, start+v.get('byteOffset', 0)+a.get('byteOffset', 0), v.get('byteStride', scalar*width), scalar
    pos, po, ps, _ = layout('POSITION')
    joints, jo, js, scalar = layout('JOINTS_0')
    weights, wo, ws, _ = layout('WEIGHTS_0')
    if weights['componentType'] != 5126 or pos['count'] != 26939:
        raise ValueError('Wrong native body accessor')
    proof = json.loads((HERE / 'exercise-pilot/native-weight-proof.json').read_text())
    lookup = {struct.unpack('<3f', struct.pack('<3f', *r['position'])): r for r in proof['records']}
    ref = (h.BODY / 'character.glb').read_bytes()
    if hashlib.sha256(ref).hexdigest() != h.DERIVED['character.glb']:
        raise ValueError('Trusted raw reference changed')
    rsize = struct.unpack_from('<I', ref, 12)[0]
    rd = json.loads(ref[20:20+rsize])
    rn = next(n for n in rd['nodes'] if 'skin' in n)
    rnames = [rd['nodes'][i]['name'] for i in rd['skins'][rn['skin']]['joints']]
    ra = rd['meshes'][rn['mesh']]['primitives'][0]['attributes']
    def rlayout(name, width):
        a = rd['accessors'][ra[name]]
        v = rd['bufferViews'][a['bufferView']]
        scalar = {5121: 1, 5123: 2, 5126: 4}[a['componentType']]
        return 28+rsize+v.get('byteOffset', 0)+a.get('byteOffset', 0), v.get('byteStride', scalar*width), scalar
    rp, rps, _ = rlayout('POSITION', 3)
    rj, rjs, rscalar = rlayout('JOINTS_0', 4)
    rw, rws, _ = rlayout('WEIGHTS_0', 4)
    reference = {}
    for i in range(26939):
        point = struct.unpack_from('<3f', ref, rp+i*rps)
        ids = struct.unpack_from('<'+('4B' if rscalar == 1 else '4H'), ref, rj+i*rjs)
        values = struct.unpack_from('<4f', ref, rw+i*rws)
        named = {rnames[n]: w for n, w in zip(ids, values) if w > 0}
        if point in reference and reference[point] != named:
            raise ValueError('Ambiguous native reference')
        reference[point] = named
    active = h.active_positions()
    allowed = bytearray(len(before))
    restored = tiny = 0
    for i in range(pos['count']):
        point = struct.unpack_from('<3f', before, po+i*ps)
        record = lookup[point]
        # Exact native named weights are independently checked against the trusted raw reference.
        ids = struct.unpack_from('<'+('4B' if scalar == 1 else '4H'), after, jo+i*js)
        actual = struct.unpack_from('<4f', after, wo+i*ws)
        observed = {names[n]: w for n, w in zip(ids, actual) if w > 0}
        expected = reference[point]
        if observed != expected:
            raise ValueError('Native named weights changed at '+str(i))
        if record['active'] or point in active:
            restored += 1
            tiny += sum(w <= .0001 for w in expected.values())
            allowed[jo+i*js:jo+i*js+4*scalar] = bytes([1])*(4*scalar)
            allowed[wo+i*ws:wo+i*ws+16] = bytes([1])*16
    inactive = bytearray()
    for i, mask in enumerate(allowed):
        if not mask:
            if before[i] != after[i]:
                raise ValueError('Inactive/non-body byte changed at '+str(i))
            inactive.append(before[i])
    return {'restoredVertices': restored, 'tinyInfluencesPreserved': tiny,
            'allowedByteCount': sum(allowed), 'allNativeVertices': pos['count'],
            'beforeSha256': hashlib.sha256(before).hexdigest(),
            'afterSha256': hashlib.sha256(after).hexdigest(),
            'inactiveBytesSha256': hashlib.sha256(inactive).hexdigest()}


def main():
    before = (OUT / 'lying-triceps-extension-prepatch.glb').read_bytes()
    after = (OUT / 'lying-triceps-extension.glb').read_bytes()
    result = validate(before, after)
    declared = json.loads((OUT / 'lying-triceps-extension-native-weights.json').read_text())
    for key in declared:
        if declared[key] != result[key]:
            raise ValueError('Native restoration report changed: '+key)
    result['proofSourceSha256'] = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    result['referenceBodySha256'] = h.DERIVED['character.glb']
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
