"""Fresh shoulder-centred dumbbell stance exports with exact original pilot grip."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-load-stance-1'


def load(name):
    spec = importlib.util.spec_from_file_location('basic_surface_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, a = load('load_stance'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--surface-sha', required=True)
    parser.add_argument('--plan-sha', required=True)
    parser.add_argument('--props-sha', required=True)
    parser.add_argument('--qa-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source_sha != s.c.digest(Path(__file__)) or args.surface_sha != s.c.digest(HERE / 'load_stance.py'):
        raise ValueError('Source-ready snapshot changed')
    if args.plan_sha != s.c.digest(HERE / 'load-stance-plan-3.json') or args.props_sha != s.c.digest(HERE / 'standing_load_action.py'):
        raise ValueError('Support preflight/rigid adapter snapshot changed')
    if args.qa_sha != s.c.digest(s.c.ROOT / 'scripts/character-v2-load-stance-qa.mjs'):
        raise ValueError('Independent QA source changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh load-stance directory required; no overwrite/retry')
    protected, rows = s.inputs(), s.selection()
    source_bindings = dict(s.s.plan()['sources'])
    source_bindings.update(s.plan()['sources'])
    for path in (Path(__file__), HERE / 'load_stance.py', HERE / 'load-stance-plan-3.json',
                 s.c.ROOT / 'scripts/character-v2-load-stance-qa.mjs'):
        source_bindings[path.relative_to(s.c.ROOT).as_posix()] = s.c.digest(path)
    for relative in ('scripts/character-v2-load-stance-core-qa.mjs', 'scripts/character-v2-standing-loads-physical-qa.mjs',
                     'pipeline/character-v2/standing_load_action.py', 'pipeline/character-v2/build_catalog.py',
                     'pipeline/character-v2/catalog_motion.py'):
        source_bindings[relative] = s.c.digest(s.c.ROOT / relative)
    active = s.active_positions()
    s.c.frames = s.frames
    a.c.frames = s.frames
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
        props = load('standing_load_action').action(a, s, mesh, rig, row['id'])
        path = OUT / (row['id'] + '.glb')
        p.export(path, mesh, rig, props)
        (OUT / (row['id'] + '-prepatch.glb')).write_bytes(path.read_bytes())
        restoration = p.restore_file(path, records)
        (OUT / (row['id'] + '-native-weights.json')).write_text(json.dumps(restoration, indent=2) + '\n')
        outputs[row['id']] = {'sha256': s.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in rows:
        p.render_proof(row['id'])
    s.c.verify_hashes(s.c.ROOT, protected)
    s.c.verify_hashes(s.c.ROOT, source_bindings)
    manifest = {'schema': 'kimorel.load-stance/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': s.c.digest(Path(__file__)), 'surfaceSha256': s.c.digest(HERE / 'load_stance.py'),
                'sources': source_bindings, 'inputBody': s.DERIVED, 'contactCorrections': {r['id']: {'outwardWorldZRadians': s.correction(r['id']), 'originalWorldHandOrientation': True, 'originalMorphEnvelopes': True} for r in rows},
                'planSha256': args.plan_sha, 'propsSha256': args.props_sha,
                'qaSourceSha256': s.c.digest(s.c.ROOT / 'scripts/character-v2-load-stance-qa.mjs'),
                'actionSourceSha256': s.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': s.c.digest(HERE / 'catalog_motion.py'),
                'profilesSha256': s.c.digest(s.c.ROOT / 'pipeline/character/motion-profiles.json'),
                'inventory': rows, 'selection': rows, 'exercises': outputs,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': s.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('LOAD_STANCE_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
