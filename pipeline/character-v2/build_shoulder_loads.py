"""Fresh two-ID animation exports from the proved shoulder cache; parent-owned native job."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy
HERE=Path(__file__).resolve().parent
OUT=HERE/'catalog-v2-shoulder-loads-1'

def load(name):
    spec=importlib.util.spec_from_file_location('shoulder_load_export_'+name,HERE/(name+'.py'))
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value)
    return value
s,a=load('shoulder_loads'),load('build_catalog')
p=a.p

def main():
    parser=argparse.ArgumentParser()
    for name in ('source','bindings'):parser.add_argument('--'+name+'-sha',required=True)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    path=HERE/'shoulder-load-bindings.json'
    if s.c.digest(Path(__file__))!=args.source_sha or s.c.digest(path)!=args.bindings_sha:
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string!='5.2.4 LTS' or bpy.app.build_hash.decode()!='cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    binding=json.loads(path.read_text())
    if binding['schema']!='kimorel.shoulder-load-bindings/v1' or binding['ids']!=list(s.IDS):
        raise ValueError('Wrong bounded export binding')
    s.verify_hashes(binding['sources'])
    if OUT.exists() or OUT.is_symlink():raise FileExistsError('Fresh directory required; no overwrite/retry')
    protected,rows=s.inputs(),s.selection()
    OUT.mkdir()
    for name in s.DERIVED:shutil.copyfile(s.BODY/name,OUT/name)
    outputs={}
    for row in rows:
        bpy.ops.wm.open_mainfile(filepath=str(s.BODY/'source.blend'),use_scripts=False)
        if bpy.data.texts or any(o.animation_data and o.animation_data.drivers for o in bpy.data.objects):
            raise ValueError('Unexpected embedded script/driver')
        mesh,rig=bpy.data.objects['connected-deformation-draft'],bpy.data.objects['character-v2-rig']
        records=s.verify_opened_records(p.native_records(mesh,rig))
        kind='shared_load_action' if row['id']=='barbell-overhead-press' else 'standing_load_action'
        props=load(kind).action(a,s,mesh,rig,row['id'])
        props+=load('rigid_support_props').build_props(s.support_geometry(row['id']),p.point)
        target=OUT/(row['id']+'.glb')
        p.select_export(mesh,rig,props)
        bpy.ops.export_scene.gltf(
            filepath=str(target),export_format='GLB',use_selection=True,
            export_yup=True,export_skins=True,export_animations=True,
            export_animation_mode='ACTIONS',export_force_sampling=True,
            export_influence_nb=4,export_extras=True,export_morph=True,
            export_morph_normal=True,export_frame_range=True,
            export_copyright='Original experimental exercise retarget; CC0-1.0; needs-review')
        (OUT/(row['id']+'-prepatch.glb')).write_bytes(target.read_bytes())
        restoration=p.restore_file(target,records)
        (OUT/(row['id']+'-native-weights.json')).write_text(json.dumps(restoration,indent=2)+'\n')
        outputs[row['id']]={'sha256':s.c.digest(target),'bytes':target.stat().st_size}
    p.OUT,p.s.base.OUT=OUT,OUT
    for row in rows:p.render_proof(row['id'])
    s.verify_hashes(protected);s.verify_hashes(binding['sources'])
    manifest={'schema':'kimorel.shoulder-loads/v1','status':'exported-needs-independent-qa',
        'humanApproval':False,'anatomicalValidation':False,'physicalDeviceApproval':False,
        'sources':binding['sources'],'bindingsSha256':args.bindings_sha,'sourceSha256':args.source_sha,
        'inputBody':s.DERIVED,'contactCorrections':{r['id']:{'rootY':0} for r in rows},
        'inventory':rows,'selection':rows,'exercises':outputs,
        'toolchain':{'blender':bpy.app.version_string,'buildHash':bpy.app.build_hash.decode()},
        'files':{f.name:{'sha256':s.c.digest(f),'bytes':f.stat().st_size} for f in sorted(OUT.iterdir()) if f.is_file()}}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('SHOULDER_LOADS_EXPORTED',len(outputs),'pending independent QA')
if __name__=='__main__':main()
