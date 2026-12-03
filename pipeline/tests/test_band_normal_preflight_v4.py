"""Execute main-entry native guards with mocked Blender and temporary output paths.

No codec, actual Blender job, export, or repository asset writes occur here.
"""
import hashlib
import importlib.util
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / 'character-v2/certify_band_normal_encoding_v4.py'


def load():
    mocks = {'bpy': SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS', build_hash=b'cd5dc428cce1')),
             'numpy': SimpleNamespace(), 'mathutils': SimpleNamespace(Matrix=object(), Vector=object())}
    spec = importlib.util.spec_from_file_location('normal_preflight_executed', SCRIPT)
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, mocks):
        spec.loader.exec_module(module)
    return module


class NormalReplayPreflight(unittest.TestCase):
    def run_main(self, module, source_hash=None):
        digest = source_hash or hashlib.sha256(SCRIPT.read_bytes()).hexdigest()
        with patch.object(sys, 'argv', [str(SCRIPT), '--', '--source-sha', digest]):
            module.main()

    def test_executed_module_defines_distinct_expected_output_paths(self):
        m = load()
        self.assertEqual(m.OUT.name, 'band-normal-encoding-certificate-4.json')
        self.assertEqual(m.DIAGNOSTIC.name, 'band-normal-codec-replay-4-diagnostic.json')
        self.assertNotEqual(m.OUT, m.DIAGNOSTIC)

    def test_both_fresh_outputs_reach_pinned_exporter_guard_not_codec(self):
        m = load()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            m.OUT, m.DIAGNOSTIC, m.EXPORTER = root/'certificate.json', root/'diagnostic.json', root/'exporter'
            first = m.EXPORTER/next(iter(m.PINNED))
            first.parent.mkdir(parents=True)
            first.write_bytes(b'Not the pinned exporter; intentional boundary sentinel')
            with self.assertRaisesRegex(ValueError, 'Pinned exporter implementation changed'):
                self.run_main(m)
            self.assertFalse(m.OUT.exists())
            self.assertFalse(m.DIAGNOSTIC.exists())

    def test_existing_either_output_blocks_main_before_any_codec(self):
        for name in ('OUT', 'DIAGNOSTIC'):
            with self.subTest(path=name), tempfile.TemporaryDirectory() as directory:
                m = load()
                root = Path(directory)
                m.OUT, m.DIAGNOSTIC = root/'certificate.json', root/'diagnostic.json'
                target = getattr(m, name)
                target.write_bytes(b'keep existing proof')
                with self.assertRaisesRegex(FileExistsError, 'Fresh normal certificate required'):
                    self.run_main(m)
                self.assertEqual(target.read_bytes(), b'keep existing proof')

    def test_dangling_either_output_symlink_blocks_main(self):
        for name in ('OUT', 'DIAGNOSTIC'):
            with self.subTest(path=name), tempfile.TemporaryDirectory() as directory:
                m = load()
                root = Path(directory)
                m.OUT, m.DIAGNOSTIC = root/'certificate.json', root/'diagnostic.json'
                target = getattr(m, name)
                target.symlink_to(root/'absent')
                with self.assertRaisesRegex(FileExistsError, 'Fresh normal certificate required'):
                    self.run_main(m)
                self.assertTrue(target.is_symlink())

    def test_wrong_source_and_native_identity_refuse_before_outputs(self):
        m = load()
        with self.assertRaisesRegex(ValueError, 'Normal certificate source changed'):
            self.run_main(m, '0'*64)
        m.bpy.app.build_hash = b'wrong'
        with self.assertRaisesRegex(ValueError, 'Wrong pinned native normal encoder'):
            self.run_main(m)

    def test_unexpected_output_parent_rejected_before_source_codec(self):
        m = load()
        with tempfile.TemporaryDirectory() as directory:
            m.OUT, m.DIAGNOSTIC = Path(directory)/'a.json', Path(directory)/'b.json'
            m.PINNED = {}
            with self.assertRaisesRegex(ValueError, 'Unexpected replay root or output paths'):
                self.run_main(m)

    def test_wrong_version_rejected(self):
        m = load()
        m.bpy.app.version_string = 'other'
        with self.assertRaisesRegex(ValueError, 'Wrong pinned native normal encoder'):
            self.run_main(m)
