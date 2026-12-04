"""Original attachment trajectories, finite roots and executed exporter guards."""
import argparse
import ast
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('attachment_tests', HERE / 'band_attachments.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class AttachmentContracts(unittest.TestCase):
    def test_all121_source_frames_and_roles_are_original_plus_only_declared_root(self):
        rows = h.selection()
        self.assertEqual(len(h.IDS), 7)
        self.assertEqual(len(rows), 6)
        self.assertNotIn('seated-band-hamstring-curl', {r['id'] for r in rows})
        self.assertEqual(h.hands('band-pallof-press'), ('left', 'right'))
        self.assertEqual(h.hands('band-triceps-pushdown'), ('right',))
        for id in h.IDS:
            if id not in ('band-pallof-press', 'band-triceps-pushdown'):
                self.assertEqual(h.hands(id), ())
        for row in rows:
            id, root = row['id'], h.root_for(row['id'])
            canonical, corrected = h.c.frames(id), h.frames(id)
            self.assertEqual(len(corrected), 121)
            self.assertEqual(corrected[0]['joints'], corrected[-1]['joints'])
            self.assertEqual(corrected[0]['morphWeights'], corrected[-1]['morphWeights'])
            for old, new in zip(canonical, corrected):
                self.assertEqual(old['morphWeights'], new['morphWeights'])
                self.assertEqual(old['markers'], new['markers'])
                for name, joint in old['joints'].items():
                    xyz = list(joint['position'])
                    if name != 'root':
                        xyz[1] += root
                    self.assertLess(math.dist(xyz, new['joints'][name]['position']), 1e-12)
                    self.assertEqual(joint['rotation'], new['joints'][name]['rotation'])
            for f, ends in enumerate(h.equipment_frames(id)):
                expected = h.c.k.equipment_pose(h.c.legacy.BONES, f/30, id, h.c.legacy.pose)['elasticBand']
                self.assertEqual(ends, expected)
            self.assertEqual(h.grip_basis(), h.s.grip_basis())

    def test_incomplete_rejected_and_nonmidpoint_plan_fail_closed(self):
        plan = h.plan()
        rejected = next(r for r in plan['results'] if r['id'] == 'seated-band-hamstring-curl')
        self.assertIn('cuff gap25mm', rejected['failures'])
        self.assertGreater(rejected['maximumCuffGap'], .025)
        with self.assertRaises(ValueError):
            h.root_for(rejected['id'])
        row = next(r for r in plan['results'] if not r['failures'])
        broken = {**plan, 'results': [{**r, 'rootY': r['rootY']+.0001} if r['id'] == row['id'] else r for r in plan['results']]}
        with patch.object(h, 'plan', return_value=broken), self.assertRaises(ValueError):
            h.root_for(row['id'])
        with patch.object(h, 'plan', return_value={**plan, 'selection': [rejected['id']]}), self.assertRaises(ValueError):
            h.selection()

    def test_export_arguments_and_frozen_tube_constructor_are_identical(self):
        def export_call(path):
            tree = ast.parse(path.read_text())
            return next(n for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == 'gltf')
        self.assertEqual(ast.dump(export_call(HERE / 'build_bands.py')), ast.dump(export_call(HERE / 'build_band_attachments.py')))
        tree = ast.parse((HERE / 'band_attachment_action.py').read_text())
        action = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'action')
        invocation = action.body[0].value
        self.assertEqual(ast.unparse(invocation), "load('band_action').action(a, helper, mesh, rig, exercise)")
        self.assertNotIn('FAMILY', ast.unparse(tree))
        for id in h.IDS:
            for a in h.c.k.PROFILES[id]['elasticBand']['attachments']:
                if a.get('strap'):
                    p, n, ix = h.c.legacy.props.geometry(a['strap']['id'])
                    self.assertEqual(len(p), len(n))
                    self.assertEqual(len(p), 24*len(h.c.legacy.props.DEFINITIONS[a['strap']['id']]['boxes']))
                    self.assertEqual(len(ix), 36*len(h.c.legacy.props.DEFINITIONS[a['strap']['id']]['boxes']))

    def test_executed_main_guards_before_inputs_or_native_work(self):
        source = HERE / 'build_band_attachments.py'
        main = next(n for n in ast.parse(source.read_text()).body if isinstance(n, ast.FunctionDef) and n.name == 'main')
        digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
        def stop():
            raise RuntimeError('INPUT_SENTINEL_NO_NATIVE_WORK')
        root = HERE.parents[1]
        context = {'__file__': str(source), 'HERE': HERE, 'argparse': argparse, 'json': json,
                   'sys': sys, 'Path': Path, 'hashlib': hashlib,
                   's': SimpleNamespace(c=SimpleNamespace(digest=digest, ROOT=root), inputs=stop),
                   'bpy': SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS', build_hash=b'cd5dc428cce1'))}
        exec(compile(ast.Module(body=[main], type_ignores=[]), str(source), 'exec'), context)
        paths = {'source': source, 'helper': HERE/'band_attachments.py', 'action': HERE/'band_attachment_action.py',
                 'plan': HERE/'band-attachments-plan.json', 'weights': HERE/'band_body_weights.py',
                 'qa': root/'scripts/character-v2-band-attachments-qa.mjs'}
        args = ['job','--'] + [v for k,p in paths.items() for v in ('--'+k+'-sha', digest(p))]
        installed = '/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        with tempfile.TemporaryDirectory() as tmp, patch.object(sys, 'argv', args), patch.dict(sys.modules, {'io_scene_gltf2': SimpleNamespace(__file__=installed)}):
            context['OUT'] = Path(tmp)/'fresh'
            with self.assertRaisesRegex(RuntimeError,'INPUT_SENTINEL'):
                context['main']()
            self.assertFalse(context['OUT'].exists())
            context['OUT'].mkdir()
            with self.assertRaises(FileExistsError): context['main']()
            context['OUT'] = Path(tmp)/'dangling'
            context['OUT'].symlink_to(Path(tmp)/'absent')
            with self.assertRaises(FileExistsError): context['main']()
            context['OUT'] = Path(tmp)/'fresh-again'
            for index in range(3,len(args),2):
                old=args[index];args[index]='wrong'
                with self.assertRaisesRegex(ValueError,'Source-ready snapshot changed'):context['main']()
                args[index]=old
            for version, build in [('5.3', b'cd5dc428cce1'), ('5.2.4 LTS', b'wrong')]:
                context['bpy'].app.version_string=version;context['bpy'].app.build_hash=build
                with self.assertRaisesRegex(ValueError,'Wrong approved'):context['main']()
            context['bpy'].app.version_string='5.2.4 LTS';context['bpy'].app.build_hash=b'cd5dc428cce1'
            with patch.dict(sys.modules, {'io_scene_gltf2': SimpleNamespace(__file__=str(Path(tmp)/'absent-addon'/'__init__.py'))}), self.assertRaises(FileNotFoundError):context['main']()


if __name__ == '__main__':
    unittest.main()


class AttachmentActionTrace(unittest.TestCase):
    def test_executed_action_assigns_canonical121_frames_to_real_attachment_roles(self):
        """API double exercises action code; not a claim about native evaluated export."""
        source = HERE / 'band_attachment_action.py'
        action = next(n for n in ast.parse(source.read_text()).body if isinstance(n, ast.FunctionDef) and n.name == 'action')
        class Mat:
            def __init__(self, rows): self.rows = rows
            def __getitem__(self, i): return self.rows[i]
            def __matmul__(self, other): return Mat([[sum(self[r][k]*other[k][c] for k in range(4)) for c in range(4)] for r in range(4)])
            @staticmethod
            def Translation(xyz):
                rows = [[float(r==c) for c in range(4)] for r in range(4)]
                for r in range(3): rows[r][3]=xyz[r]
                return Mat(rows)
        point = lambda xyz: (xyz[0], -xyz[2], xyz[1])
        def rotation(q):
            rows = [[0.]*4 for _ in range(4)];rows[3][3]=1.
            # C q C^-1, independently using rotated canonical axes.
            for i,axis in enumerate(((1,0,0),(0,0,-1),(0,1,0))):
                col=point(h.c.k.rotate(axis,q))
                for r in range(3):rows[r][i]=col[r]
            return Mat(rows)
        for row in h.selection():
            id=row['id'];current=[0];objects={};record={};kinds={}
            class Obj:
                def __init__(self,name):
                    self.name=name;self.id_type='OBJECT';self.parent=None;self.animation_data=None;self.matrix_world=Mat.Translation((0,0,0))
                def animation_data_create(self):
                    self.animation_data=SimpleNamespace(action=None,action_slot=None)
                    return self.animation_data
                def keyframe_insert(self,data_path,frame):record.setdefault(self.name,{}).setdefault(frame,{})[data_path]=self.matrix_world.rows
            animation=SimpleNamespace(layers=[],slots=SimpleNamespace(new=lambda *args:args))
            rig=Obj('rig');rig.animation_data=SimpleNamespace(action=animation)
            def original(a, helper, mesh, rig, exercise):
                self.assertEqual(exercise,id)
                result=[]
                for side in helper.hands(exercise):
                    marker=Obj(side+'_hand_band_grip');marker.parent=rig;marker.parent_type='BONE';marker.parent_bone=side+'_hand';marker.animation_data=SimpleNamespace(action=animation)
                    objects[marker.name]=marker;result.append(marker)
                return result
            def prop(name,kind,helper,convert):
                self.assertEqual(convert,point);obj=Obj(name);objects[name]=obj;kinds[name]=kind;return obj
            class ObjectStore(dict):
                def new(self,name,unused):
                    obj=Obj(name);self[name]=obj;return obj
            store=ObjectStore(objects)
            # Original fake closes over the same store as bpy's object collection.
            objects=store
            bpy=SimpleNamespace(data=SimpleNamespace(objects=store),context=SimpleNamespace(collection=SimpleNamespace(objects=SimpleNamespace(link=lambda obj:None)),view_layer=SimpleNamespace(update=lambda:None),scene=SimpleNamespace(frame_set=lambda f:current.__setitem__(0,f))))
            context={'bpy':bpy,'Matrix':Mat,'physical_prop':prop,'load':lambda name:SimpleNamespace(action=original)}
            exec(compile(ast.Module(body=[action],type_ignores=[]),str(source),'exec'),context)
            returned=context['action'](SimpleNamespace(p=SimpleNamespace(point=point,rotation=rotation)),h,None,rig,id)
            frames=h.frames(id);equipment=h.equipment_frames(id)
            for i,attachment in enumerate(h.c.k.PROFILES[id]['elasticBand']['attachments']):
                marker=next(o for o in returned if o.name=='band_distal_'+str(i))
                self.assertIs(marker.parent,rig);self.assertEqual(marker.parent_type,'BONE');self.assertEqual(marker.parent_bone,attachment['bone'])
                roles=[(marker,attachment['local'])]
                if attachment.get('strap'):
                    cuff=objects['band_strap_'+str(i)];self.assertEqual(kinds[cuff.name],attachment['strap']['id']);self.assertIs(cuff.parent,rig);self.assertEqual(cuff.parent_bone,attachment['bone']);roles.append((cuff,attachment['strap']['center']))
                for owner,local in roles:
                    self.assertEqual(set(record[owner.name]),set(range(121)))
                    for f,frame in enumerate(frames):
                        joint=frame['joints'][attachment['bone']]
                        center=h.c.k.add(h.c.k.add(joint['position'],h.c.ROOT_OFFSET),h.c.k.rotate(local,joint['rotation']))
                        expected=(Mat.Translation(point(center))@rotation(joint['rotation'])).rows
                        self.assertEqual(set(record[owner.name][f]),{'location','rotation_quaternion','scale'})
                        for matrix in record[owner.name][f].values():self.assertEqual(matrix,expected)
            if id=='band-pallof-press':
                handle=objects['band_handle'];self.assertIsNone(handle.parent);self.assertEqual(kinds['band_handle'],'band-handle')
                for f,ends in enumerate(equipment):self.assertEqual(record['band_handle'][f]['location'],Mat.Translation(point(ends['end'])).rows)
            else:self.assertNotIn('band_handle',objects)
