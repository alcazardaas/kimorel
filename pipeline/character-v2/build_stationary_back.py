"""Shared stationary-back exports; immutable body and original morph envelopes."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import hashlib
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-stationary-back-1'


def load(name):
    spec = importlib.util.spec_from_file_location('basic_surface_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, a = load('stationary_back'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--surface-sha', required=True)
    parser.add_argument('--plan-sha', required=True)
    parser.add_argument('--props-sha', required=True)
    parser.add_argument('--qa-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source_sha != s.c.digest(Path(__file__)) or args.surface_sha != s.c.digest(HERE / 'stationary_back.py'):
        raise ValueError('Source-ready snapshot changed')
    if args.plan_sha != s.c.digest(HERE / 'stationary-back-plan.json') or args.props_sha != s.c.digest(HERE / 'rigid_support_props.py'):
        raise ValueError('Support preflight/rigid adapter snapshot changed')
    if args.qa_sha != s.c.digest(s.c.ROOT / 'scripts/character-v2-stationary-back-qa.mjs'):
        raise ValueError('Independent QA source changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh standing directory required; no overwrite/retry')
    exporter_sources = {
        'blender/exp/nodes.py': '4ee23688b86f3250057b305fe9397755e6be1dcb4dd99c7ecc39e879a3f9cbcb',
        'blender/exp/primitive_extract.py': 'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
        'io/com/constants.py': '199e6ef99c863b8bc0027c71a85a0e114cb798b2b006a8e1f0ade3edb24e7e13',
    }
    import io_scene_gltf2
    exporter_root = Path(io_scene_gltf2.__file__).resolve().parent
    for relative, expected in exporter_sources.items():
        if hashlib.sha256((exporter_root / relative).read_bytes()).hexdigest() != expected:
            raise ValueError('Pinned exporter source changed: ' + relative)
    protected, rows = s.inputs(), s.selection()
    sources = dict(s.plan()['sources'])
    for path in (Path(__file__), HERE / 'stationary_back.py', HERE / 'stationary-back-plan.json', s.c.ROOT / 'scripts/character-v2-stationary-back-qa.mjs'):
        sources[path.relative_to(s.c.ROOT).as_posix()] = s.c.digest(path)
    active = s.active_positions()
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
        markers = a.action(mesh, rig, row['id'], row['clip'])
        props = []  # These stationary-back exercises have no physical props; preserve source-only topology.
        path = OUT / (row['id'] + '.glb')
        # Exactly the frozen pilot exporter invocation, without its implicit restore.
        # Capture original native bytes BEFORE the one explicit lossless body patch.
        p.select_export(mesh, rig, [*markers, *props])
        bpy.ops.export_scene.gltf(
            filepath=str(path), export_format='GLB', use_selection=True,
            export_yup=True, export_skins=True, export_animations=True,
            export_animation_mode='ACTIONS', export_force_sampling=True,
            export_influence_nb=4, export_extras=True, export_morph=True,
            export_morph_normal=True, export_frame_range=True,
            export_copyright='Original experimental exercise retarget; CC0-1.0; needs-review')
        (OUT / (row['id'] + '-prepatch.glb')).write_bytes(path.read_bytes())
        restoration = p.restore_file(path, records)
        (OUT / (row['id'] + '-native-weights.json')).write_text(json.dumps(restoration, indent=2) + '\n')
        outputs[row['id']] = {'sha256': s.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in rows:
        p.render_proof(row['id'])
    s.c.verify_hashes(s.c.ROOT, protected)
    s.c.verify_hashes(s.c.ROOT, sources)
    manifest = {'schema': 'kimorel.stationary-back/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': s.c.digest(Path(__file__)), 'surfaceSha256': s.c.digest(HERE / 'stationary_back.py'),
                'sources': sources, 'inputBody': s.DERIVED, 'contactCorrections': {r['id']: s.correction(r['id']) for r in rows},
                'planSha256': args.plan_sha, 'propsSha256': args.props_sha,
                'qaSourceSha256': s.c.digest(s.c.ROOT / 'scripts/character-v2-stationary-back-qa.mjs'),
                'actionSourceSha256': s.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': s.c.digest(HERE / 'catalog_motion.py'),
                'profilesSha256': s.c.digest(s.c.ROOT / 'pipeline/character/motion-profiles.json'),
                'inventory': rows, 'selection': rows, 'exercises': outputs,
                'exporterSources': exporter_sources, 'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': s.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('STATIONARY_BACK_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
