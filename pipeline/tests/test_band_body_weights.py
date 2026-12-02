"""Independent byte-range fixtures for the multi-skin body adapter."""
import copy
import importlib.util
import json
from pathlib import Path
import struct
import unittest

P = Path(__file__).resolve().parents[1] / 'character-v2' / 'band_body_weights.py'
spec = importlib.util.spec_from_file_location('band_body_weights_tests', P)
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)
NAMES = ['joint_' + str(i) for i in range(50)]
RECORDS = [{'position': [0., 0., 0.], 'active': True,
            'weights': {NAMES[17]: .99999, NAMES[4]: .00001}},
           {'position': [1., 0., 0.], 'active': False, 'weights': {NAMES[0]: 1.}}]


def fixture():
    binary = bytearray()
    doc = {'asset': {'version': '2.0'}, 'nodes': [{'name': name} for name in NAMES],
           'meshes': [], 'skins': [{'joints': list(range(50))}, {'joints': [51, 52]}],
           'bufferViews': [], 'accessors': [], 'buffers': []}
    doc['nodes'] += [{'name': w.BODY_NAME, 'mesh': 0, 'skin': 0},
                     {'name': 'band_endpoint_0'}, {'name': 'band_endpoint_1'},
                     {'name': 'elastic_band', 'mesh': 1, 'skin': 1}]

    def accessor(raw, component, shape, count):
        start = len(binary)
        binary.extend(raw)
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': start, 'byteLength': len(raw)})
        index = len(doc['accessors'])
        doc['accessors'].append({'bufferView': index, 'componentType': component,
                                 'type': shape, 'count': count})
        return index
    for _ in range(2):
        attrs = {'POSITION': accessor(struct.pack('<6f', 0, 0, 0, 1, 0, 0), 5126, 'VEC3', 2),
                 'JOINTS_0': accessor(bytes(8), 5121, 'VEC4', 2),
                 'WEIGHTS_0': accessor(struct.pack('<8f', 1, 0, 0, 0, 1, 0, 0, 0), 5126, 'VEC4', 2)}
        doc['meshes'].append({'primitives': [{'attributes': attrs}]})
    doc['buffers'] = [{'byteLength': len(binary)}]
    return doc, binary


def encode(doc, binary):
    raw = json.dumps(doc).encode()
    raw += b' '*(-len(raw) % 4)
    binary = bytes(binary) + b'\0'*(-len(binary) % 4)
    return (struct.pack('<III', 0x46546c67, 2, 28+len(raw)+len(binary)) +
            struct.pack('<II', len(raw), 0x4e4f534a) + raw +
            struct.pack('<II', len(binary), 0x004e4942) + binary)


