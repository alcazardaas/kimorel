"""Reference/exterior and rigid contact-correction invariants, without Blender."""
import importlib.util
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('basic_repairs_test', HERE / 'basic_repairs.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


class BasicRepairs(unittest.TestCase):
    def test_compact_reference_bound_chest_blend_preserves_slots_and_tiny_weights(self):
        old = {'chest': .79, 'left_upper_arm': .20999999, 'left_clavicle': .00000001}
        point = (.185, 1.27, -.095)
        value = r.derive(point, old)
        self.assertEqual(set(value), set(old))
        self.assertGreater(value['left_clavicle'], 0)
        self.assertAlmostEqual(sum(value.values()), sum(old.values()))
        self.assertEqual(r.derive(point, old, value), value)
        self.assertEqual(r.derive((.40, 1.27, -.095), old), old)
        with self.assertRaises(ValueError):
            r.derive(point, old, {'chest': 1.})
        for p in ((math.nan, 1, 0), (.1, 1.27, -.095)):
            if math.isnan(p[0]):
                with self.assertRaises(ValueError):
                    r.derive(p, old)
            else:
                self.assertEqual(r.derive(p, old), old)

    def test_declared_corrections_preserve_feet_and_rigid_segment_lengths(self):
        for id in r.IDS:
            frames = r.frames(id)
            self.assertEqual(len(frames), 121)
            for frame in frames:
                source = r.c.canonical(id, frame['time'])
                for side in ('left', 'right'):
                    foot = side+'_foot'
                    self.assertLess(math.dist(source[foot]['position'], frame['joints'][foot]['position']), 1e-8)
                    self.assertLess(sum(abs(a-b) for a, b in zip(source[foot]['rotation'], frame['joints'][foot]['rotation'])), 1e-8)
                    for a, b in ((side+'_thigh', side+'_shin'), (side+'_shin', foot)):
                        self.assertAlmostEqual(math.dist(source[a]['position'], source[b]['position']),
                                               math.dist(frame['joints'][a]['position'], frame['joints'][b]['position']))
                self.assertAlmostEqual(frame['joints']['pelvis']['position'][1]-source['pelvis']['position'][1], r.CONTACT[id]['rootY'])
            self.assertEqual(frames[0]['joints'], frames[-1]['joints'])


if __name__ == '__main__':
    unittest.main()
