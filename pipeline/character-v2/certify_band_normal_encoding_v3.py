"""Read-only pinned normal-codec replay; write one fresh certificate, never assets."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import struct
import sys
import bpy
import numpy as np
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pipeline/character-v2/band-normal-encoding-certificate-2.json'
DIAGNOSTIC = ROOT / 'pipeline/character-v2/band-normal-codec-replay-2-diagnostic.json'
EXPORTER = Path('/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2')
PINNED = {'blender/exp/primitive_extract.py': 'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
          'io/com/constants.py': '199e6ef99c863b8bc0027c71a85a0e114cb798b2b006a8e1f0ade3edb24e7e13'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source-sha', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    if sha(Path(__file__).read_bytes()) != args.source_sha:
        raise ValueError('Normal certificate source changed')
    if bpy.app.version_string != '5.2.4 LTS' or bpy.app.build_hash.decode() != 'cd5dc428cce1':
        raise ValueError('Wrong pinned native normal encoder')
    if OUT.exists() or OUT.is_symlink() or DIAGNOSTIC.exists() or DIAGNOSTIC.is_symlink():
        raise FileExistsError('Fresh normal certificate required')
    for path, digest in PINNED.items():
        if sha((EXPORTER / path).read_bytes()) != digest:
            raise ValueError('Pinned exporter implementation changed')
    source = ROOT / 'pipeline/character/motion_band.py'
    manifest_path = ROOT / 'pipeline/character-v2/catalog-v2-bands-2/manifest.json'
    manifest_bytes = manifest_path.read_bytes()
    manifest = json.loads(manifest_bytes)
    plan_bytes = (ROOT / 'pipeline/character-v2/band-plan.json').read_bytes()
    if sha(plan_bytes) != manifest['sources']['plan'] or sha(source.read_bytes()) != json.loads(plan_bytes)['sources']['pipeline/character/motion_band.py']:
        raise ValueError('Frozen native plan or original tube source changed')
    spec = importlib.util.spec_from_file_location('original_band_normal_source', source)
    band = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(band)
    positions, normals, indices = band.geometry()
    point = lambda p: (p[0], -p[2], p[1])
    mesh = bpy.data.meshes.new('source-only-normal-codec-replay')
    mesh.from_pydata([point(p) for p in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    for face in mesh.polygons:
        face.use_smooth = True
    mesh.update()
    mesh.normals_split_custom_set_from_vertices([point(n) for n in normals])
    # Exact pinned primitive_extract.py __get_normals sequence: float32
    # corner normals -> round4 -> normalize -> identity skinned normal
    # transform -> normalize -> Blender Z-up to glTF Y-up. No fitted epsilon.
    raw = np.empty(len(mesh.loops)*3, dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', raw)
    encoded = np.round(raw.reshape(len(mesh.loops), 3), 4)
    lengths = np.linalg.norm(encoded, axis=1, keepdims=True)
    np.divide(encoded, lengths, out=encoded, where=lengths != 0)
    first_normalized = encoded.copy()
    # Exact primary-source apply_mat_to_all: mathutils -> numpy float64
    # identity dot products, then assignment into float32. Even identity is
    # NOT elidable: signed zeros can change during dot-product additions.
    armature_world, object_world = Matrix.Identity(4), Matrix.Identity(4)
    apply_matrix = (armature_world.inverted_safe() @ object_world).to_3x3().inverted_safe().transposed()
    normal_transform = armature_world.to_3x3() @ apply_matrix
    transformed = np.matmul(encoded, np.array(normal_transform.transposed()))
    encoded[:] = transformed
    assigned = encoded.copy()
    lengths = np.linalg.norm(encoded, axis=1, keepdims=True)
    np.divide(encoded, lengths, out=encoded, where=lengths != 0)
    encoded[:, [1, 2]] = encoded[:, [2, 1]]
    encoded[:, 2] *= -1
    by_vertex = {}
    for loop, value in zip(mesh.loops, encoded):
        raw = value.astype('<f4').tobytes()
        if loop.vertex_index in by_vertex and by_vertex[loop.vertex_index] != raw:
            raise ValueError('Normal replay unexpectedly splits one source vertex')
        by_vertex[loop.vertex_index] = raw
    records = []
    for i, p in enumerate(positions):
        raw = by_vertex[i]
        normal = struct.unpack('<3f', raw)
        # Four float32 ulps is an arithmetic normalization error bound, not an
        # allowed departure from source: byte equality below remains exact.
        unit_error = abs(sum(x*x for x in normal)-1)
        dot = sum(x*y for x, y in zip(normal, normals[i]))
        if unit_error > 4*2**-23 or dot <= 0:
            raise ValueError('Source-derived encoded normal is not outward/unit')
        records.append({'position': list(struct.unpack('<3f', struct.pack('<3f', *p))),
                        'normalFloat32Hex': raw.hex(), 'unitSquaredError': unit_error, 'sourceOutwardDot': dot})
    manifest_path = ROOT / 'pipeline/character-v2/catalog-v2-bands-2/manifest.json'
    manifest_bytes = manifest_path.read_bytes()
    manifest = json.loads(manifest_bytes)
    assets, diagnostics, mismatches = {}, {}, []
    for selection in manifest['selection']:
        id = selection['id']
        path = manifest_path.parent / (id + '.glb')
        data = path.read_bytes()
        if sha(data) != manifest['exercises'][id]['sha256']:
            raise ValueError('Immutable actual asset changed')
        size = struct.unpack_from('<I', data, 12)[0]
        doc = json.loads(data[20:20+size])
        node = next(n for n in doc['nodes'] if n.get('name') == 'elastic_band')
        attrs = doc['meshes'][node['mesh']]['primitives'][0]['attributes']
        def layout(name):
            a = doc['accessors'][attrs[name]]
            v = doc['bufferViews'][a['bufferView']]
            if a['componentType'] != 5126 or a['type'] != 'VEC3' or a['count'] != 72 or 'sparse' in a or a.get('normalized'):
                raise ValueError('Unexpected native normal/position layout')
            return 28+size+v.get('byteOffset', 0)+a.get('byteOffset', 0), v.get('byteStride', 12)
        po, ps = layout('POSITION')
        no, ns = layout('NORMAL')
        lookup = {tuple(round(x*1e6) for x in r['position']): r['normalFloat32Hex'] for r in records}
        if len(lookup) != 72:
            raise ValueError('Ambiguous original normal mapping')
        diagnostics[id] = []
        for i in range(72):
            key = tuple(round(x*1e6) for x in struct.unpack_from('<3f', data, po+i*ps))
            expected, actual = lookup[key], data[no+i*ns:no+i*ns+12].hex()
            source_index = next(j for j, p in enumerate(positions) if tuple(round(x*1e6) for x in p) == key)
            loop_index = next(loop.index for loop in mesh.loops if loop.vertex_index == source_index)
            diagnostics[id].append({'vertex': i, 'sourceVertex': source_index, 'expectedHex': expected,
                                    'actualHex': actual, 'equal': expected == actual,
                                    'normalized1Hex': first_normalized[loop_index].astype('<f4').tobytes().hex(),
                                    'matmulFloat64': transformed[loop_index].tolist(),
                                    'assignedFloat32Hex': assigned[loop_index].astype('<f4').tobytes().hex()})
            if expected != actual:
                mismatches.append({'id': id, 'vertex': i, 'expectedHex': expected, 'actualHex': actual})
        assets[id] = {'sha256': sha(data), 'exactNormalVertices': 72}
    DIAGNOSTIC.write_text(json.dumps({'schema':'kimorel.band-normal-replay-diagnostic/v1',
        'sourceSha256':args.source_sha, 'status':'exact-pass' if not mismatches else 'rejected',
        'normalTransform': [list(row) for row in normal_transform], 'matmulDtype':str(transformed.dtype),
        'primarySourceStep':'primitive_extract.py::apply_mat_to_all np.matmul -> float32 assignment -> normalize',
        'mismatches':mismatches, 'assets': diagnostics},indent=2)+'\n')
    if mismatches:
        raise ValueError('Exact primary-source replay2 mismatch; see retained diagnostic, no certificate: '+str(mismatches[0]))
    result = {'schema': 'kimorel.band-normal-codec/v1', 'status': 'exact-float32-source-encoding-pass',
              'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode(),
              'sourceSha256': args.source_sha, 'sourceBandSha256': sha(source.read_bytes()),
              'exporterSources': PINNED, 'nativeManifestSha256': sha(manifest_bytes),
              'diagnosticSha256':sha(DIAGNOSTIC.read_bytes()),
              'previousFailedReplaySha256':'6f4a55dd7a60a9827f1de38c233e77df5d8eea963fd14af44b81b062c07c81ad',
              'method': 'source geometry -> pinned custom-normal codec -> round4 -> float32 normalize -> float64 identity matmul -> float32 assignment -> normalize -> Y-up; exact bytes, no epsilon substitution',
              'records': records, 'assets': assets}
    OUT.write_text(json.dumps(result, indent=2)+'\n')
    print('EXACT_NORMAL_ENCODING_CERTIFIED', len(assets), 'assets; no asset mutations')


if __name__ == '__main__':
    main()
