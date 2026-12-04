"""Frozen neutral two-ownership field invariants; no Blender or body mutation."""
import importlib.util
import math
from pathlib import Path
import unittest
P=Path(__file__).resolve().parents[1]/'character-v2/shoulder_regions.py'
spec=importlib.util.spec_from_file_location('shoulder_regions_test',P)
h=importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class ShoulderRegionsTests(unittest.TestCase):
    def test_complementary_c1_ownership_uses_original_semantics_not_ids(self):
        self.assertEqual(h.ownership({'chest':1.},'left'),(1.,0.))
        self.assertEqual(h.ownership({'left_upper_arm':1.},'left'),(0.,1.))
        self.assertEqual(h.ownership({'chest':.5,'left_upper_arm':.5},'left'),(.5,.5))
        for x in [0.,1e-12,.01,.3,.5,.9,1.]:
            a,b=h.ownership({'chest':x,'left_upper_arm':1-x},'left')
            self.assertAlmostEqual(a+b,1.,places=15)
            self.assertEqual((a,b),h.ownership({'chest':x,'right_upper_arm':1-x},'right'))
        self.assertLess(h.ownership({'chest':1e-8,'left_upper_arm':1-1e-8},'left')[0]/1e-8,1e-6)

    def test_exact_exterior_and_tiny_positive_slots_no_normalization(self):
        old={'chest':.1,'left_upper_arm':.9,'left_clavicle':1e-17}
        p=(.205,1.303,0.)
        for torso in [0.,.2,.9]:
            for arm in [0.,.3,.8]:
                out=h.derive(p,old,torso,arm)
                self.assertEqual(set(out),set(old))
                self.assertTrue(all(x>0 for x in out.values()))
                self.assertAlmostEqual(sum(out.values()),sum(old.values()),places=14)
        remote=(0.,1.0,0.)
        self.assertEqual(h.derive(remote,old,.3,.3),old)
        self.assertEqual(h.coefficients(p,old),h.coefficients(p,dict(reversed(list(old.items())))))
        for t,a in [(-.1,0),(0,float('nan')),(float('inf'),0),(1.1,0)]:
            with self.assertRaises(ValueError):h.derive(p,old,t,a)

if __name__=='__main__':unittest.main()
