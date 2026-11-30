"""Fresh six-standing export using unchanged shoulder body and canonical motions."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-basic-standing-1'


def load(name):
    spec = importlib.util.spec_from_file_location('basic_surface_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, a = load('basic_surfaces'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--surface-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source_sha != s.c.digest(Path(__file__)) or args.surface_sha != s.c.digest(HERE / 'basic_surfaces.py'):
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh standing directory required; no overwrite/retry')
    protected, rows = s.inputs(), s.selection()
    active = set()
    for proof in (s.BODY / 'native-weight-proof.json', s.b.BODY / 'native-weight-proof.json'):
        active.update(tuple(row['position']) for row in json.loads(proof.read_text())['records'])
    OUT.mkdir()
    for name in s.DERIVED:
        shutil.copyfile(s.BODY / name, OUT / name)
    outputs = {}
    for row in rows:
        bpy.ops.wm.open_mainfile(filepath=str(s.BODY / 'source.blend'), use_scripts=False)
        if bpy.data.texts or any(obj.animation_data and obj.animation_data.drivers for obj in bpy.data.objects):
            raise ValueError('Unexpected embedded text or driver')
        mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
        records = p.native_records(mesh, rig)
        for record in records:
            record['active'] = record['active'] or tuple(record['position']) in active
        markers = a.action(mesh, rig, row['id'], row['clip'])
        path = OUT / (row['id'] + '.glb')
        p.export(path, mesh, rig, markers)
        p.restore_file(path, records)
        outputs[row['id']] = {'sha256': s.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in rows:
        p.render_proof(row['id'])
    s.c.verify_hashes(s.c.ROOT, protected)
    manifest = {'schema': 'kimorel.basic-standing/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': s.c.digest(Path(__file__)), 'surfaceSha256': s.c.digest(HERE / 'basic_surfaces.py'),
                'inputBody': s.DERIVED, 'contactCorrections': {},
                'actionSourceSha256': s.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': s.c.digest(HERE / 'catalog_motion.py'),
                'profilesSha256': s.c.digest(s.c.ROOT / 'pipeline/character/motion-profiles.json'),
                'inventory': s.inventory(), 'selection': rows, 'exercises': outputs,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': s.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('BASIC_STANDING_EXPORTED', len(outputs), 'remaining basic IDs', 29-len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
