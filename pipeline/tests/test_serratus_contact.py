"""One declared contact solve preserves source identity and fixed foot transforms."""
import importlib.util
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('serratus_contact_test', HERE / 'serratus_contact.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)


class SerratusContact(unittest.TestCase):
    def test_declared_pose_keeps_physical_feet_lengths_and_loop(self):
        frames = s.frames()
        self.assertEqual(len(frames), 121)
        self.assertEqual(frames[0]['joints'], frames[-1]['joints'])
        for frame in frames:
            original = s.c.canonical(s.ID, frame['time'])
            for side in ('left', 'right'):
                foot = side + '_foot'
                self.assertLess(math.dist(original[foot]['position'], frame['joints'][foot]['position']), 1e-8)
                self.assertLess(sum(abs(a-b) for a, b in zip(original[foot]['rotation'], frame['joints'][foot]['rotation'])), 1e-8)
                for a, b in ((side+'_thigh', side+'_shin'), (side+'_shin', foot)):
                    self.assertAlmostEqual(math.dist(original[a]['position'], original[b]['position']), math.dist(frame['joints'][a]['position'], frame['joints'][b]['position']))
            self.assertAlmostEqual(frame['joints']['pelvis']['position'][1]-original['pelvis']['position'][1], -.001727)
            self.assertEqual(frame['morphWeights'], s.c.pilot.corrective_weights(frame['joints']))

    def test_body_hash_contract_and_bounded_contact_declaration(self):
        for name, expected in s.INPUT_BODY.items():
            self.assertEqual(s.c.digest(HERE / 'catalog-v2-basic-repair-1' / name), expected)
        self.assertEqual(s.CONTACT, {'rootY': -.001727, 'spineX': -.0764})


if __name__ == '__main__':
    unittest.main()
