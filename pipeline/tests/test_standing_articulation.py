"""Canonical full-phase standing articulation contracts, without Blender."""
import importlib.util
import math
import json
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2' / 'standing_articulation.py'
spec = importlib.util.spec_from_file_location('standing_articulation_tests', P)
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class StandingArticulation(unittest.TestCase):
    def test_exact_equipment_free_five(self):
        rows = s.selection()
        self.assertEqual({row['id'] for row in rows}, set(s.IDS))
        self.assertTrue(all(row['clip'] == 'rep' and row['kind'] == 'repetition' for row in rows))

    def test_full_phase_split_stance_and_nonzero_authored_goals(self):
        for exercise in s.IDS:
            frames = s.c.frames(exercise)
            self.assertEqual(len(frames), 121)
            first = frames[0]['joints']
            for frame in frames:
                for side in ('left', 'right'):
                    foot = frame['joints'][side + '_foot']
                    self.assertLess(math.dist(foot['position'], first[side + '_foot']['position']), 1e-10)
                    self.assertLess(max(abs(a-b) for a,b in zip(foot['rotation'], first[side + '_foot']['rotation'])), 1e-10)
            profile = s.c.k.PROFILES[exercise]
            for goal in profile.get('jointTravel', []) + profile.get('translations', []):
                values = [frame['joints'][goal['bone']]['position'][goal['axis']] for frame in frames]
                self.assertGreaterEqual(max(values)-min(values), goal['minMeters'])
                self.assertLessEqual(max(values)-min(values), goal['maxMeters'])
            for goal in profile.get('articulations', []):
                q = first[goal['bone']]['rotation']
                maximum = max(2*math.acos(min(1,abs(sum(a*b for a,b in zip(q,frame['joints'][goal['bone']]['rotation']))))) for frame in frames)
                self.assertGreaterEqual(maximum, goal['minRadians'])

    def test_export_proof_dependency_is_pure_and_includes_both_fields(self):
        expected = set()
        for folder in (s.BODY, s.s.b.BODY):
            proof = json.loads((folder / 'native-weight-proof.json').read_text())
            self.assertTrue(proof['records'])
            expected.update(tuple(row['position']) for row in proof['records'])
        self.assertEqual(s.active_positions(), expected)
        self.assertGreaterEqual(len(expected), 951)
        source = (P.parent / 'build_standing_articulation.py').read_text()
        self.assertIn('active = s.active_positions()', source)
        self.assertNotIn('s.b.BODY', source)
