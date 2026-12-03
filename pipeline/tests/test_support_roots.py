"""Pure support correction contracts; no Blender or asset writes."""
import ast
import hashlib
import json
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch
import importlib.util
import math
from pathlib import Path
import unittest
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
P = HERE / 'support_roots.py'
spec = importlib.util.spec_from_file_location('support_roots_test', P)
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class SupportRootsTests(unittest.TestCase):
    def test_selected_two_preserve_original_profiles_and_morphs(self):
        self.assertEqual({r['id'] for r in h.selection()}, set(h.IDS))
        for exercise in h.IDS:
            original, corrected = h.CANONICAL_FRAMES(exercise), h.frames(exercise)
            self.assertEqual(len(corrected), 121)
            self.assertEqual(corrected[0]['joints'], corrected[-1]['joints'])
            root, pin = h.correction(exercise)
            for old, new in zip(original, corrected):
                self.assertEqual(old['morphWeights'], new['morphWeights'])
                self.assertEqual(old['joints']['root'], new['joints']['root'])
                if pin:
                    self.assertEqual(old['joints']['right_foot'], new['joints']['right_foot'])
                    for a, b in [('right_thigh', 'right_shin'), ('right_shin', 'right_foot')]:
                        self.assertAlmostEqual(math.dist(old['joints'][a]['position'], old['joints'][b]['position']),
                                               math.dist(new['joints'][a]['position'], new['joints'][b]['position']), places=12)
                for name in old['joints']:
                    if name in ('root', 'right_shin', 'right_foot') and pin:
                        continue
                    expected = old['joints'][name]['position']
                    wanted = expected if name == 'root' else h.c.k.add(expected, (0., root, 0.))
                    self.assertEqual(new['joints'][name]['position'], wanted)

    def test_constructive_intervals_remain_separate_from_actual_approval(self):
        p = h.plan()
        knee = next(r for r in p['results'] if r['id'] == 'seated-knee-extension')
        step = next(r for r in p['results'] if r['id'] == 'step-up')
        self.assertEqual(knee['analysis']['allowed'], [])
        self.assertTrue(knee['pinRight'])
        self.assertGreater(knee['minimumReachMargin'], .03)
        self.assertFalse(step['pinRight'])
        self.assertTrue(step['analysis']['allowed'][0][0] < step['rootY'] < step['analysis']['allowed'][0][1])
        self.assertTrue(all(r['samples'] == 121 and r['edges'] == 78222 and not r['failures'] for r in p['results']))


    def test_executed_exporter_guards_precede_any_native_work(self):
        source = HERE / 'build_support_roots.py'
        tree = ast.parse(source.read_text())
        main = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'main')
        import argparse
        import json
        digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
        def stop():
            raise RuntimeError('INPUT_SENTINEL_NO_NATIVE_WORK')
        context = {'__file__': str(source), 'HERE': HERE, 'argparse': argparse,
                   'json': json, 'sys': sys, 'Path': Path,
                   's': SimpleNamespace(c=SimpleNamespace(digest=digest, ROOT=HERE.parents[1]), inputs=stop),
                   'bpy': SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS', build_hash=b'cd5dc428cce1'))}
        exec(compile(ast.Module(body=[main], type_ignores=[]), str(source), 'exec'), context)
        args = ['job', '--', '--source-sha', digest(source), '--surface-sha', digest(HERE / 'support_roots.py'),
                '--plan-sha', digest(HERE / 'support-root-plan.json'), '--props-sha', digest(HERE / 'rigid_support_props.py'),
                '--qa-sha', digest(HERE.parents[1] / 'scripts/character-v2-support-root-qa.mjs')]
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, 'argv', args):
            context['OUT'] = Path(tmp) / 'fresh'
            with self.assertRaisesRegex(RuntimeError, 'INPUT_SENTINEL'):
                context['main']()
            self.assertFalse(context['OUT'].exists())
            context['OUT'].mkdir()
            with self.assertRaises(FileExistsError):
                context['main']()
            context['OUT'] = Path(tmp) / 'dangling'
            context['OUT'].symlink_to(Path(tmp) / 'absent')
            with self.assertRaises(FileExistsError):
                context['main']()
            context['bpy'].app.build_hash = b'wrong'
            with self.assertRaisesRegex(ValueError, 'Wrong approved'):
                context['main']()
            context['bpy'].app.build_hash = b'cd5dc428cce1'
            args[3] = 'wrong'
            with self.assertRaisesRegex(ValueError, 'snapshot changed'):
                context['main']()

if __name__ == '__main__':
    unittest.main()
