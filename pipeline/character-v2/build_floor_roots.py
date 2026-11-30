"""Fresh floor batch: immutable shoulder body, independently declared root shifts only."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-floor-root-1'


def load(name):
    spec = importlib.util.spec_from_file_location('floor_root_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


f, a = load('floor_roots'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--root-sha', required=True)
    parser.add_argument('--plan-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if (args.source_sha != f.c.digest(Path(__file__)) or args.root_sha != f.c.digest(HERE / 'floor_roots.py')
            or args.plan_sha != f.c.digest(f.PLAN)):
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh floor directory required; no overwrite/retry')
    plan, selected, protected = f.plan(), f.selection(), f.inputs()
    if not selected:
        raise ValueError('No independently feasible floor candidates')
    active = set()
    for proof in (f.BODY / 'native-weight-proof.json', f.s.b.BODY / 'native-weight-proof.json'):
        active.update(tuple(row['position']) for row in json.loads(proof.read_text())['records'])
    OUT.mkdir()
    for name in f.DERIVED:
        shutil.copyfile(f.BODY / name, OUT / name)
    a.c.frames = f.frames
    outputs = {}
    for row in selected:
        id = row['id']
        bpy.ops.wm.open_mainfile(filepath=str(f.BODY / 'source.blend'), use_scripts=False)
        if bpy.data.texts or any(obj.animation_data and obj.animation_data.drivers for obj in bpy.data.objects):
            raise ValueError('Unexpected embedded text or driver')
        mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
        records = p.native_records(mesh, rig)
        for record in records:
            record['active'] = record['active'] or tuple(record['position']) in active
        clip = f.c.k.PROFILES[id].get('clip', 'rep')
        markers = a.action(mesh, rig, id, clip)
        path = OUT / (id + '.glb')
        p.export(path, mesh, rig, markers)
        p.restore_file(path, records)
        outputs[id] = {'sha256': f.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in selected:
        p.render_proof(row['id'])
    f.c.verify_hashes(f.c.ROOT, protected)
    manifest = {'schema': 'kimorel.floor-root/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': f.c.digest(Path(__file__)), 'rootSha256': f.c.digest(HERE / 'floor_roots.py'),
                'planSha256': f.c.digest(f.PLAN), 'contractsSha256': plan['contractsSha256'],
                'qaSourceSha256': plan['qaSourceSha256'], 'profilesSha256': plan['profilesSha256'],
                'inputBody': f.DERIVED, 'contactCorrections': {row['id']: {'rootY': f.root_for(row['id'])} for row in selected},
                'actionSourceSha256': f.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': f.c.digest(HERE / 'catalog_motion.py'),
                'inventory': [row for row in f.c.inventory() if row['id'] in {entry['id'] for entry in plan['results']}],
                'exercises': outputs,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': f.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('FLOOR_ROOT_EXPORTED', len(outputs), 'other floor IDs', 23-len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
