"""Retain the failed v4 replay against immutable actual GLB normal bytes."""
import hashlib
import json
from pathlib import Path
import struct
import unittest

ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / 'pipeline/character-v2'
SOURCE_SHA = '732713cc60c084730b130b132aa3b405fff7b6a35c4b370550c27e877f7fc100'
DIAGNOSTIC_SHA = 'ea0bddb782c84be30a970405590c341bc0a4b6b23b6bd95805ebb8dceaf6e3b2'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class RetainedBandReplayFailure(unittest.TestCase):
    def test_hash_bound_actual_normals_still_reject_exact_source_replay(self):
        self.assertEqual(digest(HERE/'certify_band_normal_encoding_v4.py'), SOURCE_SHA)
        diagnostic_path = HERE/'band-normal-codec-replay-4-diagnostic.json'
        self.assertEqual(digest(diagnostic_path), DIAGNOSTIC_SHA)
        diagnostic = json.loads(diagnostic_path.read_bytes())
        self.assertEqual(diagnostic['sourceSha256'], SOURCE_SHA)
        self.assertEqual(diagnostic['status'], 'rejected')
        failure = json.loads((HERE/'band-normal-codec-replay-4-failure.json').read_bytes())
        manifest_path = HERE/'catalog-v2-bands-2/manifest.json'
        self.assertEqual(digest(manifest_path), failure['manifestSha256'])
        mismatched_vertices = signed_zero_words = nonzero_words = 0
        self.assertEqual(len(diagnostic['assets']), 6)
        for id, rows in diagnostic['assets'].items():
            path = manifest_path.parent/(id+'.glb')
            self.assertEqual(digest(path), failure['actualAssetSha256'][id])
            data = path.read_bytes()
            size = struct.unpack_from('<I', data, 12)[0]
            document = json.loads(data[20:20+size])
            node = next(n for n in document['nodes'] if n.get('name') == 'elastic_band')
            primitive = document['meshes'][node['mesh']]['primitives'][0]
            accessor = document['accessors'][primitive['attributes']['NORMAL']]
            view = document['bufferViews'][accessor['bufferView']]
            offset = 28+size+view.get('byteOffset', 0)+accessor.get('byteOffset', 0)
            stride = view.get('byteStride', 12)
            self.assertEqual(len(rows), 72)
            for row in rows:
                actual = data[offset+row['vertex']*stride:offset+row['vertex']*stride+12]
                self.assertEqual(actual.hex(), row['actualHex'])
                expected = bytes.fromhex(row['expectedHex'])
                self.assertEqual(expected.hex(), diagnostic['sourceRecords'][row['sourceVertex']]['normalFloat32Hex'])
                mismatched_vertices += expected != actual
                for x, y in zip(struct.unpack('<3I', expected), struct.unpack('<3I', actual)):
                    if x != y:
                        if (x & 0x7fffffff) == (y & 0x7fffffff) == 0:
                            signed_zero_words += 1
                        else:
                            nonzero_words += 1
        self.assertEqual((mismatched_vertices, signed_zero_words, nonzero_words), (96, 96, 0))
        self.assertEqual(failure['observed'], {'mismatchingVertices':96, 'signedZeroWords':96, 'nonzeroWords':0, 'positionMismatches':0, 'normalVertices':432, 'normalWords':1296})
        self.assertEqual(len(diagnostic['mismatches']), 96)
        self.assertFalse(any('positionHex' in r for r in diagnostic['mismatches']))
        self.assertFalse((HERE/'band-normal-encoding-certificate-4.json').exists())
        self.assertFalse((HERE/'band-normal-encoding-certificate-4.json').is_symlink())
        self.assertFalse(failure['physicalGatesReached'])
