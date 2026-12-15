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
HELPER = HERE/'floor_press.py'
EXPORTER = HERE/'build_floor_press.py'
QA = HERE.parents[1]/'scripts/character-v2-floor-press-qa.mjs'
PLAN = HERE/'floor-press-plan.json'
spec = importlib.util.spec_from_file_location('floor_press_test', HELPER)
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class FloorPressTests(unittest.TestCase):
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
        self.assertEqual(ast.literal_eval(out.value.right),'catalog-v2-floor-press-1')
        self.assertIn("'pipeline/character-v2/catalog-v2-floor-press-1/'",QA.read_text())
        self.assertIn("assert.equal(m.schema, 'kimorel.floor-press/v1')",QA.read_text())
        self.assertIn("'kimorel.floor-press/v1'",EXPORTER.read_text())
        self.assertEqual((h.selection()[0]['kind'],h.selection()[0]['clip']),('repetition','rep'))

    def test_original_morphs_and_all_segment_lengths_are_preserved(self):
        old=h.CANONICAL_FRAMES(h.IDS[0]);new=h.frames(h.IDS[0]);bones=h.c.k.enhanced_bones(h.c.legacy.BONES)
        for before,after in zip(old,new):
            self.assertEqual(before['morphWeights'],after['morphWeights'])
            for i,b in enumerate(bones):
                name=b[0]
                if name not in before['joints']:continue
                if name not in ('spine','neck','left_upper_arm','left_forearm','right_upper_arm','right_forearm'):self.assertEqual(before['joints'][name]['rotation'],after['joints'][name]['rotation'])
                if b[1] is not None and b[1]>=0 and name!='pelvis':
                    ancestor=b[1]
                    while ancestor is not None and ancestor>=0 and bones[ancestor][0] not in before['joints']:ancestor=bones[ancestor][1]
                    if ancestor is None or ancestor<0:continue
                    parent=bones[ancestor][0]
                    self.assertAlmostEqual(math.dist(before['joints'][name]['position'],before['joints'][parent]['position']),math.dist(after['joints'][name]['position'],after['joints'][parent]['position']),places=12)
        self.assertEqual(h.CANONICAL_FRAMES(h.IDS[0]),old)
        with self.assertRaises(ValueError):h.correction('hip-thrust')

    def test_exact_construction_consumer_refuses_forged_angles_or_samples(self):
        real=h.plan()
        for mutate in (
                lambda p:p['results'][0].__setitem__('spineX',float('nan')),
                lambda p:p['results'][0].__setitem__('rootY',0),
                lambda p:p['results'][0].__setitem__('neckX',.1),
                lambda p:p['results'][0]['armPlane'].__setitem__('left',0),
                lambda p:p['results'][0]['arms'].__setitem__('reserveMeters',.001),
                lambda p:p['results'][0]['arms'].__setitem__('phases',[]),
                lambda p:p['results'][0].__setitem__('morphReference','post-placement'),
                lambda p:p['results'][0]['physical'].__setitem__('failures',['rejected'])):
            bad=json.loads(json.dumps(real));mutate(bad)
            with patch.object(h,'plan',return_value=bad),self.assertRaises(ValueError):h.correction(h.IDS[0])

    def test_action_uses_corrected_frames_and_exact_original_grip_geometry(self):
        source=(HERE/'floor_press_action.py').read_text()
        original=(HERE/'standing_load_action.py').read_text()
        expected=original.replace('"""Original dumbbell geometry, independent root loads and exact pilot digit bases."""', '"""Floor press: unchanged dumbbells, original grip offsets and declared helper frames."""').replace('enumerate(c.frames(exercise))','enumerate(helper.frames(exercise))')
        self.assertEqual(source,expected)
        self.assertIn('c.legacy.dumbbell_geometry()',source)
        self.assertIn("(.02 if side == 'left' else -.02, -.055, .005)",source)

    def test_real_plan_consumer_rejects_schema_selection_body_hash_and_unsafe_source_paths(self):
        value=h.plan();real_read=Path.read_text
        mutations=(lambda x:x.__setitem__('schema','wrong'),lambda x:x.__setitem__('selection',[]),
                   lambda x:x.__setitem__('bodySha256','wrong'),
                   lambda x:x['sources'].__setitem__(next(iter(x['sources'])),'wrong'),
                   lambda x:x['sources'].__setitem__('../escape','0'*64))
        for mutate in mutations:
            bad=json.loads(json.dumps(value));mutate(bad)
            with patch.object(Path,'read_text',lambda path,*a,**kw:json.dumps(bad) if path==PLAN else real_read(path,*a,**kw)):
                with self.assertRaises((ValueError,AssertionError)):h.plan()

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
        paths={'source':EXPORTER,'surface':HELPER,'plan':PLAN,'props':HERE/'floor_press_action.py','qa':QA}
        args=['test','--']+[v for key,path in paths.items() for v in ('--'+key+'-sha',digest(path))]
        installed='/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        return context,args,installed,opened,exported,rendered,paths

    def test_full_main_serializes_real_helper_manifest_and_preserves_input_identity(self):
        context,args,installed,opened,exported,rendered,paths=self.make_main()
        with tempfile.TemporaryDirectory() as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';context['OUT']=out;context['main']()
            m=json.loads((out/'manifest.json').read_text())
            self.assertEqual(m['schema'],'kimorel.floor-press/v1')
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
            context['bpy'].app.version_string='5.3.0'
            with self.assertRaisesRegex(ValueError,'Wrong approved'):context['main']()
            context['bpy'].app.version_string='5.2.4 LTS'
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
