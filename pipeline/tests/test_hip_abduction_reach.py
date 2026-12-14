"""Independent canonical/raw reconstruction; no Blender or authoring side effects."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('hip_reach', ROOT / 'pipeline/character-v2/hip_abduction_reach.py')
h = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(h)


class HipAbductionReachTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = json.loads(h.REPORT.read_text())

    def test_independent_raw_patch_and_original_canonical_pose(self):
        proof = h.verify(self.report)
        self.assertEqual(proof['rows'], 172)
        self.assertEqual(proof['canonicalRawMinimum']['vertex'], 14296)
        self.assertGreater(proof['canonicalRawMinimum']['lower'], .0138)
        self.assertLess(proof['maximumLowerBoundDifference'], 1e-7)
        self.assertLess(proof['maximumChainDifference'], 1e-7)

    def test_all_original121_segments_and_left_ankle(self):
        c = h.load_catalog()
        frames = c.frames('side-lying-hip-abduction')
        self.assertEqual(len(frames), 121)
        first = frames[0]['joints']
        for frame in frames:
            joints = frame['joints']
            self.assertLess(math.dist(joints['left_foot']['position'], first['left_foot']['position']), 1e-14)
            self.assertEqual(joints['left_foot']['rotation'], first['left_foot']['rotation'])
            for side in ('left', 'right'):
                for a, b in [('thigh', 'shin'), ('shin', 'foot')]:
                    length = math.dist(joints[side+'_'+a]['position'], joints[side+'_'+b]['position'])
                    original = math.dist(first[side+'_'+a]['position'], first[side+'_'+b]['position'])
                    self.assertLess(abs(length-original), 1e-14)
            envelope = h.reach({'hip': joints['left_thigh']['position'],
                                'knee': joints['left_shin']['position'],
                                'foot': joints['left_foot']['position']})
            self.assertLess(envelope['maximumRoot'], .00584)

    def test_analytic_sphere_and_forged_contact_gate(self):
        r = h.reach({'hip': [0., 0., 0.], 'knee': [.5, .1, 0.], 'foot': [1., 0., 0.]})
        self.assertAlmostEqual(r['maximumRoot'], .2, places=14)
        bad = copy.deepcopy(self.report)
        bad['proof']['contactMaximum'] = .02
        with self.assertRaisesRegex(ValueError, 'original contact gate'):
            h.verify(bad)

    def test_forged_bound_or_incomplete_patch_rejected(self):
        bad = copy.deepcopy(self.report)
        bad['proof']['rows'][0]['lower'] = .1
        with self.assertRaisesRegex(ValueError, 'Forged bound'):
            h.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['inputs']['patch'].pop()
        with self.assertRaisesRegex(ValueError, 'Complete fixed patch'):
            h.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['proof']['rows'].pop()
        with self.assertRaisesRegex(ValueError, 'Forged bound'):
            h.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['proof']['reach']['maximumRoot'] = .08
        with self.assertRaisesRegex(ValueError, 'Forged reach'):
            h.verify(bad)


if __name__ == '__main__':
    unittest.main()
