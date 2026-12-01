"""Pure loaded identity, closed pilot provenance and exporter dependency contracts."""
import importlib.util
import math
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'standing_loads.py'
spec = importlib.util.spec_from_file_location('standing_loads_tests', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class StandingLoads(unittest.TestCase):
    def test_exact_loaded_inventory_and_feasible_only(self):
        self.assertEqual(len(s.inventory()), 26)
        rows = s.selection()
        self.assertEqual(len(rows), 7)
        self.assertIn('dumbbell-side-bend', {r['id'] for r in rows})
        self.assertNotIn('dumbbell-front-raise', {r['id'] for r in rows})
        self.assertTrue(all(r['kind'] == 'repetition' and r['clip'] == 'rep' for r in rows))

    def test_pilot_grip_native_proofs_and_source_equipment_are_explicit(self):
        basis = s.grip_basis()
        self.assertEqual(len(basis), 30)
        self.assertTrue(all(len(m) == 16 and all(math.isfinite(x) for x in m) for m in basis.values()))
        self.assertGreaterEqual(len(s.active_positions()), 951)
        for row in s.selection():
            profile = s.c.k.PROFILES[row['id']]
            self.assertEqual(profile.get('equipmentHands', ['left', 'right']), ['right'] if row['id'] == 'dumbbell-side-bend' else ['left', 'right'])
            for f in range(121):
                self.assertEqual(s.c.k.equipment_pose(s.c.legacy.BONES, f/30, row['id'], s.c.legacy.pose), {})
        exporter = (P.parent / 'build_standing_loads.py').read_text()
        self.assertIn('active = s.active_positions()', exporter)
        self.assertIn("load('standing_load_action').action(a, s, mesh, rig, row['id'])", exporter)
        self.assertNotIn('s.b.BODY', exporter)
