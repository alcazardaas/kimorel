"""Causal audit corruptions; these tests intentionally do not claim runtime proof."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest
P = Path(__file__).resolve().parents[1] / 'character-v2/hip_uniform_audit.py'
SPEC = importlib.util.spec_from_file_location('hip_uniform_audit', P)
a = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(a)


class HipUniformAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = json.loads(a.REPORT.read_text())

    def test_partial_is_not_runtime_proof(self):
        result = a.audit(self.report)
        self.assertFalse(result['runtimeBoundsIndependentlyReplayed'])
        self.assertFalse(result['restrictedContextCertified'])
        self.assertEqual(result['rowsAudited'], 171)

    def test_causal_domain_coverage_provenance_corruptions(self):
        def gap(r): r['cover']['rows'][1]['x'][0] += 1e-8
        def overlap(r): r['cover']['rows'][1]['x'][0] -= 1e-8
        def domain(r): r['reach']['domain'][0] -= 1e-8
        def reach(r): r['reach']['leftArm']['deltaMaximum'] += 1e-8
        def context(r): r['runtime']['current']['flags'] = []
        def identity(r): r['runtime']['current']['nodeBinarySha256'] = '0'*64
        def branch(r): r['cover']['rows'][0]['branches'] = []
        def nonfinite(r): r['cover']['rows'][0]['runtimeY'][0] = float('nan')
        def bounds(r): r['cover']['rows'][0]['runtimeY'][1] = 0
        def completion(r): r['restrictedContextCertified'] = True
        def unsafe(r): r['sources']['../unsafe'] = '0'*64
        def schema(r): r['schema'] = 'forged'
        for mutate in [gap, overlap, domain, reach, context, identity, branch, nonfinite, bounds, completion, unsafe, schema]:
            value = copy.deepcopy(self.report)
            mutate(value)
            with self.subTest(mutate=mutate.__name__), self.assertRaises((ValueError, KeyError)):
                a.audit(value)

    def test_narrowed_runtime_bound_is_explicitly_not_admitted(self):
        value = copy.deepcopy(self.report)
        value['cover']['rows'][0]['runtimeY'][1] -= .001
        result = a.audit(value)
        self.assertFalse(result['runtimeBoundsIndependentlyReplayed'])
        self.assertIn('runtime-bounds-not-replayed', result['status'])


if __name__ == '__main__':
    unittest.main()
