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
HELPER = HERE/'child_pose_contact.py'
EXPORTER = HERE/'build_child_pose_contact.py'
QA = HERE.parents[1]/'scripts/character-v2-child-pose-qa.mjs'
PLAN = HERE/'child-pose-plan.json'
spec = importlib.util.spec_from_file_location('child_pose_contact_test', HELPER)
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class ChildPoseContactTests(unittest.TestCase):
    def test_export_keywords_are_exact_frozen_pilot_invocation_without_implicit_restore(self):
        def keywords(path):
            tree=ast.parse(path.read_text())
            call=next(n for n in ast.walk(tree) if isinstance(n,ast.Call) and isinstance(n.func,ast.Attribute) and n.func.attr=='gltf')
            return {k.arg:ast.unparse(k.value) for k in call.keywords}
        expected=keywords(HERE/'build_exercise_pilot.py')
        expected['export_animations']='True'
        self.assertEqual(keywords(EXPORTER),expected)

    def test_independent_consumer_folder_schema_and_hold_literals_match_real_entrypoint(self):
        tree = ast.parse(EXPORTER.read_text())
        out = next(n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='OUT' for t in n.targets))
        self.assertEqual(ast.literal_eval(out.value.right),'catalog-v2-child-pose-1')
        self.assertIn("'pipeline/character-v2/catalog-v2-child-pose-1/'",QA.read_text())
        self.assertIn("assert.equal(m.schema, 'kimorel.child-pose/v1')",QA.read_text())
        self.assertIn("'kimorel.child-pose/v1'",EXPORTER.read_text())
        self.assertEqual((h.selection()[0]['kind'],h.selection()[0]['clip']),('hold','hold'))

    def test_exact_source_hold_only_changes_uniform_root_and_bilateral_foot_rotation(self):
        rows = h.selection()
        self.assertEqual([r['id'] for r in rows], list(h.IDS))
        self.assertEqual((rows[0]['kind'],rows[0]['clip']),('hold','hold'))
        selected = h.correction(h.IDS[0])
        old, new = h.CANONICAL_FRAMES(h.IDS[0]), h.frames(h.IDS[0])
        self.assertEqual(len(new),121)
        self.assertEqual(new[0],new[-1] | {'time':0.0})
        for a,b in zip(old,new):
            self.assertEqual(a['morphWeights'],b['morphWeights'])
            for name in a['joints']:
                before,after=a['joints'][name],b['joints'][name]
                delta=0 if name=='root' else selected['rootY']
                self.assertEqual(after['position'],(before['position'][0],before['position'][1]+delta,before['position'][2]))
                if name not in ('left_foot','right_foot'):
                    self.assertEqual(after['rotation'],before['rotation'])
            for side in ('left','right'):
                for upper,lower in (('thigh','shin'),('shin','foot')):
                    self.assertAlmostEqual(math.dist(a['joints'][side+'_'+upper]['position'],a['joints'][side+'_'+lower]['position']),math.dist(b['joints'][side+'_'+upper]['position'],b['joints'][side+'_'+lower]['position']),places=12)
        self.assertEqual(h.CANONICAL_FRAMES(h.IDS[0]),old)

    def test_invalid_source_plan_refuses_without_fitting(self):
        with self.assertRaises(ValueError):h.correction('half-kneeling-hip-flexor-stretch')
        original = h.plan()
        for field,value in [('footPitch',float('nan')),('footPitch',math.pi),('rootY',0.0),('failures',['bad']),('rootY',float('nan'))]:
            modified = json.loads(json.dumps(original));modified['results'][0][field]=value
            with patch.object(h,'plan',return_value=modified),self.assertRaises(ValueError):h.correction(h.IDS[0])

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
        def action(mesh,rig,id,clip):
            self.assertEqual(clip,'hold');self.assertEqual(adapter.c.frames(id),h.frames(id));return []
        adapter=SimpleNamespace(p=pure,c=SimpleNamespace(frames=None),action=action)
        main=next(n for n in ast.parse(EXPORTER.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='main')
        context={'__file__':str(EXPORTER),'HERE':HERE,'argparse':argparse,'json':json,'Path':Path,'shutil':shutil,
            'sys':sys,'hashlib':hashlib,'bpy':bpy,'s':h,'a':adapter,'p':pure,
            'load':lambda name:SimpleNamespace(build_props=lambda *unused:[])}
        exec(compile(ast.Module(body=[main],type_ignores=[]),str(EXPORTER),'exec'),context)
        paths={'source':EXPORTER,'surface':HELPER,'plan':PLAN,'props':HERE/'rigid_support_props.py','qa':QA}
        args=['test','--']+[v for key,path in paths.items() for v in ('--'+key+'-sha',digest(path))]
        installed='/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        return context,args,installed,opened,exported,rendered,paths

    def test_full_main_serializes_real_helper_manifest_and_preserves_input_identity(self):
        context,args,installed,opened,exported,rendered,paths=self.make_main()
        with tempfile.TemporaryDirectory() as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';context['OUT']=out;context['main']()
            m=json.loads((out/'manifest.json').read_text())
            self.assertEqual(m['schema'],'kimorel.child-pose/v1')
            self.assertEqual(m['selection'],h.selection());self.assertEqual(m['inventory'],h.selection())
            self.assertEqual(exported,list(h.IDS));self.assertEqual(rendered,exported)
            self.assertEqual(opened,[{'filepath':str(h.BODY/'source.blend'),'use_scripts':False}])
            self.assertEqual(m['contactCorrections'],{h.IDS[0]:h.correction(h.IDS[0])})
            self.assertEqual(m['inputBody'],h.DERIVED)
            self.assertEqual(m['toolchain'],{'blender':'5.2.4 LTS','buildHash':'cd5dc428cce1'})
            self.assertEqual(len(m['files']),13)
            self.assertEqual(set(m['files']),{p.name for p in out.iterdir()}-{'manifest.json'})
            for name,value in m['files'].items():self.assertEqual(value,{'sha256':digest(out/name),'bytes':(out/name).stat().st_size})
            for path,sha in m['sources'].items():self.assertEqual(digest(h.c.ROOT/path),sha)
            for key,path in paths.items():self.assertEqual(m[key+'Sha256' if key!='surface' else 'surfaceSha256'],digest(path)) if key in ('source','surface','plan','props') else None
            self.assertEqual(m['qaSourceSha256'],digest(QA))
            self.assertEqual(m['selection'][0]['profileSha256'],h.c.canonical_hash(h.c.k.PROFILES[h.IDS[0]]))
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
