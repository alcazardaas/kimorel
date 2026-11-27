"""Export the basic/floor/hold batch from the immutable processed derived body."""
import argparse
import importlib.util
import json
from pathlib import Path
import sys

import bpy

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location('basic_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


b = load('basic_catalog')
a = load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--helper-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    if args.source_sha != b.c.digest(Path(__file__)) or args.helper_sha != b.c.digest(HERE / 'basic_catalog.py'):
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    protected, rows, out = b.inputs(), b.selection(), b.destination()
    proof = json.loads((b.BODY / 'native-weight-proof.json').read_text())
    active = {tuple(record['position']) for record in proof['records']}
    out.mkdir()
    outputs = {}
    for row in rows:
        bpy.ops.wm.open_mainfile(filepath=str(b.BODY / 'source.blend'))
        mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
        if len(rig.data.bones) != 50:
            raise ValueError('Expected pinned 50-joint body')
        markers = a.action(mesh, rig, row['id'], row['clip'])
        path = out / (row['id'] + '.glb')
        p.export(path, mesh, rig, markers)
        records = p.native_records(mesh, rig)
        for record in records:
            record['active'] = record['active'] or tuple(record['position']) in active
        p.restore_file(path, records)
        outputs[row['id']] = {'file': path.relative_to(b.c.ROOT).as_posix(),
                              'sha256': b.c.digest(path), 'bytes': path.stat().st_size}
    p.OUT, p.s.base.OUT = out, out
    for row in rows:
        p.render_proof(row['id'])
    b.c.verify_hashes(b.c.ROOT, protected)
    manifest = {'schema': 'kimorel.basic-catalog/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'batch': 'CV2-09ALL-02', 'derivedBody': b.DERIVED,
                'sourceSha256': b.c.digest(Path(__file__)),
                'helperSha256': b.c.digest(HERE / 'basic_catalog.py'),
                'actionSourceSha256': b.c.digest(HERE / 'build_catalog.py'),
                'adapterSha256': b.c.digest(HERE / 'catalog_motion.py'),
                'rootOffsetMeters': b.c.ROOT_OFFSET,
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'inventory': rows, 'exercises': outputs,
                'files': {file.name: {'bytes': file.stat().st_size, 'sha256': b.c.digest(file)}
                          for file in sorted(out.iterdir()) if file.is_file()}}
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('BASIC_CATALOG_EXPORTED', len(outputs), 'pending independent QA')


if __name__ == '__main__':
    main()
