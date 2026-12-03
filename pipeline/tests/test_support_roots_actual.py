"""Independent actual raw named weights and non-body byte preservation for both corrections."""
import importlib.util
import json
from pathlib import Path
import struct
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2/supported_load_proof.py'
spec = importlib.util.spec_from_file_location('support_roots_actual_raw_test', P)
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
OUT = P.parent / 'catalog-v2-support-roots-1'
IDS = ('seated-knee-extension', 'step-up')


class SupportRootsActualTests(unittest.TestCase):
    def test_exact_native_and_whole_nonbody_for_both(self):
        for exercise in IDS:
            before, after = ((OUT / (exercise+suffix)).read_bytes() for suffix in ('-prepatch.glb', '.glb'))
            report = p.validate(before, after)
            self.assertEqual(report['allNativeVertices'], 26939)
            self.assertEqual(report['restoredVertices'], 13308)
            self.assertEqual(report['tinyInfluencesPreserved'], 735)
            self.assertEqual(report['allowedByteCount'], 266160)
            declared = json.loads((OUT / (exercise+'-native-weights.json')).read_text())
            self.assertTrue(all(report[k] == value for k, value in declared.items()))

    def test_actual_non_target_normal_and_json_mutations_reject(self):
        for exercise in IDS:
            before = (OUT / (exercise+'-prepatch.glb')).read_bytes()
            after = bytearray((OUT / (exercise+'.glb')).read_bytes())
            size = struct.unpack_from('<I', after, 12)[0]
            d = json.loads(after[20:20+size])
            n = next(n for n in d['nodes'] if 'skin' in n)
            a = d['accessors'][d['meshes'][n['mesh']]['primitives'][0]['attributes']['NORMAL']]
            v = d['bufferViews'][a['bufferView']]
            after[28+size+v.get('byteOffset', 0)+a.get('byteOffset', 0)] ^= 1
            with self.assertRaisesRegex(ValueError, 'Inactive/non-body'):
                p.validate(before, after)
            after = bytearray((OUT / (exercise+'.glb')).read_bytes())
            after[21] ^= 1
            with self.assertRaisesRegex(ValueError, 'JSON/header'):
                p.validate(before, after)


if __name__ == '__main__':
    unittest.main()
