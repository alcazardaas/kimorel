"""Fresh preflight-supported fixed frames and rolling wheel."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-final-supports-1'


def load(name):
    spec = importlib.util.spec_from_file_location('basic_surface_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, a = load('final_support'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--surface-sha', required=True)
    parser.add_argument('--plan-sha', required=True)
    parser.add_argument('--props-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source_sha != s.c.digest(Path(__file__)) or args.surface_sha != s.c.digest(HERE / 'final_support.py'):
        raise ValueError('Source-ready snapshot changed')
    if args.plan_sha != s.c.digest(HERE / 'final-support-plan.json') or args.props_sha != s.c.digest(HERE / 'final_support_action.py'):
        raise ValueError('Support preflight/rigid adapter snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh standing directory required; no overwrite/retry')
    protected, rows = s.inputs(), s.selection()
    active = s.active_positions()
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
        props = load('final_support_action').action(a, s, mesh, rig, row['id'])
        props += load('rigid_support_props').build_props(s.support_geometry(row['id']), p.point)
        path = OUT / (row['id'] + '.glb')
        p.export(path, mesh, rig, props)
        p.restore_file(path, records)
        outputs[row['id']] = {'sha256': s.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in rows:
        p.render_proof(row['id'])
    s.c.verify_hashes(s.c.ROOT, protected)
    manifest = {'schema': 'kimorel.final-supports/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': s.c.digest(Path(__file__)), 'surfaceSha256': s.c.digest(HERE / 'final_support.py'),
                'inputBody': s.DERIVED, 'contactCorrections': {row['id']: {'rootY': s.root_for(row['id'])} for row in rows},
                'planSha256': args.plan_sha, 'propsSha256': args.props_sha,
                'qaSourceSha256': s.c.digest(s.c.ROOT / 'scripts/character-v2-final-supports-qa.mjs'),
                'actionSourceSha256': s.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': s.c.digest(HERE / 'catalog_motion.py'),
                'profilesSha256': s.c.digest(s.c.ROOT / 'pipeline/character/motion-profiles.json'),
                'inventory': rows, 'selection': rows, 'exercises': outputs,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': s.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('FINAL_SUPPORT_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
