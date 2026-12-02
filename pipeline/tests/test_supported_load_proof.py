"""Independent actual exact-byte proof and corruption regressions."""
import importlib.util
import json
from pathlib import Path
import struct
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2/supported_load_proof.py'
spec = importlib.util.spec_from_file_location('supported_actual_proof_test', P)
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


class SupportedActualProofTests(unittest.TestCase):
    def fixture(self):
        return ((p.OUT / 'lying-triceps-extension-prepatch.glb').read_bytes(),
                (p.OUT / 'lying-triceps-extension.glb').read_bytes())

    def test_all_native_named_weights_and_entire_nonbody_preservation(self):
        before, after = self.fixture()
        report = p.validate(before, after)
        self.assertEqual(report['allNativeVertices'], 26939)
        self.assertEqual(report['restoredVertices'], 13308)
        self.assertEqual(report['tinyInfluencesPreserved'], 735)
        self.assertEqual(report['allowedByteCount'], 266160)

    def test_non_target_normal_byte_and_json_byte_fail(self):
        before, after = self.fixture()
        b = bytearray(after)
        size = struct.unpack_from('<I', b, 12)[0]
        d = json.loads(b[20:20+size])
        node = next(n for n in d['nodes'] if 'skin' in n)
        a = d['accessors'][d['meshes'][node['mesh']]['primitives'][0]['attributes']['NORMAL']]
        v = d['bufferViews'][a['bufferView']]
        b[28+size+v.get('byteOffset', 0)+a.get('byteOffset', 0)] ^= 1
        with self.assertRaisesRegex(ValueError, 'Inactive/non-body'):
            p.validate(before, b)
        b = bytearray(after)
        b[21] ^= 1
        with self.assertRaisesRegex(ValueError, 'JSON/header'):
            p.validate(before, b)


if __name__ == '__main__':
    unittest.main()