class BandBodyWeights(unittest.TestCase):
    def test_exact_body_ranges_preserve_band_json_and_inactive_bytes(self):
        doc, binary = fixture()
        original = encode(doc, binary)
        actual, report = w.restore_body_weights(original, RECORDS, NAMES)
        offset = 28 + struct.unpack_from('<I', original, 12)[0]
        ranges = [range(offset+24, offset+28), range(offset+32, offset+48)]
        allowed = set().union(*ranges)
        self.assertEqual(len(actual), len(original))
        self.assertTrue(all(a == b for i, (a, b) in enumerate(zip(original, actual)) if i not in allowed))
        self.assertEqual(actual[offset+64:], original[offset+64:], 'Entire independent band must be unchanged')
        self.assertEqual(struct.unpack_from('<4B', actual, offset+24), (17, 4, 0, 0))
        self.assertAlmostEqual(struct.unpack_from('<4f', actual, offset+32)[1], .00001, places=12)
        self.assertEqual(report['tinyInfluencesPreserved'], 1)
        self.assertEqual(report['restoredVertices'], 1)
        self.assertEqual(report['allowedByteCount'], 20)
        twice, _ = w.restore_body_weights(actual, RECORDS, NAMES)
        self.assertEqual(twice, actual)

    def test_semantic_order_is_resolved_by_name_not_joint_index(self):
        doc, binary = fixture()
        doc['skins'][0]['joints'].reverse()
        actual, _ = w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)
        offset = 28 + struct.unpack_from('<I', actual, 12)[0]
        self.assertEqual(struct.unpack_from('<4B', actual, offset+24), (32, 45, 0, 0))

    def test_ambiguous_names_wrong_skins_and_geometry_fail_closed(self):
        changes = [lambda d: d['nodes'].append(copy.deepcopy(d['nodes'][50])),
                   lambda d: d['nodes'][0].update(name=NAMES[1]),
                   lambda d: d['skins'][0]['joints'].pop(),
                   lambda d: d['nodes'].append({'name': 'second', 'mesh': 0, 'skin': 0}),
                   lambda d: d['skins'][1]['joints'].append(0)]
        for mutate in changes:
            with self.subTest(mutation=mutate):
                doc, binary = fixture()
                mutate(doc)
                with self.assertRaises(ValueError):
                    w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)
        doc, binary = fixture()
        struct.pack_into('<f', binary, 0, .125)
        with self.assertRaisesRegex(ValueError, 'geometry mapping'):
            w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)

    def test_alias_overlap_sparse_extensions_and_bounds_fail_closed(self):
        changes = [lambda d: d['accessors'][3].update(bufferView=1),
                   lambda d: d['bufferViews'][4].update(byteOffset=24),
                   lambda d: d['accessors'][4].update(sparse={}),
                   lambda d: d['accessors'][1].update(byteOffset=1000),
                   lambda d: d['meshes'][1]['primitives'][0]['attributes'].update(JOINTS_0=1),
                   lambda d: d.update(images=[{'bufferView': 1}]),
                   lambda d: d.update(extensions={'UNKNOWN': {'accessor': 1}}),
                   lambda d: d['meshes'][0]['primitives'][0]['attributes'].update(JOINTS_1=4)]
        for mutate in changes:
            with self.subTest(mutation=mutate):
                doc, binary = fixture()
                mutate(doc)
                with self.assertRaises(ValueError):
                    w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)

    def test_invalid_native_proof_rejected_without_normalization_or_pruning(self):
        for values in ({NAMES[0]: float('nan')}, {NAMES[0]: -.1},
                       {NAMES[0]: .5}, {'unknown': 1.},
                       {NAMES[i]: .2 for i in range(5)}):
            doc, binary = fixture()
            records = copy.deepcopy(RECORDS)
            records[0]['weights'] = values
            with self.assertRaises(ValueError):
                w.restore_body_weights(encode(doc, binary), records, NAMES)
        doc, binary = fixture()
        with self.assertRaisesRegex(ValueError, 'Ambiguous native'):
            w.restore_body_weights(encode(doc, binary), RECORDS +
                                   [{**RECORDS[0], 'weights': {NAMES[0]: 1.}}], NAMES)


def sparse_fixture():
    doc, binary = fixture()
    offset = len(binary)
    binary.extend(b'\0\0\0\0' + struct.pack('<3f', .01, 0, 0))
    start = len(doc['bufferViews'])
    doc['bufferViews'] += [{'buffer': 0, 'byteOffset': offset, 'byteLength': 4},
                           {'buffer': 0, 'byteOffset': offset+4, 'byteLength': 12}]
    doc['accessors'].append({'componentType': 5126, 'type': 'VEC3', 'count': 2,
                             'sparse': {'count': 1, 'indices': {'bufferView': start, 'componentType': 5121},
                                        'values': {'bufferView': start+1}}})
    doc['meshes'][0]['primitives'][0]['targets'] = [{'POSITION': len(doc['accessors'])-1}]
    doc['buffers'][0]['byteLength'] = len(binary)
    return doc, binary


