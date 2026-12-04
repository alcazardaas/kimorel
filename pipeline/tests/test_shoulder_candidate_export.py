"""Pure executed orchestration test; native calls are doubled, never Blender proof."""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[2]
FILE=ROOT/'pipeline/character-v2/build_shoulder_candidate.py'
BINDING=ROOT/'pipeline/character-v2/shoulder-candidate-1/native-bindings.json'


def module(path):
    s=importlib.util.spec_from_file_location('candidate_test_'+path.stem,path)
    m=importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


class ExportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data=subprocess.run(['node','--input-type=module','-e',"import{readFile}from'node:fs/promises';import{bodyRaw}from'./scripts/character-v2-shoulder-regions-feasibility.mjs';console.log(JSON.stringify(bodyRaw(await readFile('pipeline/character-v2/catalog-v2-basic-repair-1/character.glb'))))"],cwd=ROOT,text=True,capture_output=True,check=True)
        raw=json.loads(data.stdout)
        lookup={tuple(p):w for p,w in zip(raw['positions'],raw['weights'])}
        original=json.loads((ROOT/'pipeline/character-v2/exercise-pilot/native-weight-proof.json').read_text())['records']
        cls.records=[{'position':r['position'],'weights':lookup[tuple(r['position'])], 'active':r['active']} for r in original]
        if len(cls.records)!=26545:
            raise AssertionError('Expected source vertex count')

    def runtime(self,out):
        records=copy.deepcopy(self.records)
        class Group:
            def __init__(self,name):
                self.name=name
            def add(self,ids,weight,mode):
                if mode!='REPLACE':
                    raise AssertionError(mode)
                for i in ids:
                    records[i]['weights'][self.name]=struct.unpack('<f',struct.pack('<f',weight))[0]
        names={n for r in records for n in r['weights']}
        mesh=types.SimpleNamespace(animation_data=None,vertex_groups={n:Group(n) for n in names},data=types.SimpleNamespace(vertices=[types.SimpleNamespace(co=tuple(r['position'])) for r in records],polygons=[]))
        calls=[]
        def open_mainfile(**kwargs):
            self.assertFalse(kwargs['use_scripts'])
            calls.append(('open',kwargs['filepath']))
        def save_as_mainfile(filepath):
            Path(filepath).write_bytes(b'native-boundary-double-not-real-blend')
            calls.append(('save',filepath))
        class Objects(dict):
            def __iter__(self):
                return iter(self.values())
        bpy=types.SimpleNamespace(app=types.SimpleNamespace(version_string='5.2.4 LTS',build_hash=b'cd5dc428cce1'),ops=types.SimpleNamespace(wm=types.SimpleNamespace(open_mainfile=open_mainfile,save_as_mainfile=save_as_mainfile)),data=types.SimpleNamespace(texts=[],objects=Objects({'connected-deformation-draft':mesh,'character-v2-rig':types.SimpleNamespace(animation_data=None)})))
        def export(path,*args,**kwargs):
            self.assertFalse(kwargs['animated'])
            path.write_bytes(b'fake-export-native-boundary-not-glb-proof')
            calls.append(('export',str(path)))
        p=types.SimpleNamespace(native_records=lambda *args:copy.deepcopy(records),clear_animation=lambda *args:calls.append(('clear',)),export=export,restore_file=lambda path,records:{'restoredVertices':sum(r['active'] for r in records),'nativeBoundaryDoubled':True})
        with patch.dict(sys.modules,{'bpy':bpy}):
            m=module(FILE)
        m.OUT=out
        model=module(ROOT/'pipeline/character-v2/shoulder_regions.py')
        m.load=lambda name:types.SimpleNamespace(p=p) if name=='build_catalog' else model
        return m,bpy,calls

    def args(self,m,source=None,binding=None):
        return ['blender','--','--source-sha',source or m.digest(FILE),'--bindings-sha',binding or m.digest(BINDING)]

    def test_complete_real_helper_model_manifest_path(self):
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)/'fresh';m,bpy,calls=self.runtime(out)
            with patch.object(sys,'argv',self.args(m)),contextlib.redirect_stdout(io.StringIO()):
                m.main()
            manifest=json.loads((out/'manifest.json').read_text())
            self.assertEqual(manifest['candidateCount'],1)
            self.assertEqual(manifest['exercises'],{})
            self.assertEqual(manifest['status'],'neutral-exported-needs-independent-actual-proof')
            self.assertFalse(manifest['humanApproval'])
            self.assertEqual(len(manifest['files']),4)
            self.assertEqual(len([c for c in calls if c[0]=='export']),1)
            for name,info in manifest['files'].items():
                b=(out/name).read_bytes()
                self.assertEqual(info,{'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)})
            proof=json.loads((out/'native-weight-proof.json').read_text())
            self.assertEqual(len(proof['records']),26545)
            changed=set(proof['changedNativeVertices'])
            self.assertGreater(len(changed),0)
            for i,(before,after) in enumerate(zip(proof['beforeNativeRecords'],proof['records'])):
                self.assertEqual(set(before['weights']),set(after['weights']))
                self.assertTrue(all(w>0 for w in after['weights'].values()))
                if i not in changed:
                    self.assertEqual(before['weights'],after['weights'])
            with patch.object(sys,'argv',self.args(m)):
                with self.assertRaises(FileExistsError):m.main()

    def test_wrong_version_and_hash_refuse_before_native_calls(self):
        with tempfile.TemporaryDirectory() as t:
            m,bpy,calls=self.runtime(Path(t)/'fresh')
            for argv in [self.args(m,source='0'*64),self.args(m,binding='0'*64)]:
                with patch.object(sys,'argv',argv):
                    with self.assertRaises(ValueError):m.main()
            bpy.app.build_hash=b'wrong'
            with patch.object(sys,'argv',self.args(m)):
                with self.assertRaises(ValueError):m.main()
            self.assertEqual(calls,[])

    def test_symlink_output_and_unsafe_input_refuse(self):
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)/'fresh';out.symlink_to(Path(t)/'missing')
            m,bpy,calls=self.runtime(out)
            with patch.object(sys,'argv',self.args(m)):
                with self.assertRaises(FileExistsError):m.main()
            for path in ['/etc/passwd','../outside']:
                with self.assertRaises(ValueError):m.checked(path)
            self.assertEqual(calls,[])
