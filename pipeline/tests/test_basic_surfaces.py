"""Exact source coverage and bounded standing selection; pending floors remain pending."""
import importlib.util
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('basic_surfaces_test', HERE / 'basic_surfaces.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class BasicSurfaces(unittest.TestCase):
    def test_remaining_inventory_and_family_coverage(self):
        rows = s.inventory()
        self.assertEqual(len(rows), 29)
        self.assertEqual(len({row['id'] for row in rows}), 29)
        self.assertEqual({name: sum(row['surfaceFamily'] == name for row in rows)
                          for name in ('standing', 'side-support', 'quadruped', 'supine', 'prone')},
                         {'standing': 6, 'side-support': 4, 'quadruped': 5, 'supine': 11, 'prone': 3})
        self.assertTrue(all(row['pendingEvidence'] for row in rows if not row['authoringSupported']))
        self.assertFalse({'forearm-plank', 'supine-serratus-punch'} & {row['id'] for row in rows})

    def test_selected_source_supports_are_only_static_feet_and_one_hold(self):
        rows = s.selection()
        self.assertEqual({row['id'] for row in rows}, set(s.READY))
        self.assertEqual(sum(row['kind'] == 'hold' for row in rows), 1)
        for row in rows:
            profile = s.c.k.PROFILES[row['id']]
            self.assertTrue(set(profile['contacts']) <= {'left_foot', 'right_foot'})
            self.assertFalse(any(profile.get(name) for name in ('contactPhases', 'slidingContacts', 'pairedContacts')))
            self.assertEqual(row['clip'], profile.get('clip', 'rep'))
        for name, expected in s.DERIVED.items():
            self.assertEqual(s.c.digest(s.BODY / name), expected)


if __name__ == '__main__':
    unittest.main()