class SparseMorphPreservation(unittest.TestCase):
    def test_legal_sparse_and_implicit_zero_nonbody_accessors_are_byte_preserved(self):
        doc, binary = sparse_fixture()
        for sparse in (True, False):
            value = copy.deepcopy(doc)
            if not sparse:
                value['accessors'][-1].pop('sparse')
            before = encode(value, binary)
            actual, report = w.restore_body_weights(before, RECORDS, NAMES)
            start = 28+struct.unpack_from('<I', before, 12)[0]
            self.assertEqual(before[start+64:], actual[start+64:])
            self.assertEqual(report['restoredVertexIndices'], [0])
            self.assertEqual(report['allowedByteCount'], 20)

    def test_sparse_alias_overlap_bounds_and_index_corruption_fail_closed(self):
        changes = [lambda d: d['accessors'][-1]['sparse']['indices'].update(bufferView=1),
                   lambda d: d['accessors'][-1]['sparse']['values'].update(bufferView=2),
                   lambda d: d['bufferViews'][-1].update(byteOffset=32),
                   lambda d: d['accessors'][-1]['sparse']['values'].update(byteOffset=4),
                   lambda d: d['accessors'][-1]['sparse'].update(count=3),
                   lambda d: d['accessors'][-1]['sparse']['indices'].update(componentType=5126),
                   lambda d: d['accessors'][1].update(sparse=d['accessors'][-1]['sparse']),
                   lambda d: d['accessors'][0].update(sparse=d['accessors'][-1]['sparse'])]
        for change in changes:
            with self.subTest(change=change):
                doc, binary = sparse_fixture()
                change(doc)
                with self.assertRaises(ValueError):
                    w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)
        doc, binary = sparse_fixture()
        binary[-16] = 2
        with self.assertRaisesRegex(ValueError, 'sparse index ordering/range'):
            w.restore_body_weights(encode(doc, binary), RECORDS, NAMES)

    def test_actual_first_native_sparse_morph_and_entire_band_bytes_preserved(self):
        root = P.parents[2]
        native = root / 'pipeline/character-v2/catalog-v2-bands-1/band-chest-press-native-before-patch.glb'
        self.assertTrue(native.is_file(), 'Retained actual first-native fixture required')
        snapshot = json.loads((root / 'pipeline/character-v2/band-attempt-1-sources.json').read_text())
        import hashlib
        before = native.read_bytes()
        self.assertEqual(hashlib.sha256(before).hexdigest(), snapshot['outputs'][str(native.relative_to(root))]['sha256'])
        reference = (root / 'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb').read_bytes()
        size = struct.unpack_from('<I', reference, 12)[0]
        doc = json.loads(reference[20:20+size])
        node = next(n for n in doc['nodes'] if n.get('name') == w.BODY_NAME)
        names = [doc['nodes'][i]['name'] for i in doc['skins'][node['skin']]['joints']]
        attrs = doc['meshes'][node['mesh']]['primitives'][0]['attributes']

        def layout(name, width):
            a = doc['accessors'][attrs[name]]
            view = doc['bufferViews'][a['bufferView']]
            scalar = {5121: 1, 5123: 2, 5126: 4}[a['componentType']]
            return a['count'], 28+size+view.get('byteOffset', 0)+a.get('byteOffset', 0), view.get('byteStride', scalar*width), scalar
        count, po, ps, _ = layout('POSITION', 3)
        _, jo, js, scalar = layout('JOINTS_0', 4)
        _, wo, ws, _ = layout('WEIGHTS_0', 4)
        records = []
        for i in range(count):
            ids = struct.unpack_from('<'+('4B' if scalar == 1 else '4H'), reference, jo+i*js)
            values = struct.unpack_from('<4f', reference, wo+i*ws)
            records.append({'position': struct.unpack_from('<3f', reference, po+i*ps), 'active': struct.unpack_from('<f', reference, po+i*ps)[0] > 0,
                            'weights': {names[j]: value for j, value in zip(ids, values) if value > 0}})
        after, report = w.restore_body_weights(before, records, names)
        native_size = struct.unpack_from('<I', before, 12)[0]
        native_doc = json.loads(before[20:20+native_size])
        body = next(n for n in native_doc['nodes'] if n.get('name') == w.BODY_NAME)
        attrs = native_doc['meshes'][body['mesh']]['primitives'][0]['attributes']
        allowed = set()
        for key in ('JOINTS_0', 'WEIGHTS_0'):
            a = native_doc['accessors'][attrs[key]]
            view = native_doc['bufferViews'][a['bufferView']]
            size = 4*{5121: 1, 5123: 2, 5126: 4}[a['componentType']]
            start = 28+native_size+view.get('byteOffset', 0)+a.get('byteOffset', 0)
            for i in report['restoredVertexIndices']:
                allowed.update(range(start+i*view.get('byteStride', size), start+i*view.get('byteStride', size)+size))
        self.assertEqual(len(after), len(before))
        self.assertTrue(all(a == b for i, (a, b) in enumerate(zip(before, after)) if i not in allowed))
        self.assertEqual(report['restoredVertices'], sum(r['active'] for r in records))
        self.assertEqual(hashlib.sha256(bytes(b for i, b in enumerate(before) if i not in allowed)).hexdigest(), report['nonTargetBytesSha256'])
