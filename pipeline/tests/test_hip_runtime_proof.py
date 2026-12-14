"""Independent formula proof and false-runtime-claim rejection."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location('runtime_formula_proof', ROOT/'pipeline/character-v2/hip_runtime_proof.py')
p = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(p)


class RuntimeFormulaProofTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = json.loads(p.REPORT.read_text())

    def test_independent_decimal_all_boxes_and_raw_witness(self):
        result = p.verify(self.report)
        self.assertEqual(result['rows'], 263)
        self.assertFalse(result['uniformActualRuntimeProof'])
        self.assertTrue(result['rawWitness']['geometryMorphBindAndNamedWeightsVerified'])
        self.assertLess(float(result['maximumDecimalFormulaUpperY']), -.008)

    def test_coverage_gap_overlap_and_wrong_domain(self):
        for delta in [-.00001, .00001]:
            bad = copy.deepcopy(self.report)
            bad['formula']['rows'][1]['x'][0] += delta
            with self.assertRaisesRegex(ValueError, 'Gap, overlap'):
                p.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['formula']['rows'].pop()
        with self.assertRaisesRegex(ValueError, 'Incomplete coverage'):
            p.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['formula']['domain'][0] = bad['formula']['rows'][1]['x'][0]
        bad['formula']['rows'].pop(0)
        with self.assertRaisesRegex(ValueError, 'Incorrect reachable-domain'):
            p.verify(bad)

    def test_forged_bound_runtime_claim_and_gate(self):
        bad = copy.deepcopy(self.report)
        bad['formula']['rows'][0]['formulaY'] = [-1., -1.]
        with self.assertRaisesRegex(ValueError, 'Forged bound'):
            p.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['bridge']['uniformRuntimeRejectionProven'] = True
        with self.assertRaisesRegex(ValueError, 'unsupported runtime-proof'):
            p.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['floorMinimum'] = -.01
        with self.assertRaisesRegex(ValueError, 'floor gate changed'):
            p.verify(bad)

    def test_nan_singular_and_unsafe_input_binding(self):
        with self.assertRaises(ValueError):
            p.c(float('nan'))
        with self.assertRaisesRegex(ValueError, 'Zero interval'):
            p.div(p.c(1), (p.D(-1), p.D(1)))
        bad = copy.deepcopy(self.report)
        bad['bindings']['sources']['../private'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'Source binding mismatch'):
            p.verify(bad)
        bad = copy.deepcopy(self.report)
        bad['bindings']['runtime']['files']['../private'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'Runtime file identity/path'):
            p.verify(bad)


if __name__ == '__main__':
    unittest.main()
