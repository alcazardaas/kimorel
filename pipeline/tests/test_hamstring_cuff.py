"""Pure source preservation plus executed exporter main; native boundaries explicitly doubled."""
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
HERE=Path(__file__).resolve().parents[1]/'character-v2'
HELPER=HERE/'hamstring_cuff.py';EXPORTER=HERE/'build_hamstring_cuff.py';QA=HERE.parents[1]/'scripts/character-v2-hamstring-cuff-qa.mjs'
spec=importlib.util.spec_from_file_location('cuff_test',HELPER);h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
digest=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()


class CuffTests(unittest.TestCase):
    def test_exact_original_source_morph_segments_marker_and_tube(self):
        id=h.IDS[0];old=h.CANONICAL_FRAMES(id);new=h.frames(id);root=h.root_for(id);self.assertEqual(len(new),121)
        for a,b in zip(old,new):
            self.assertEqual(a['morphWeights'],b['morphWeights'])
            for name,j in a['joints'].items():
                self.assertEqual(j['rotation'],b['joints'][name]['rotation'])
                expected=j['position']if name=='root'else h.c.k.add(j['position'],(0.,root,0.))
                self.assertEqual(expected,b['joints'][name]['position'])
        self.assertEqual(h.equipment_frames(id),h.s.equipment_frames(id));self.assertEqual(h.CANONICAL_FRAMES(id),old)
        declaration=h.correction(id);marker=h.c.k.PROFILES[id]['elasticBand']['attachments'][0]['local'];relative=h.c.k.sub(marker,declaration['cuffCenter'])
        self.assertEqual(relative[0],-.085);self.assertLess(abs(relative[1]),.0225);self.assertLess(abs(relative[2]),.115)

    def test_invalid_constructed_center_and_copied_id_refuse(self):
        with self.assertRaises(ValueError):h.correction('band-hip-adduction')
        original=h.plan()
        for field,value in [('cuffDelta',[0.,0.]),('cuffDelta',[float('nan'),0.]),('rootY',0.)]:
            modified=json.loads(json.dumps(original));modified['result']['construction'][field]=value
            with patch.object(h,'plan',return_value=modified),self.assertRaises(ValueError):h.correction(h.IDS[0])

    def test_frozen_two_skin_body_patch_and_tube_constructor_are_reused(self):
        source=EXPORTER.read_text();self.assertIn("load('band_body_weights')",source);self.assertIn('w.restore_body_weights(before, records, [b.name for b in rig.data.bones])',source)
        action=(HERE/'hamstring_cuff_action.py').read_text();self.assertIn("load('band_attachment_action').action(a,helper,mesh,rig,exercise)",action);self.assertNotIn("PROFILES[exercise] =",action)
        def keywords(path):
            call=next(n for n in ast.walk(ast.parse(path.read_text()))if isinstance(n,ast.Call)and isinstance(n.func,ast.Attribute)and n.func.attr=='gltf');return {k.arg:ast.unparse(k.value)for k in call.keywords}
        expected=keywords(HERE/'build_exercise_pilot.py');expected['export_animations']='True';self.assertEqual(keywords(EXPORTER),expected)

    def make_main(self):
        opened=[];exported=[];rendered=[]
        mesh=SimpleNamespace(animation_data=None);rig=SimpleNamespace(animation_data=None,data=SimpleNamespace(bones=[SimpleNamespace(name=str(i))for i in range(50)]))
        class Objects(dict):
            def __iter__(self):return iter(self.values())
        bpy=SimpleNamespace(app=SimpleNamespace(version_string='5.2.4 LTS',build_hash=b'cd5dc428cce1'),data=SimpleNamespace(texts=[],objects=Objects({'connected-deformation-draft':mesh,'character-v2-rig':rig})),ops=SimpleNamespace(wm=SimpleNamespace(open_mainfile=lambda **kw:opened.append(kw))))
        def export(**kwargs):
            self.assertTrue(kwargs['export_animations']);self.assertEqual(kwargs['export_influence_nb'],4);p=Path(kwargs['filepath']);p.write_bytes(b'MOCK_TWO_SKIN_NATIVE_BOUNDARY');exported.append(p.stem)
        bpy.ops.export_scene=SimpleNamespace(gltf=export)
        def render(id):
            rendered.append(id)
            for version in ('v1','v2'):
                for view in ('front','side','quarter'):(pure.OUT/(id+'-'+version+'-'+view+'.png')).write_bytes(b'MOCK_IMAGE')
            (pure.OUT/(id+'-comparison.png')).write_bytes(b'MOCK_IMAGE')
        pure=SimpleNamespace(native_records=lambda *unused:[],select_export=lambda *unused:None,point=lambda x:x,render_proof=render,s=SimpleNamespace(base=SimpleNamespace(OUT=None)))
        weights=SimpleNamespace(restore_body_weights=lambda data,records,names:(data,{'nativeBoundaryDoubled':True,'joints':len(names)}))
        adapter=SimpleNamespace(p=pure)
        def action(a,helper,*unused):self.assertIs(helper,h);self.assertEqual(len(helper.frames(h.IDS[0])),121);return []
        main=next(n for n in ast.parse(EXPORTER.read_text()).body if isinstance(n,ast.FunctionDef)and n.name=='main')
        ctx={'__file__':str(EXPORTER),'HERE':HERE,'argparse':argparse,'json':json,'Path':Path,'shutil':shutil,'sys':sys,'hashlib':hashlib,'bpy':bpy,'s':h,'a':adapter,'w':weights,'p':pure,'load':lambda name:SimpleNamespace(action=action,build_props=lambda *unused:[])}
        exec(compile(ast.Module(body=[main],type_ignores=[]),str(EXPORTER),'exec'),ctx)
        paths={'source':EXPORTER,'helper':HELPER,'action':HERE/'hamstring_cuff_action.py','plan':HERE/'hamstring-cuff-plan.json','weights':HERE/'band_body_weights.py','qa':QA};args=['test','--']+[v for k,p in paths.items()for v in ('--'+k+'-sha',digest(p))]
        installed='/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2/__init__.py'
        return ctx,args,installed,opened,exported,rendered,paths

    def test_full_main_real_helper_manifest_and_native_patch_boundary(self):
        ctx,args,installed,opened,exported,rendered,paths=self.make_main()
        with tempfile.TemporaryDirectory()as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            ctx['OUT']=Path(tmp)/'fresh';ctx['main']();m=json.loads((ctx['OUT']/'manifest.json').read_text())
            self.assertEqual(m['schema'],'kimorel.hamstring-cuff/v1');self.assertEqual(m['selection'],h.selection());self.assertEqual(m['inventory'],h.inventory());self.assertEqual(m['contactCorrections'],{id:h.correction(id)for id in h.IDS});self.assertEqual(exported,list(h.IDS));self.assertEqual(rendered,exported);self.assertEqual(len(m['files']),12);self.assertEqual(m['bodyBytePatches'][h.IDS[0]],{'nativeBoundaryDoubled':True,'joints':50})
            for p,value in m['files'].items():self.assertEqual(value,{'sha256':digest(ctx['OUT']/p),'bytes':(ctx['OUT']/p).stat().st_size})
            for p,value in m['sourceBindings'].items():self.assertEqual(digest(h.c.ROOT/p),value)
            for k,p in paths.items():self.assertEqual(m['sources'][k],digest(p))
            self.assertEqual(opened,[{'filepath':str(h.BODY/'source.blend'),'use_scripts':False}]);self.assertEqual(m['toolchain'],{'blender':'5.2.4 LTS','buildHash':'cd5dc428cce1'})
            for flag in ('humanApproval','anatomicalValidation','physicalDeviceApproval'):self.assertFalse(m[flag])
            with self.assertRaises(FileExistsError):ctx['main']()

    def test_executed_source_version_fresh_symlink_and_installed_exporter_guards(self):
        ctx,args,installed,*unused=self.make_main()
        with tempfile.TemporaryDirectory()as tmp,patch.object(sys,'argv',args),patch.dict(sys.modules,{'io_scene_gltf2':SimpleNamespace(__file__=installed)}):
            out=Path(tmp)/'fresh';ctx['OUT']=out
            for i in range(3,len(args),2):
                previous=args[i];args[i]='wrong'
                with self.assertRaisesRegex(ValueError,'snapshot changed'):ctx['main']()
                self.assertFalse(out.exists());args[i]=previous
            ctx['bpy'].app.build_hash=b'wrong'
            with self.assertRaisesRegex(ValueError,'Wrong approved'):ctx['main']()
            ctx['bpy'].app.build_hash=b'cd5dc428cce1';out.symlink_to(Path(tmp)/'absent')
            with self.assertRaises(FileExistsError):ctx['main']()
            ctx['OUT']=Path(tmp)/'other';read=Path.read_bytes
            def corrupt(path):return b'changed_exporter'if str(path).endswith('io_scene_gltf2/blender/exp/nodes.py')else read(path)
            with patch.object(Path,'read_bytes',corrupt),self.assertRaisesRegex(ValueError,'Pinned exporter source changed'):ctx['main']()
