"""Only independently feasible floor IDs receive a constant source-root translation."""
import importlib.util
import math
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('floor_roots_test', HERE / 'floor_roots.py')
f = importlib.util.module_from_spec(spec)
spec.loader.exec_module(f)


class FloorRoots(unittest.TestCase):
    def test_all23_classified_and_only_nine_uniform_root_cases_supported(self):
        plan = f.plan()
        self.assertEqual(len(plan['results']), 23)
        selected = f.selection()
        self.assertEqual({row['id'] for row in selected}, {
            'side-plank', 'bird-dog', 'cat-cow', 'fire-hydrant', 'quadruped-hip-extension',
            'quadruped-thoracic-rotation', 'hollow-body-hold', 'prone-hamstring-curl', 'prone-hip-extension'})
        self.assertEqual(sum(f.c.k.PROFILES[row['id']].get('kind') == 'hold' for row in selected), 2)
        with self.assertRaises(ValueError):
            f.root_for('dead-bug')
        with self.assertRaises(ValueError):
            f.root_for('supine-heel-slide')

    def test_translated_frames_keep_all_rotations_relative_joints_and_morphs(self):
        for row in f.selection():
            id = row['id']
            root_y = f.root_for(id)
            frames, reference = f.frames(id), f.CANONICAL_FRAMES(id)
            self.assertEqual(len(frames), 121)
            self.assertEqual(frames[0]['joints'], frames[-1]['joints'])
            self.assertTrue(row['rootInterval']['lower'] <= root_y <= row['rootInterval']['upper'])
            for actual, old in zip(frames, reference):
                self.assertEqual(actual['time'], old['time'])
                self.assertEqual(actual['morphWeights'], old['morphWeights'])
                for name, joint in actual['joints'].items():
                    self.assertEqual(joint['rotation'], old['joints'][name]['rotation'])
                    delta = root_y if name != 'root' else 0
                    expected = f.c.k.add(old['joints'][name]['position'], (0, delta, 0))
                    self.assertLess(math.dist(joint['position'], expected), 1e-12)


if __name__ == '__main__':
    unittest.main()
