"""Export one guarded contact-only candidate; never rebuild the body or overwrite."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE / 'catalog-v2-serratus-contact-1'
BODY = HERE / 'catalog-v2-basic-repair-1'


def load(name):
    spec = importlib.util.spec_from_file_location('serratus_export_' + name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


s, b, a = load('serratus_contact'), load('basic_catalog'), load('build_catalog')
p = a.p


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    parser.add_argument('--contact-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if args.source_sha != b.c.digest(Path(__file__)) or args.contact_sha != b.c.digest(HERE / 'serratus_contact.py'):
        raise ValueError('Source-ready snapshot changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong approved Blender identity')
    if OUT.exists() or OUT.is_symlink():
        raise FileExistsError('Fresh contact directory required; no overwrite/retry')
    protected = b.inputs()
    for folder in (BODY, HERE / 'catalog-v2-basic-1'):
        protected.update({file.relative_to(b.c.ROOT).as_posix(): b.c.digest(file)
                          for file in folder.iterdir() if file.is_file()})
    for name, expected in s.INPUT_BODY.items():
        if b.c.digest(BODY / name) != expected:
            raise ValueError('Immutable shoulder body changed: ' + name)
    bpy.ops.wm.open_mainfile(filepath=str(BODY / 'source.blend'), use_scripts=False)
    if bpy.data.texts or any(obj.animation_data and obj.animation_data.drivers for obj in bpy.data.objects):
        raise ValueError('Unexpected embedded text or driver in trusted input')
    mesh, rig = bpy.data.objects['connected-deformation-draft'], bpy.data.objects['character-v2-rig']
    if len(rig.data.bones) != 50:
        raise ValueError('Expected pinned50-joint body')
    records = p.native_records(mesh, rig)
    active = set()
    for proof in (BODY / 'native-weight-proof.json', b.BODY / 'native-weight-proof.json'):
        active.update(tuple(record['position']) for record in json.loads(proof.read_text())['records'])
    for record in records:
        record['active'] = record['active'] or tuple(record['position']) in active
    OUT.mkdir()
    for name in s.INPUT_BODY:
        shutil.copyfile(BODY / name, OUT / name)
    a.c.frames = lambda exercise: s.frames() if exercise == s.ID else (_ for _ in ()).throw(ValueError('Unsupported candidate'))
    row = next(row for row in b.selection() if row['id'] == s.ID)
    markers = a.action(mesh, rig, s.ID, row['clip'])
    path = OUT / (s.ID + '.glb')
    p.export(path, mesh, rig, markers)
    p.restore_file(path, records)
    p.OUT, p.s.base.OUT = OUT, OUT
    p.render_proof(s.ID)
    b.c.verify_hashes(b.c.ROOT, protected)
    manifest = {'schema': 'kimorel.serratus-contact/v1', 'status': 'exported-needs-independent-qa',
                'humanApproval': False, 'anatomicalValidation': False, 'physicalDeviceApproval': False,
                'sourceSha256': b.c.digest(Path(__file__)), 'contactSha256': b.c.digest(HERE / 'serratus_contact.py'),
                'inputBody': s.INPUT_BODY, 'contactCorrection': s.CONTACT,
                'actionSourceSha256': b.c.digest(HERE / 'build_catalog.py'),
                'reference': row, 'exercises': {s.ID: {'sha256': b.c.digest(path), 'bytes': path.stat().st_size}},
                'toolchain': {'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode()},
                'files': {file.name: {'sha256': b.c.digest(file), 'bytes': file.stat().st_size}
                          for file in sorted(OUT.iterdir()) if file.is_file()}}
    (OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('SERRATUS_CONTACT_EXPORTED', 1, 'pending independent QA')


if __name__ == '__main__':
    main()
