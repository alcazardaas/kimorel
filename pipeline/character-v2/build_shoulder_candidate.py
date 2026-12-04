"""One fresh neutral candidate cache; no animation export or asset promotion."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import sys

import bpy

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent.parent
OUT=HERE/'shoulder-candidate-native-1'


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(name):
    spec=importlib.util.spec_from_file_location('shoulder_native_'+name,HERE/(name+'.py'))
    value=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def checked(path):
    parts=Path(path).parts
    if not parts or Path(path).is_absolute() or any(p in ('.','..') for p in parts):
        raise ValueError('Unsafe input path')
    target=ROOT
    for part in parts:
        target=target/part
        if target.is_symlink():
            raise ValueError('Symlink input')
    if not target.is_file():
        raise ValueError('Missing source-ready input')
    return target


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source-sha',required=True)
    parser.add_argument('--bindings-sha',required=True)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    binding=HERE/'shoulder-candidate-1/native-bindings.json'
    if digest(Path(__file__))!=args.source_sha or digest(binding)!=args.bindings_sha:
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string!='5.2.4 LTS' or bpy.app.build_hash.decode()!='cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    spec=json.loads(binding.read_text())
    if spec['schema']!='kimorel.shoulder-candidate-native-bindings/v1' or spec['candidateCount']!=1:
        raise ValueError('Wrong candidate identity')
    for path,sha in spec['sources'].items():
        if digest(checked(path))!=sha:
            raise ValueError('Frozen native input changed: '+path)
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh isolated candidate directory required; no overwrite/retry')
    selection=json.loads(checked('pipeline/character-v2/shoulder-candidate-1/selection.json').read_text())
    if selection['strengths']!=spec['strengths'] or selection['candidateCount']!=1:
        raise ValueError('Sole candidate selection changed')
    phase=json.loads(checked(spec['physicalReport']).read_text())
    if phase['status']!='all72-phase-physical-pass-pending-case-results-separated-no-native':
        raise ValueError('Complete candidate physical proof required')
    actual=[r for r in phase['results'] if r['family']!='pending-original-source-virtual']
    if {r['id'] for r in actual}!=set(spec['expectedActualIds']) or len(actual)!=72 or any(r['failures'] or r['candidate']['frames']!=121 for r in actual):
        raise ValueError('Actual72 physical proof incomplete')
    a=load('build_catalog')
    model=load('shoulder_regions')
    p=a.p
    bpy.ops.wm.open_mainfile(filepath=str(checked('pipeline/character-v2/catalog-v2-basic-repair-1/source.blend')),use_scripts=False)
    if bpy.data.texts or any(o.animation_data and o.animation_data.drivers for o in bpy.data.objects):
        raise ValueError('Unexpected embedded script/driver')
    mesh,rig=bpy.data.objects['connected-deformation-draft'],bpy.data.objects['character-v2-rig']
    before=p.native_records(mesh,rig)
    if len(before)!=26545:
        raise ValueError('Native source vertex count changed')
    lookup={tuple(r['position']):r['weights'] for r in json.loads(checked('pipeline/character-v2/exercise-pilot/native-weight-proof.json').read_text())['records']}
    changed=[]
    geometry=[tuple(v.co) for v in mesh.data.vertices]
    topology=[tuple(f.vertices) for f in mesh.data.polygons]
    for i,record in enumerate(before):
        original=lookup[tuple(record['position'])]
        field=model.coefficients(record['position'],original)
        if not(field['torso']>0 or field['arm']>0):
            continue
        values=model.derive(record['position'],original,*selection['strengths'])
        if set(values)!=set(record['weights']):
            raise ValueError('Candidate introduced native slots')
        for name,weight in values.items():
            mesh.vertex_groups[name].add([i],weight,'REPLACE')
        changed.append(i)
    p.clear_animation(mesh,rig)
    records=p.native_records(mesh,rig)
    groin={tuple(r['position']) for r in json.loads(checked('pipeline/character-v2/catalog-v2-groin-1/native-weight-proof.json').read_text())['records']}
    changed_set=set(changed)
    for i,record in enumerate(records):
        record['active']=record['active'] or tuple(record['position']) in groin or i in changed_set
        if i not in changed_set and record['weights']!=before[i]['weights']:
            raise ValueError('Exterior native groups changed')
        if set(record['weights'])!=set(before[i]['weights']) or any(w<=0 for w in record['weights'].values()):
            raise ValueError('Native positive semantic slot lost')
    if geometry!=[tuple(v.co) for v in mesh.data.vertices] or topology!=[tuple(f.vertices) for f in mesh.data.polygons]:
        raise ValueError('Native geometry/topology changed')
    OUT.mkdir()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'source.blend'))
    proof={'schema':'kimorel.shoulder-candidate-native/v1','sourceBlendSha256':digest(OUT/'source.blend'),
           'selectionSha256':digest(checked('pipeline/character-v2/shoulder-candidate-1/selection.json')),
           'changedNativeVertices':changed,'records':records,
           'beforeNativeRecords':before,'humanApproval':False,'anatomicalValidation':False}
    (OUT/'native-weight-proof.json').write_text(json.dumps(proof,separators=(',',':'),sort_keys=True)+'\n')
    p.export(OUT/'character.glb',mesh,rig,animated=False)
    (OUT/'neutral-prepatch.glb').write_bytes((OUT/'character.glb').read_bytes())
    patch=p.restore_file(OUT/'character.glb',records)
    for path,sha in spec['sources'].items():
        if digest(checked(path))!=sha:
            raise ValueError('Protected input changed during candidate job')
    manifest={'schema':'kimorel.shoulder-candidate-native/v1','status':'neutral-exported-needs-independent-actual-proof',
              'humanApproval':False,'anatomicalValidation':False,'physicalDeviceApproval':False,
              'sourceSha256':digest(Path(__file__)),'bindingsSha256':digest(binding),'sources':spec['sources'],
              'candidateCount':1,'exercises':{},'weightsRestoration':patch,
              'toolchain':{'blender':bpy.app.version_string,'buildHash':bpy.app.build_hash.decode()},
              'files':{f.name:{'sha256':digest(f),'bytes':f.stat().st_size} for f in sorted(OUT.iterdir()) if f.is_file()}}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('SHOULDER_CANDIDATE_NEUTRAL_EXPORTED pending actual proof; no migrated exercise')


if __name__=='__main__':
    main()
