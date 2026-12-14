"""Pure source and executed full manifest contracts; native boundary explicitly doubled."""
import argparse
import ast
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
HELPER = HERE/'hip_thrust.py'
EXPORTER = HERE/'build_hip_thrust.py'
QA = HERE.parents[1]/'scripts/character-v2-hip-thrust-qa.mjs'
PLAN = HERE/'hip-thrust-plan.json'
spec = importlib.util.spec_from_file_location('hip_thrust_test', HELPER)
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class HipThrustTests(unittest.TestCase):
    def test_export_keywords_are_exact_frozen_pilot_invocation_without_implicit_restore(self):
        def keywords(path):
            tree=ast.parse(path.read_text())
            call=next(n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='gltf')
            return {k.arg:ast.unparse(k.value) for k in call.keywords}
        expected=keywords(HERE/'build_exercise_pilot.py')
        expected['export_animations']='True'
        self.assertEqual(keywords(EXPORTER),expected)

    def test_independent_consumer_folder_schema_and_repetition_literals_match_real_entrypoint(self):
        tree = ast.parse(EXPORTER.read_text())
        out = next(n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='OUT' for t in n.targets))
        self.assertEqual(ast.literal_eval(out.value.right),'catalog-v2-hip-thrust-1')
        self.assertIn("'pipeline/character-v2/catalog-v2-hip-thrust-1/'",QA.read_text())
        self.assertIn("assert.equal(m.schema, 'kimorel.hip-thrust/v1')",QA.read_text())
        self.assertIn("'kimorel.hip-thrust/v1'",EXPORTER.read_text())
        self.assertEqual((h.selection()[0]['kind'],h.selection()[0]['clip']),('repetition','rep'))

    def test_uniform_root_preserves_every_original_rotation_morph_and_segment(self):
        root=h.correction('hip-thrust')['rootY']
        old=h.CANONICAL_FRAMES('hip-thrust')
        new=h.frames('hip-thrust')
        equipment=h.equipment_frames('hip-thrust')
        for i,(before,after) in enumerate(zip(old,new)):
            self.assertEqual(before['morphWeights'],after['morphWeights'])
            for name,joint in before['joints'].items():
                self.assertEqual(joint['rotation'],after['joints'][name]['rotation'])
                x,y,z=joint['position']
                self.assertEqual(after['joints'][name]['position'],(x,y+(root if name!='root' else 0),z))
            value=h.c.k.equipment_pose(h.c.legacy.BONES,i/30,'hip-thrust',h.c.legacy.pose)['barbell']
            x,y,z=h.c.k.add(value['translation'],h.c.ROOT_OFFSET)
            self.assertEqual(equipment[i]['translation'],(x,y+root,z))
        self.assertEqual(h.CANONICAL_FRAMES('hip-thrust'),old)
        with self.assertRaises(ValueError):h.correction('barbell-bench-press')

    def test_exact_construction_consumer_rejects_forged_source_bounds_and_samples(self):
        real=h.plan()
        for mutate in (
                lambda p:p['results'][0]['construction'].__setitem__('rootY',0),
                lambda p:p['results'][0]['construction'].__setitem__('samples',120),
                lambda p:p['results'][0]['construction'].__setitem__('feasible',[[float('nan'),0]]),
                lambda p:p['results'][0]['physical'].__setitem__('rootY',0),
                lambda p:p['results'][0].__setitem__('morphReference','post-correction'),
                lambda p:p['results'][0]['physical'].__setitem__('failures',['rejected'])):
            bad=json.loads(json.dumps(real));mutate(bad)
            with patch.object(h,'plan',return_value=bad),self.assertRaises(ValueError):h.correction('hip-thrust')
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'file').write_bytes(b'trusted');(root/'link').symlink_to(root/'file')
            for path in ('../outside','link','absent'):
                with self.assertRaises(ValueError):h.c.checked_file(root,path)

    def make_main(self):
        opened, exported, rendered = [], [], []
        mesh, rig = SimpleNamespace(animation_data=None), SimpleNamespace(animation_data=None)
        class Objects(dict):
            def __iter__(self):return iter(self.values())
        bpy = SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS',build_hash=b'cd5dc428cce1'),
            data=SimpleNamespace(texts=[],objects=Objects({'connected-deformation-draft':mesh,'character-v2-rig':rig})),
            ops=SimpleNamespace(wm=SimpleNamespace(open_mainfile=lambda **kw:opened.append(kw))))
        stage=SimpleNamespace(OUT=None)
        def export(**kwargs):
            self.assertEqual(kwargs['export_format'],'GLB')
            self.assertEqual(kwargs['export_animation_mode'],'ACTIONS')
            self.assertTrue(kwargs['export_animations'])
            self.assertTrue(kwargs['export_force_sampling'])
            self.assertEqual(kwargs['export_influence_nb'],4)
            path=Path(kwargs['filepath']);path.write_bytes(b'MOCK_NATIVE_BOUNDARY');exported.append(path.stem)
        bpy.ops.export_scene=SimpleNamespace(gltf=export)
        def render(id):
            rendered.append(id)
            for version in ('v1','v2'):
                for view in ('front','side','quarter'):(pure.OUT/(id+'-'+version+'-'+view+'.png')).write_bytes(b'MOCK_IMAGE')
            (pure.OUT/(id+'-comparison.png')).write_bytes(b'MOCK_IMAGE')
        pure=SimpleNamespace(native_records=lambda *unused:[],select_export=lambda *unused:None,restore_file=lambda *unused:{'mockBoundary':True},
            point=lambda x:x,render_proof=render,s=SimpleNamespace(base=stage))
        def action(a,helper,mesh,rig,id):
            self.assertIs(helper,h);self.assertEqual(len(helper.frames(id)),121);return []
        adapter=SimpleNamespace(p=pure,c=SimpleNamespace(frames=None),action=action)
        main=next(n for n in ast.parse(EXPORTER.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='main')
        context={'__file__':str(EXPORTER),'HERE':HERE,'argparse':argparse,'json':json,'Path':Path,'shutil':shutil,
            'sys':sys,'hashlib':hashlib,'bpy':bpy,'s':h,'a':adapter,'p':pure,
            'load':lambda name:SimpleNamespace(action=action,build_props=lambda *unused:[])}
        exec(compile(ast.Module(body=[main],type_ignores=[]),str(EXPORTER),'exec'),context)
        paths={'source':EXPORTER,'surface':HELPER,'plan':PLAN,'props':HERE/'shared_load_action.py','qa':QA}
        args=['test','--']+[v for key,path in paths.items() for v in ('--'+key+'-sha',digest(path))]
        installed='/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        return context,args,installed,opened,exported,rendered,paths

    def test_full_main_serializes_real_helper_manifest_and_preserves_input_identity(self):
        context,args,installed,opened,exported,rendered,paths=self.make_main()
        with tempfile.TemporaryDirectory() as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';context['OUT']=out;context['main']()
            m=json.loads((out/'manifest.json').read_text())
            self.assertEqual(m['schema'],'kimorel.hip-thrust/v1')
            self.assertEqual(m['selection'],h.selection());self.assertEqual(m['inventory'],h.selection())
            self.assertEqual(exported,list(h.IDS));self.assertEqual(rendered,exported)
            self.assertEqual(opened,[{'filepath':str(h.BODY/'source.blend'),'use_scripts':False}]*len(h.IDS))
            self.assertEqual(m['contactCorrections'],{id:h.correction(id) for id in h.IDS})
            self.assertEqual(m['inputBody'],h.DERIVED)
            self.assertEqual(m['toolchain'],{'blender':'5.2.4 LTS','buildHash':'cd5dc428cce1'})
            self.assertEqual(len(m['files']),13)
            self.assertEqual(set(m['files']),{p.name for p in out.iterdir()}-{'manifest.json'})
            for name,value in m['files'].items():self.assertEqual(value,{'sha256':digest(out/name),'bytes':(out/name).stat().st_size})
            for path,sha in m['sources'].items():self.assertEqual(digest(h.c.ROOT/path),sha)
            for key,path in paths.items():self.assertEqual(m[key+'Sha256' if key!='surface' else 'surfaceSha256'],digest(path)) if key in ('source','surface','plan','props') else None
            self.assertEqual(m['qaSourceSha256'],digest(QA))
            for row in m['selection']:self.assertEqual(row['profileSha256'],h.c.canonical_hash(h.c.k.PROFILES[row['id']]))
            for flag in ('humanApproval','anatomicalValidation','physicalDeviceApproval'):self.assertFalse(m[flag])
            with self.assertRaises(FileExistsError):context['main']()

    def test_executed_hash_version_fresh_symlink_and_installed_exporter_guards(self):
        context,args,installed,*unused=self.make_main()
        with tempfile.TemporaryDirectory() as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';context['OUT']=out
            for i in range(3,len(args),2):
                original=args[i];args[i]='wrong'
                with self.assertRaisesRegex(ValueError,'snapshot changed|source changed'):context['main']()
                self.assertFalse(out.exists());args[i]=original
            context['bpy'].app.build_hash=b'wrong'
            with self.assertRaisesRegex(ValueError,'Wrong approved'):context['main']()
            context['bpy'].app.build_hash=b'cd5dc428cce1'
            out.symlink_to(Path(tmp)/'absent')
            with self.assertRaises(FileExistsError):context['main']()
            context['OUT']=Path(tmp)/'other'
            real_read=Path.read_bytes
            def corrupt_installed(path):
                return b'changed_exporter' if str(path).endswith('io_scene_gltf2/blender/exp/nodes.py') else real_read(path)
            with patch.object(Path,'read_bytes',corrupt_installed):
                with self.assertRaisesRegex(ValueError,'Pinned exporter source changed'):context['main']()
            with patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=str(Path(tmp)/'wrong'))}):
                with self.assertRaises(FileNotFoundError):context['main']()


if __name__=='__main__':unittest.main()
