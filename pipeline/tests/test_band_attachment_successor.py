"""Execute complete exporter main through serialized manifest with real pure helper."""
import argparse
import ast
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
EXPORTER = HERE / 'build_band_attachments_v2.py'
HELPER = HERE / 'band_attachments_v2.py'
QA = HERE.parents[1] / 'scripts/character-v2-band-attachments-qa-v2.mjs'
PLAN = HERE / 'band-attachments-plan-2.json'


def load_helper():
    spec = importlib.util.spec_from_file_location('real_attachment_manifest_helper', HELPER)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    return helper


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class CompleteAttachmentManifest(unittest.TestCase):
    def test_successor_only_forwards_inventory_and_keeps_all_source_frames(self):
        helper = load_helper()
        original_spec = importlib.util.spec_from_file_location('original_attachment_pure', HERE/'band_attachments.py')
        original = importlib.util.module_from_spec(original_spec)
        original_spec.loader.exec_module(original)
        self.assertEqual(helper.inventory(), original.s.inventory())
        self.assertEqual(helper.plan()['results'], original.plan()['results'])
        self.assertEqual(helper.selection(), original.selection())
        for row in helper.selection():
            id = row['id']
            self.assertEqual(helper.frames(id), original.frames(id))
            self.assertEqual(helper.equipment_frames(id), original.equipment_frames(id))
            self.assertEqual(helper.hands(id), original.hands(id))
            self.assertEqual(helper.support_geometry(id), original.support_geometry(id))
        self.assertEqual(helper.grip_basis(), original.grip_basis())
        old = (HERE/'build_band_attachments.py').read_text()
        expected = old.replace("'catalog-v2-band-attachments-1'", "'catalog-v2-band-attachments-2'").replace("load('band_attachments')", "load('band_attachments_v2')").replace("'band_attachments.py'", "'band_attachments_v2.py'").replace("'band-attachments-plan.json'", "'band-attachments-plan-2.json'").replace('scripts/character-v2-band-attachments-qa.mjs','scripts/character-v2-band-attachments-qa-v2.mjs')
        self.assertEqual(EXPORTER.read_text(), expected)

    def test_incomplete_native_attempt_remains_byte_identical_and_unaccepted(self):
        failure = json.loads((HERE/'band-attachment-attempt-1-failure.json').read_text())
        self.assertEqual(failure['exitCode'], 1)
        self.assertIn('inventory', failure['error'])
        self.assertEqual(len(failure['files']), 57)
        old = HERE/'catalog-v2-band-attachments-1'
        self.assertFalse((old/'manifest.json').exists())
        self.assertEqual({p.name for p in old.iterdir()}, set(failure['files']))
        for name, value in failure['files'].items():
            self.assertEqual(digest(old/name), value['sha256'])
            self.assertEqual((old/name).stat().st_size, value['bytes'])
        for path, sha in failure['sources'].items():
            self.assertEqual(digest(HERE.parents[1]/path), sha)

    def test_real_helper_and_complete_main_manifest_ownership(self):
        helper = load_helper()
        rows = helper.selection()
        opened, exported, rendered = [], [], []
        rig = SimpleNamespace(data=SimpleNamespace(bones=[SimpleNamespace(name='root')]), animation_data=None)
        mesh = SimpleNamespace(animation_data=None)
        class Objects(dict):
            def __iter__(self): return iter(self.values())
        objects = Objects({'connected-deformation-draft': mesh, 'character-v2-rig': rig})
        def native_export(**kwargs):
            self.assertEqual(kwargs['export_format'], 'GLB')
            self.assertEqual(kwargs['export_animation_mode'], 'ACTIONS')
            self.assertTrue(kwargs['export_force_sampling'])
            self.assertEqual(kwargs['export_influence_nb'], 4)
            path = Path(kwargs['filepath'])
            path.write_bytes(('MOCK_NATIVE_BOUNDARY:'+path.stem).encode())
            exported.append(path.stem)
        bpy = SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS', build_hash=b'cd5dc428cce1'),
                              data=SimpleNamespace(texts=[], objects=objects),
                              ops=SimpleNamespace(wm=SimpleNamespace(open_mainfile=lambda **kw: opened.append(kw)), export_scene=SimpleNamespace(gltf=native_export)))
        stage = SimpleNamespace(OUT=None)
        def render(id):
            rendered.append(id)
            for version in ('v1','v2'):
                for view in ('front','side','quarter'):
                    (pure.OUT/(id+'-'+version+'-'+view+'.png')).write_bytes(b'MOCK_IMAGE')
            (pure.OUT/(id+'-comparison.png')).write_bytes(b'MOCK_SHEET')
        pure = SimpleNamespace(native_records=lambda *unused: [], select_export=lambda *unused: None,
                               point=lambda value: value, render_proof=render, s=SimpleNamespace(base=stage))
        def loader(name):
            if name == 'band_attachment_action':
                def action(adapter, passed, passed_mesh, passed_rig, id):
                    self.assertIs(passed, helper)
                    self.assertIs(passed_mesh, mesh)
                    self.assertIs(passed_rig, rig)
                    self.assertEqual(passed.frames(id)[0]['joints'], helper.frames(id)[0]['joints'])
                    return []
                return SimpleNamespace(action=action)
            if name == 'rigid_support_props':
                return SimpleNamespace(build_props=lambda rows, convert: [])
            self.fail('Unexpected dynamic native adapter '+name)
        weights = SimpleNamespace(restore_body_weights=lambda data,records,names: (data,{'mockBoundary':True,'restoredVertices':0}))
        main = next(n for n in ast.parse(EXPORTER.read_text()).body if isinstance(n,ast.FunctionDef) and n.name=='main')
        context = {'__file__':str(EXPORTER),'HERE':HERE,'argparse':argparse,'json':json,'Path':Path,
                   'shutil':shutil,'sys':sys,'hashlib':hashlib,'bpy':bpy,'s':helper,
                   'p':pure,'a':SimpleNamespace(p=pure),'w':weights,'load':loader}
        exec(compile(ast.Module(body=[main],type_ignores=[]),str(EXPORTER),'exec'),context)
        paths={'source':EXPORTER,'helper':HELPER,'action':HERE/'band_attachment_action.py','plan':PLAN,'weights':HERE/'band_body_weights.py','qa':QA}
        args=['test','--']+[value for k,path in paths.items() for value in ('--'+k+'-sha',digest(path))]
        installed='/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        with tempfile.TemporaryDirectory() as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';context['OUT']=out
            context['main']()
            manifest=json.loads((out/'manifest.json').read_text())
            inventory={r['id']:r for r in helper.s.inventory()}
            self.assertEqual(len(inventory),13)
            self.assertEqual(manifest['inventory'],list(inventory.values()))
            self.assertEqual(manifest['selection'],rows)
            self.assertEqual({r['id'] for r in rows},set(helper.plan()['selection']))
            self.assertEqual(exported,[r['id'] for r in rows]);self.assertEqual(rendered,exported)
            self.assertEqual(len(opened),6)
            self.assertTrue(all(v=={'filepath':str(helper.BODY/'source.blend'),'use_scripts':False} for v in opened))
            self.assertEqual(manifest['toolchain'],{'blender':'5.2.4 LTS','buildHash':'cd5dc428cce1'})
            self.assertEqual(manifest['sources'],{k:digest(path) for k,path in paths.items()})
            self.assertEqual(set(manifest['exercises']),set(exported));self.assertEqual(set(manifest['bodyBytePatches']),set(exported))
            self.assertEqual(manifest['inputBody'],helper.DERIVED)
            for row in manifest['selection']:
                id=row['id'];self.assertEqual(row,inventory[id]);self.assertEqual(row['clip'],'rep');self.assertEqual(row['kind'],'repetition')
                self.assertEqual(row['sourceSha256'],digest(helper.c.ROOT/row['source']))
                self.assertEqual(row['v1Sha256'],digest(helper.c.ROOT/row['v1File']))
                self.assertEqual(row['profileSha256'],helper.c.canonical_hash(helper.c.k.PROFILES[id]))
                self.assertEqual(manifest['contactCorrections'][id],{'rootY':helper.root_for(id)})
                self.assertEqual(manifest['exercises'][id],{'sha256':digest(out/(id+'.glb')),'bytes':(out/(id+'.glb')).stat().st_size})
                self.assertEqual((out/(id+'.glb')).read_bytes(),(out/(id+'-native-before-patch.glb')).read_bytes())
            self.assertEqual(len(manifest['files']),57)
            self.assertEqual(set(manifest['files']),{p.name for p in out.iterdir()}-{'manifest.json'})
            for name,value in manifest['files'].items():self.assertEqual(value,{'sha256':digest(out/name),'bytes':(out/name).stat().st_size})
            for path,sha in manifest['sourceBindings'].items():self.assertEqual(digest(helper.c.ROOT/path),sha)
            self.assertEqual(pure.OUT,out);self.assertEqual(stage.OUT,out)
            self.assertEqual(manifest['status'],'exported-needs-independent-qa')
            for flag in ('humanApproval','anatomicalValidation','physicalDeviceApproval'):self.assertFalse(manifest[flag])
            with self.assertRaises(FileExistsError):context['main']()


if __name__=='__main__':unittest.main()
