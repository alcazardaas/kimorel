"""Fresh original-attachment export; no overwrite, generic skin repair or activation."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import hashlib
import bpy
HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-band-attachments-2'


def load(name):
    spec = importlib.util.spec_from_file_location('band_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, a, w = load('band_attachments_v2'), load('build_catalog'), load('band_body_weights')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    for key in ('source', 'helper', 'action', 'plan', 'weights', 'qa'):
        parser.add_argument('--' + key + '-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    for key, path in {'source': Path(__file__), 'helper': HERE / 'band_attachments_v2.py',
                      'action': HERE / 'band_attachment_action.py', 'plan': HERE / 'band-attachments-plan-2.json',
                      'weights': HERE / 'band_body_weights.py',
                      'qa': s.c.ROOT / 'scripts/character-v2-band-attachments-qa-v2.mjs'}.items():
        if getattr(args, key + '_sha') != s.c.digest(path):
            raise ValueError('Source-ready snapshot changed: ' + key)
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh band directory required; no overwrite/retry')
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
    protected, rows, active = s.inputs(), s.selection(), s.active_positions()
    for path in (Path(__file__), HERE / 'band_attachments_v2.py', HERE / 'band_attachment_action.py', HERE / 'band-attachments-plan-2.json', HERE / 'band_body_weights.py', s.c.ROOT / 'scripts/character-v2-band-attachments-qa-v2.mjs'):
        protected[path.relative_to(s.c.ROOT).as_posix()] = s.c.digest(path)
    source_bindings = dict(s.plan()['sources'])
    for path in (Path(__file__), HERE / 'band_attachments_v2.py', HERE / 'band_attachment_action.py', HERE / 'band-attachments-plan-2.json', HERE / 'band_body_weights.py', s.c.ROOT / 'scripts/character-v2-band-attachments-qa-v2.mjs'):
        source_bindings[path.relative_to(s.c.ROOT).as_posix()] = s.c.digest(path)
    OUT.mkdir()
    for name in s.DERIVED:
        shutil.copyfile(s.BODY / name, OUT / name)
    outputs, patches = {}, {}
    for row in rows:
        bpy.ops.wm.open_mainfile(filepath=str(s.BODY / 'source.blend'), use_scripts=False)
        if bpy.data.texts or any(obj.animation_data and obj.animation_data.drivers for obj in bpy.data.objects):
            raise ValueError('Unexpected embedded text or driver')
        mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
        records = p.native_records(mesh, rig)
        for record in records:
            record['active'] = record['active'] or tuple(record['position']) in active
        props = load('band_attachment_action').action(a, s, mesh, rig, row['id'])
        props += load('rigid_support_props').build_props(s.support_geometry(row['id']), p.point)
        path = OUT / (row['id'] + '.glb')
        # Same frozen export invocation as build_exercise_pilot.export, but its
        # implicit single-skin restore is deliberately NOT called on two skins.
        p.select_export(mesh, rig, props)
        bpy.ops.export_scene.gltf(
            filepath=str(path), export_format='GLB', use_selection=True,
            export_yup=True, export_skins=True, export_animations=True,
            export_animation_mode='ACTIONS', export_force_sampling=True,
            export_influence_nb=4, export_extras=True, export_morph=True,
            export_morph_normal=True, export_frame_range=True,
            export_copyright='Original experimental exercise retarget; CC0-1.0; needs-review')
        before = path.read_bytes()
        (OUT / (row['id'] + '-native-before-patch.glb')).write_bytes(before)
        result, report = w.restore_body_weights(before, records, [b.name for b in rig.data.bones])
        path.write_bytes(result)
        patches[row['id']] = report
        outputs[row['id']] = {'sha256': s.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for row in rows:
        p.render_proof(row['id'])
    s.c.verify_hashes(s.c.ROOT, protected)
    s.c.verify_hashes(s.c.ROOT, source_bindings)
    manifest = {'schema': 'kimorel.band-attachments/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sources': {key: getattr(args, key + '_sha') for key in ('source', 'helper', 'action', 'plan', 'weights', 'qa')},
                'exporterSources': exporter_sources, 'sourceBindings': source_bindings, 'inputBody': s.DERIVED, 'contactCorrections': {r['id']: {'rootY': s.root_for(r['id'])} for r in rows},
                'inventory': s.inventory(), 'selection': rows, 'exercises': outputs, 'bodyBytePatches': patches,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': s.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('BAND_ATTACHMENTS_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
