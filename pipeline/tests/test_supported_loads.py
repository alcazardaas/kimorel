"""Pure source guard/selection checks; never runs Blender or emits an asset."""
import ast
import hashlib
import importlib.util
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('supported_load_test', HERE / 'supported_loads.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class SupportedLoadsTests(unittest.TestCase):
    def test_exact_ready_selection_and_unchanged_closed_grip(self):
        self.assertEqual([r['id'] for r in h.selection()], ['lying-triceps-extension'])
        self.assertEqual(h.grip_basis(), h.s.grip_basis())
        self.assertEqual(len(h.grip_basis()), 30)
        self.assertEqual(h.support_geometry('lying-triceps-extension')[0]['id'], 'flat-bench')
        with self.assertRaisesRegex(ValueError, 'Unsupported'):
            h.support_geometry('dumbbell-pullover')

    def test_all_native_frames_and_input_snapshots_remain_source_only(self):
        frames = h.c.frames('lying-triceps-extension')
        self.assertEqual(len(frames), 121)
        self.assertEqual(frames[0]['joints'], frames[-1]['joints'])
        protected = h.inputs()
        for name in ('catalog-v2-standing-loads-1', 'catalog-v2-shared-loads-1',
                     'catalog-v2-final-supports-1', 'catalog-v2-bands-2'):
            self.assertTrue(any('/' + name + '/' in p for p in protected), name)

    def test_executed_exporter_guards_precede_any_native_work(self):
        source = HERE / 'build_supported_loads.py'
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
        args = ['job', '--', '--source-sha', digest(source), '--surface-sha', digest(HERE / 'supported_loads.py'),
                '--plan-sha', digest(HERE / 'supported-load-plan.json'), '--props-sha', digest(HERE / 'standing_load_action.py'),
                '--qa-sha', digest(HERE.parents[1] / 'scripts/character-v2-supported-loads-qa.mjs')]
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
