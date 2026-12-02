"""Pure shared-source geometry, explicit root correction, marker and fixed-pivot contracts."""
import importlib.util
import math
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'shared_loads.py'
spec = importlib.util.spec_from_file_location('shared_load_tests', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class SharedLoads(unittest.TestCase):
    def test_exact_inventory_ready_set_and_marker_sources(self):
        self.assertEqual(len(s.inventory()), 10)
        rows = s.selection()
        self.assertEqual(len(rows), 5)
        self.assertEqual(s.markers('barbell-front-squat')['left']['load'], (.45, 0., 0.))
        self.assertEqual(s.markers('barbell-bent-over-row')['right']['load'], (-.33, 0., 0.))
        self.assertEqual(s.markers('landmine-row')['right']['load'], (1.79, 0, 0))
        self.assertEqual(len(s.grip_basis()), 30)
        self.assertGreaterEqual(len(s.active_positions()), 951)
        source = (P.parent / 'shared_load_action.py').read_text()
        self.assertIn("hand.parent, hand.parent_type, hand.parent_bone = rig, 'BONE', side + '_hand'", source)
        self.assertIn('Bone-parent physical palm marker lost canonical world transform', source)
        self.assertIn('helper.equipment_frames(exercise)', source)

    def test_declared_root_preserves_every_relative_anatomical_segment_and_morph(self):
        for row in s.selection():
            id = row['id']
            original, actual, root = s.c.frames(id), s.frames(id), s.root_for(id)
            self.assertEqual(len(actual), 121)
            for a, b in zip(original, actual):
                self.assertEqual(a['morphWeights'], b['morphWeights'])
                for name, joint in a['joints'].items():
                    expected = list(joint['position'])
                    if name != 'root':
                        expected[1] += root
                    self.assertLess(math.dist(expected, b['joints'][name]['position']), 1e-12)
                    self.assertEqual(joint['rotation'], b['joints'][name]['rotation'])

    def test_equipment_is_original_closed_geometry_and_landmine_pivot_never_moves(self):
        for row in s.selection():
            id = row['id']
            profile = s.c.k.PROFILES[id]
            geometry = s.geometry(id)
            expected = s.c.legacy.barbell.geometry(s.c.legacy.landmine.SEGMENTS) if profile.get('landminePivot') else s.c.legacy.barbell.geometry()
            self.assertEqual(geometry, expected)
            self.assertEqual(len(geometry[0]), 48 if profile.get('landminePivot') else 72)
            for f, target in enumerate(s.equipment_frames(id)):
                source = s.c.k.equipment_pose(s.c.legacy.BONES, f/30, id, s.c.legacy.pose)['landmine' if profile.get('landminePivot') else 'barbell']
                if profile.get('landminePivot'):
                    self.assertEqual(tuple(target['translation']), tuple(profile['landminePivot']))
                else:
                    self.assertAlmostEqual(target['translation'][1], source['translation'][1] + s.c.ROOT_OFFSET[1] + s.root_for(id), places=12)
                self.assertEqual(target['rotation'], source['rotation'])
