"""Actual before/after raw-byte proof; run only after parent-authorized native export."""
import importlib.util
import json
from pathlib import Path
import unittest
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('load_stance_raw', HERE / 'supported_load_proof.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
OUT = HERE / 'catalog-v2-load-stance-1'
IDS = ('dumbbell-front-raise','dumbbell-lateral-raise','dumbbell-romanian-deadlift','dumbbell-triceps-kickback')


class LoadStanceActualTests(unittest.TestCase):
    def test_all_four_body_only_restoration_and_tiny_named_weights(self):
        for exercise in IDS:
            before=(OUT/(exercise+'-prepatch.glb')).read_bytes()
            after=(OUT/(exercise+'.glb')).read_bytes()
            proof=h.validate(before,after)
            self.assertEqual(proof['allNativeVertices'],26939)
            self.assertEqual(proof['tinyInfluencesPreserved'],735)
            report=json.loads((OUT/(exercise+'-native-weights.json')).read_text())
            for key in report:
                self.assertEqual(report[key],proof[key],(exercise,key))

    def test_non_target_normals_and_json_mutations_reject(self):
        import struct
        for exercise in IDS:
            before=(OUT/(exercise+'-prepatch.glb')).read_bytes()
            after=bytearray((OUT/(exercise+'.glb')).read_bytes())
            size=struct.unpack_from('<I',after,12)[0]
            doc=json.loads(after[20:20+size])
            node=next(n for n in doc['nodes'] if 'skin' in n)
            accessor=doc['accessors'][doc['meshes'][node['mesh']]['primitives'][0]['attributes']['NORMAL']]
            view=doc['bufferViews'][accessor['bufferView']]
            offset=28+size+view.get('byteOffset',0)+accessor.get('byteOffset',0)
            after[offset]^=1
            with self.assertRaisesRegex(ValueError,'Inactive/non-body byte'):
                h.validate(before,after)
            after=bytearray((OUT/(exercise+'.glb')).read_bytes());after[20]^=1
            with self.assertRaisesRegex(ValueError,'JSON/header'):
                h.validate(before,after)

if __name__ == '__main__':
    unittest.main()
