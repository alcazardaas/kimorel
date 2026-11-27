"""Pure batch identity, immutable reuse and non-overwrite guards."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('basic_catalog_tests', HERE / 'basic_catalog.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)


class BasicCatalog(unittest.TestCase):
    def test_exact_batch_and_four_hold_identities(self):
        rows = b.selection()
        self.assertEqual(len(rows), 31)
        self.assertEqual({row['id'] for row in rows if row['kind'] == 'hold'},
                         {'forearm-plank', 'side-plank', 'hollow-body-hold', 'standing-hamstring-stretch'})
        for row in rows:
            self.assertEqual(row['clip'], 'hold' if row['kind'] == 'hold' else 'rep')
            self.assertEqual(len(b.c.frames(row['id'])), 121)
            self.assertFalse(row['humanApproval'])

    def test_derived_body_and_historical_inputs_are_immutable(self):
        protected = b.inputs()
        self.assertGreater(len(protected), 500)
        for name, sha in b.DERIVED.items():
            self.assertEqual(b.c.digest(b.BODY / name), sha)

    def test_existing_symlink_and_external_destinations_refused(self):
        with self.assertRaises(ValueError):
            b.destination(b.BODY)
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(ValueError):
                b.destination(Path(directory) / 'output')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(b, 'HERE', root):
                self.assertEqual(b.destination(root / 'fresh'), root / 'fresh')
                (root / 'link').symlink_to(root / 'missing')
                with self.assertRaises(ValueError):
                    b.destination(root / 'link')


if __name__ == '__main__':
    unittest.main()
