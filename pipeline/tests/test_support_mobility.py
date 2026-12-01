"""Pure source, props, proof and fail-closed support-selection regressions."""
import importlib.util
import math
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'support_mobility.py'
spec = importlib.util.spec_from_file_location('support_mobility_test', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class SupportMobility(unittest.TestCase):
    def test_exact_fourteen_and_feasible_only(self):
        plan = s.plan()
        self.assertEqual(len(plan['results']), 14)
        rows = s.selection()
        self.assertEqual(len(rows), 8)
        self.assertNotIn('step-up', {row['id'] for row in rows})
        self.assertNotIn('seated-knee-extension', {row['id'] for row in rows})
        self.assertEqual(sum(row['kind'] == 'hold' for row in rows), 1)

    def test_original_cuboid_sources_and_static_equipment_authority(self):
        for exercise in s.IDS:
            data = s.rigid_geometry(exercise)
            self.assertEqual(len(data), len(s.c.k.PROFILES[exercise].get('props', [])))
            for row in data:
                self.assertEqual((row['positions'], row['normals'], row['indices']), s.c.legacy.props.geometry(row['id']))
                self.assertTrue(all(math.isfinite(v) for p in row['positions'] for v in p))
            for frame in range(121):
                self.assertEqual(s.c.k.equipment_pose(s.c.legacy.BONES, frame/30, exercise, s.c.legacy.pose), {})
        self.assertGreaterEqual(len(s.active_positions()), 951)
        exporter = (P.parent / 'build_support_mobility.py').read_text()
        self.assertIn('active = s.active_positions()', exporter)
        self.assertIn('p.export(path, mesh, rig, [*markers, *props])', exporter)
        self.assertNotIn('s.b.BODY', exporter)
