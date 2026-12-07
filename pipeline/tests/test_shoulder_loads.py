"""Pure bounded source contract and executed full manifest; native boundary doubled."""
import argparse
import ast
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
HERE=Path(__file__).resolve().parents[1]/'character-v2'
ROOT=HERE.parent.parent
FILE=HERE/'build_shoulder_loads.py'
BINDING=HERE/'shoulder-load-bindings.json'
spec=importlib.util.spec_from_file_location('shoulder_load_test',HERE/'shoulder_loads.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
digest=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
class Tests(unittest.TestCase):
    def test_exact_selection_original_frames_and_equipment(self):
        rows=h.selection();self.assertEqual([r['id'] for r in rows],list(h.IDS))
        for row in rows:
            self.assertEqual(row['kind'],'repetition');self.assertEqual(row['clip'],'rep')
            self.assertEqual(h.frames(row['id']),h.c.frames(row['id']))
            self.assertEqual(len(h.frames(row['id'])),121)
            self.assertEqual(row['profileSha256'],h.c.canonical_hash(h.c.k.PROFILES[row['id']]))
        bars=h.equipment_frames(h.IDS[0]);self.assertEqual(len(bars),121)
        for frame,value in enumerate(bars):
            old=h.c.k.equipment_pose(h.c.legacy.BONES,frame/30,h.IDS[0],h.c.legacy.pose)['barbell']
            self.assertEqual(value['rotation'],old['rotation']);self.assertEqual(value['translation'][1],old['translation'][1]+h.c.ROOT_OFFSET[1])
        self.assertEqual(len(h.grip_basis()),30)
        for bad in ['lying-triceps-extension','dead-bug']:
            with self.assertRaises(ValueError):h.frames(bad)
        with self.assertRaises(ValueError):h.equipment_frames('dumbbell-pullover')

    def test_native_records_exact_current_cache_and_tiny_exterior(self):
        rows=h.records();self.assertEqual(h.verify_opened_records(copy.deepcopy(rows)),rows)
        native=copy.deepcopy(rows)
        for r in native:r['position']=tuple(r['position'])
        self.assertEqual(h.verify_opened_records(native),rows)
        self.assertEqual(len(rows),26545)
        mutated=copy.deepcopy(rows);name=next(iter(mutated[0]['weights']));mutated[0]['weights'][name]*=.9
        with self.assertRaises(ValueError):h.verify_opened_records(mutated)
        with self.assertRaises(ValueError):h.verify_opened_records(rows[:-1])

    def runtime(self,out):
        opened,actions,renders,exports=[],[],[],[]
        mesh,rig=SimpleNamespace(animation_data=None),SimpleNamespace(animation_data=None)
        class Objects(dict):
            def __iter__(self):return iter(self.values())
        bpy=SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS',build_hash=b'cd5dc428cce1'),data=SimpleNamespace(texts=[],objects=Objects({'connected-deformation-draft':mesh,'character-v2-rig':rig})),ops=SimpleNamespace(wm=SimpleNamespace(open_mainfile=lambda **kw:opened.append(kw))))
        def export(**kw):
            self.assertTrue(kw['export_force_sampling']);self.assertTrue(kw['export_animations']);self.assertEqual(kw['export_influence_nb'],4)
            Path(kw['filepath']).write_bytes(b'NATIVE_BOUNDARY_DOUBLE');exports.append(Path(kw['filepath']).stem)
        bpy.ops.export_scene=SimpleNamespace(gltf=export)
        def render(id):
            renders.append(id)
            for version in ('v1','v2'):
                for view in ('front','side','quarter'):(out/(id+'-'+version+'-'+view+'.png')).write_bytes(b'IMAGE_DOUBLE')
            (out/(id+'-comparison.png')).write_bytes(b'IMAGE_DOUBLE')
        p=SimpleNamespace(native_records=lambda *unused:copy.deepcopy(h.records()),select_export=lambda *unused:None,restore_file=lambda *unused:{'nativeBoundaryDoubled':True},point=lambda v:v,render_proof=render,s=SimpleNamespace(base=SimpleNamespace(OUT=None)))
        def load(name):
            if name=='rigid_support_props':return SimpleNamespace(build_props=lambda *unused:[])
            def action(a,helper,m,r,id):
                self.assertIs(helper,h);self.assertEqual(name,'shared_load_action' if id==h.IDS[0] else 'standing_load_action');self.assertEqual(helper.frames(id),h.c.frames(id));actions.append(id);return []
            return SimpleNamespace(action=action)
        main=next(n for n in ast.parse(FILE.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='main')
        ctx={'__file__':str(FILE),'HERE':HERE,'OUT':out,'argparse':argparse,'json':json,'Path':Path,'shutil':shutil,'sys':sys,'bpy':bpy,'s':h,'a':SimpleNamespace(p=p),'p':p,'load':load}
        exec(compile(ast.Module(body=[main],type_ignores=[]),str(FILE),'exec'),ctx)
        argv=['test','--','--source-sha',digest(FILE),'--bindings-sha',digest(BINDING)]
        return ctx,argv,opened,actions,renders,exports

    def test_full_manifest_real_helper_and_serialized_identity(self):
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)/'fresh';ctx,argv,opened,actions,renders,exports=self.runtime(out)
            with patch.object(sys,'argv',argv),contextlib.redirect_stdout(io.StringIO()):ctx['main']()
            m=json.loads((out/'manifest.json').read_text());self.assertEqual(m['schema'],'kimorel.shoulder-loads/v1')
            self.assertEqual(m['selection'],h.selection());self.assertEqual(m['inventory'],m['selection']);self.assertEqual(m['inputBody'],h.DERIVED)
            self.assertEqual(actions,list(h.IDS));self.assertEqual(renders,actions);self.assertEqual(exports,actions)
            self.assertEqual(opened,[{'filepath':str(h.BODY/'source.blend'),'use_scripts':False}]*2)
            self.assertEqual(len(m['files']),23);self.assertEqual(set(m['files']),{p.name for p in out.iterdir()}-{'manifest.json'})
            self.assertEqual(m['contactCorrections'],{id:{'rootY':0} for id in h.IDS})
            self.assertEqual(m['toolchain'],{'blender':'5.2.4 LTS','buildHash':'cd5dc428cce1'})
            for name,info in m['files'].items():self.assertEqual(info,{'sha256':digest(out/name),'bytes':(out/name).stat().st_size})
            for path,sha in m['sources'].items():self.assertEqual(digest(h.source_path(path,sha)),sha)
            for flag in ('humanApproval','anatomicalValidation','physicalDeviceApproval'):self.assertFalse(m[flag])
            with patch.object(sys,'argv',argv),self.assertRaises(FileExistsError):ctx['main']()

    def test_version_hash_fresh_symlink_input_guards_before_native(self):
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)/'fresh';ctx,args,opened,*unused=self.runtime(out)
            for i in [3,5]:
                a=args[:];a[i]='0'*64
                with patch.object(sys,'argv',a),self.assertRaises(ValueError):ctx['main']()
            ctx['bpy'].app.build_hash=b'wrong'
            with patch.object(sys,'argv',args),self.assertRaises(ValueError):ctx['main']()
            ctx['bpy'].app.build_hash=b'cd5dc428cce1';out.symlink_to(Path(t)/'absent')
            with patch.object(sys,'argv',args),self.assertRaises(FileExistsError):ctx['main']()
            self.assertEqual(opened,[])
            for path in ['/etc/passwd','../outside']:
                with self.assertRaises(ValueError):h.checked(path)

    def test_independent_consumer_path_schema_and_real_cache_tuples(self):
        ref=(ROOT/'scripts/character-v2-shoulder-loads-reference.mjs').read_text()
        exporter=FILE.read_text()
        for literal in ('catalog-v2-shoulder-loads-1','kimorel.shoulder-loads/v1'):
            self.assertIn(literal,ref);self.assertIn(literal,exporter)
        for row in h.selection():
            profile=h.c.k.PROFILES[row['id']]
            self.assertEqual(profile.get('clip','rep'),'rep')
            self.assertEqual(profile.get('kind','repetition'),'repetition')
        records=copy.deepcopy(h.records())
        for r in records:r['position']=tuple(r['position'])
        self.assertEqual(h.verify_opened_records(records),h.records())

    def test_export_keywords_match_frozen_pilot_without_implicit_restore(self):
        def keywords(path):
            call=next(n for n in ast.walk(ast.parse(path.read_text())) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='gltf')
            return {k.arg:ast.unparse(k.value) for k in call.keywords}
        expected=keywords(HERE/'build_exercise_pilot.py');expected['filepath']='str(target)';expected['export_animations']='True'
        self.assertEqual(keywords(FILE),expected)
if __name__=='__main__':unittest.main()
