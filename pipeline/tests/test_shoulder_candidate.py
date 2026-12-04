import importlib.util
import math
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('candidate',Path(__file__).parents[1]/'character-v2/shoulder_candidate.py')
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class CandidateTests(unittest.TestCase):
    def test_three_stages_keep_positive_tiny_slot(self):
        q=m.quantize_native({'chest':.2,'left_upper_arm':.8,'left_clavicle':1.657e-17})
        for stage in q.values():
            self.assertGreater(stage['left_clavicle'],0)
            self.assertEqual(len(stage),3)
            self.assertLess(abs(sum(stage.values())-1),2e-7)

    def test_invalid_or_float32_erased_native_rejects(self):
        for value in ({'chest':float('nan')},{'chest':-1},{'chest':2},{'chest':1,'left_upper_arm':1e-100},{}):
            with self.assertRaises(ValueError):
                m.quantize_native(value)
