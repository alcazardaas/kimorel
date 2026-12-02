"""Pinned native body, original equipment and explicitly partial band inventory."""
import importlib.util
import math
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'band_migration.py'
spec = importlib.util.spec_from_file_location('band_migration_tests', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class BandMigration(unittest.TestCase):
    def test_inventory_and_coherent_selection_do_not_promote_pending_cuffs(self):
        self.assertEqual(len(s.inventory()), 13)
        self.assertEqual({r['id'] for r in s.selection()}, set(s.FAMILY))
        rows = {r['id']: r for r in s.plan()['results']}
        self.assertEqual(sum(r['physicalContractComplete'] for r in rows.values()), 6)
        for id, row in rows.items():
            if id not in s.FAMILY:
                self.assertIn('pending independent cuff/handle/support contract', row['failures'])
                with self.assertRaises(ValueError):
                    s.root_for(id)

    def test_declared_full_surface_root_leaves_equipment_and_relative_segments_unchanged(self):
        for id in s.FAMILY:
            root = s.root_for(id)
            self.assertGreater(root, .006)
            self.assertLess(root, .008)
            for a, b in zip(s.c.frames(id), s.frames(id)):
                self.assertEqual(a['morphWeights'], b['morphWeights'])
                for name, joint in a['joints'].items():
                    expected = list(joint['position'])
                    if name != 'root':
                        expected[1] += root
                    self.assertLess(math.dist(expected, b['joints'][name]['position']), 1e-12)
                    self.assertEqual(joint['rotation'], b['joints'][name]['rotation'])
            for frame, equipment in enumerate(s.equipment_frames(id)):
                self.assertEqual(equipment, s.c.k.equipment_pose(s.c.legacy.BONES, frame/30, id, s.c.legacy.pose)['elasticBand'])

    def test_original_closed_tube_anchors_and_loaded_hand_identity(self):
        positions, normals, indices = s.c.legacy.band.geometry()
        self.assertEqual(len(positions), 72)
        self.assertEqual(len(normals), 72)
        self.assertEqual(len(indices), 420)
        self.assertEqual(s.hands('band-row'), ('right',))
        self.assertEqual(s.hands('band-pull-apart'), ('left', 'right'))
        self.assertEqual(len(s.grip_basis()), 30)
        for id in s.FAMILY:
            for prop in s.support_geometry(id):
                self.assertEqual(prop['id'], 'band-anchor')
                self.assertEqual(tuple(prop['translation']), tuple(s.c.k.PROFILES[id]['props'][0]['translation']))
