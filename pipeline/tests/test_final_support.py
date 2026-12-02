"""Pure fixed frame geometry, declared datum and hold semantics contracts."""
import importlib.util
import math
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'final_support.py'
spec = importlib.util.spec_from_file_location('final_support_tests', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class FinalSupport(unittest.TestCase):
    def test_inventory_selection_and_source_fixed_targets(self):
        self.assertEqual(len(s.inventory()), 5)
        self.assertEqual(len(s.selection()), 4)
        self.assertNotIn('ab-wheel-rollout', [r['id'] for r in s.selection()])
        self.assertEqual(s.markers('pull-up')['left']['target'], (.3, 2.3, .22))
        self.assertEqual(s.markers('inverted-row')['right']['target'], (-.3, 1.05, .05))
        self.assertEqual(s.c.k.PROFILES['dead-hang']['clip'], 'hold')
        self.assertEqual(len(s.grip_basis()), 30)
        self.assertGreaterEqual(len(s.active_positions()), 951)

    def test_declared_root_preserves_all_relative_segments_rotation_and_morph(self):
        for row in s.selection():
            id = row['id']
            root = s.root_for(id)
            for a, b in zip(s.c.frames(id), s.frames(id)):
                self.assertEqual(a['morphWeights'], b['morphWeights'])
                for name, joint in a['joints'].items():
                    expected = list(joint['position'])
                    if name != 'root':
                        expected[1] += root
                    self.assertLess(math.dist(expected, b['joints'][name]['position']), 1e-12)
                    self.assertEqual(joint['rotation'], b['joints'][name]['rotation'])

    def test_original_rigid_frames_and_wheel_are_not_fake_body_children(self):
        for row in s.selection():
            for prop in s.support_geometry(row['id']):
                p, n, i = s.c.legacy.props.geometry(prop['id'])
                self.assertEqual((prop['positions'], prop['normals'], prop['indices']), (p, n, i))
                self.assertEqual(prop['translation'], [0, 0, 0])
        self.assertEqual(s.geometry('ab-wheel-rollout'), s.c.legacy.barbell.geometry(s.c.legacy.final.WHEEL_SEGMENTS))
        for f, target in enumerate(s.equipment_frames('ab-wheel-rollout')):
            self.assertEqual(target, s.c.k.equipment_pose(s.c.legacy.BONES, f/30, 'ab-wheel-rollout', s.c.legacy.pose)['wheel'])
