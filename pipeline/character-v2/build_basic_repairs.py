"""One fresh bounded shoulder/contact variant; preserve every earlier attempt."""
import argparse
import importlib.util
import json
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-basic-repair-1'


def load(name):
    spec = importlib.util.spec_from_file_location('basic_repair_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


r, b, a = load('basic_repairs'), load('basic_catalog'), load('build_catalog')
p = a.p
IDS = tuple(a.c.EXISTING + a.c.FIRST) + r.IDS


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--repair-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if args.source_sha != b.c.digest(Path(__file__)) or args.repair_sha != b.c.digest(HERE / 'basic_repairs.py'):
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    protected = b.inputs()
    failed = HERE / 'catalog-v2-basic-1'
    protected.update({file.relative_to(b.c.ROOT).as_posix(): b.c.digest(file)
                      for file in failed.iterdir() if file.is_file()})
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh repair directory required; no overwrite/retry')
    bpy.ops.wm.open_mainfile(filepath=str(b.BODY / 'source.blend'), use_scripts=False)
    if bpy.data.texts or any(block.animation_data and block.animation_data.drivers
                            for block in bpy.data.objects):
        raise ValueError('Unexpected embedded script or driver in trusted cache')
    mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
    native = p.native_records(mesh, rig)
    before = [record['weights'] for record in native]
    values, report = r.field([record['position'] for record in native],
                             [tuple(edge.vertices) for edge in mesh.data.edges], before)
    changed = []
    for i, (old, new) in enumerate(zip(before, values)):
        if old == new:
            continue
        for name, weight in new.items():
            mesh.vertex_groups[name].add([i], weight, 'REPLACE')
        changed.append(i)
    p.clear_animation(mesh, rig)
    OUT.mkdir()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'source.blend'))
    records = p.native_records(mesh, rig)
    # Re-export exactly native weights everywhere previously restored and all
    # active groin/collar vertices; never replace another skin or other bytes.
    groin = {tuple(v['position']) for v in json.loads((b.BODY / 'native-weight-proof.json').read_text())['records']}
    for i, record in enumerate(records):
        record['active'] = record['active'] or tuple(record['position']) in groin or i in changed
    proof = {'schema': 'kimorel.basic-repair-native/v1', 'inputBody': b.DERIVED,
             'sourceBlendSha256': b.c.digest(OUT / 'source.blend'),
             'fieldSourceSha256': b.c.digest(HERE / 'basic_repairs.py'), 'field': report,
             'records': [{'position': native[i]['position'], 'original': before[i], 'weights': records[i]['weights']}
                         for i in changed]}
    (OUT / 'native-weight-proof.json').write_text(json.dumps(proof, indent=2) + '\n')
    p.export(OUT / 'character.glb', mesh, rig, animated=False)
    p.restore_file(OUT / 'character.glb', records)
    original_frames = a.c.frames
    a.c.frames = lambda id: r.frames(id) if id in r.IDS else original_frames(id)
    outputs = {}
    for id in IDS:
        path = OUT / (id + '.glb')
        if id not in r.IDS:
            path.write_bytes((b.BODY / path.name).read_bytes())
        else:
            bpy.ops.wm.open_mainfile(filepath=str(OUT / 'source.blend'), use_scripts=False)
            mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
            row = next(row for row in b.selection() if row['id'] == id)
            markers = a.action(mesh, rig, id, row['clip'])
            p.export(path, mesh, rig, markers)
        p.restore_file(path, records)
        outputs[id] = {'sha256': b.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = OUT, OUT
    for id in IDS:
        p.render_proof(id)
    b.c.verify_hashes(b.c.ROOT, protected)
    manifest = {'schema': 'kimorel.basic-repair/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': b.c.digest(Path(__file__)), 'repairSha256': b.c.digest(HERE / 'basic_repairs.py'),
                'inputBody': b.DERIVED, 'contactCorrections': r.CONTACT, 'exercises': outputs,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'bytes': file.stat().st_size, 'sha256': b.c.digest(file)}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('BASIC_REPAIR_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
