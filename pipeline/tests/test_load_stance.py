"""Independent exact canonical fixed-reach stance proof; no native authoring."""
import ast
import hashlib
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch
import importlib.util
import math
from pathlib import Path
import unittest
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
P = HERE / 'load_stance.py'
spec = importlib.util.spec_from_file_location('load_stance_test', P)
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class LoadStanceTests(unittest.TestCase):
    def test_all_frames_preserve_lengths_hand_orientation_bend_and_unaffected_joints(self):
        for exercise in h.IDS:
            old = h.CANONICAL_FRAMES(exercise)
            new = h.corrected_frames(exercise, .07)
            self.assertEqual(len(new), 121)
            self.assertEqual(new[0]['joints'], new[-1]['joints'])
            for a, b in zip(old, new):
                self.assertEqual(a['morphWeights'], b['morphWeights'])
                self.assertEqual(a['markers'], b['markers'])
                for side in ('left', 'right'):
                    names = [side+'_'+n for n in ('upper_arm','forearm','hand')]
                    self.assertEqual(a['joints'][names[2]]['rotation'],b['joints'][names[2]]['rotation'])
                    for i,j in ((0,1),(1,2),(0,2)):
                        self.assertAlmostEqual(math.dist(a['joints'][names[i]]['position'],a['joints'][names[j]]['position']),math.dist(b['joints'][names[i]]['position'],b['joints'][names[j]]['position']),places=12)
                for name, joint in a['joints'].items():
                    if name not in {side+'_'+part for side in ('left','right') for part in ('upper_arm','forearm','hand')}:
                        self.assertEqual(joint,b['joints'][name])

    def test_invalid_declarations_rejected(self):
        for angle in (-1, float('nan'), float('inf'), math.pi):
            with self.assertRaises(ValueError):
                h.corrected_frames(h.IDS[0],angle)
        with self.assertRaises(ValueError):
            h.corrected_frames('push-up',.07)

    def test_verified_selection_closed_grip_and_midpoint_declaration(self):
        self.assertEqual({r['id'] for r in h.selection()},set(h.IDS))
        self.assertEqual(h.grip_basis(),h.s.grip_basis())
        self.assertEqual(len(h.grip_basis()),30)
        plan=h.plan()
        for row in plan['results']:
            self.assertEqual(h.correction(row['id']),(row['allowed'][0][0]+row['allowed'][0][1])/2)
            self.assertEqual(row['measured']['failures'],[])
            for old,new in zip(h.CANONICAL_FRAMES(row['id']),h.frames(row['id'])):
                self.assertEqual(old['morphWeights'],new['morphWeights'])
                for side,sign in (('left',1),('right',-1)):
                    q=h.c.k.axis_z(sign*row['angle'])
                    for part in ('upper_arm','forearm'):
                        name=side+'_'+part
                        self.assertEqual(new['joints'][name]['rotation'],h.c.k.multiply(q,old['joints'][name]['rotation']))
        with patch.object(h,'plan',return_value={**plan,'results':[{**plan['results'][0],'angle':.123}]}):
            with self.assertRaisesRegex(ValueError,'midpoint'):
                h.correction(plan['results'][0]['id'])

    def test_executed_exporter_guards_precede_any_native_work(self):
        source = HERE / 'build_load_stance.py'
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
        args = ['job', '--', '--source-sha', digest(source), '--surface-sha', digest(HERE / 'load_stance.py'),
                '--plan-sha', digest(HERE / 'load-stance-plan-3.json'), '--props-sha', digest(HERE / 'standing_load_action.py'),
                '--qa-sha', digest(HERE.parents[1] / 'scripts/character-v2-load-stance-qa.mjs')]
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
            context['OUT'] = Path(tmp) / 'fresh-again'
            for index in (3,5,7,9,11):
                original=args[index]
                args[index] = 'wrong'
                with self.assertRaisesRegex(ValueError, 'snapshot changed|source changed'):
                    context['main']()
                args[index]=original


if __name__ == '__main__':
    unittest.main()
