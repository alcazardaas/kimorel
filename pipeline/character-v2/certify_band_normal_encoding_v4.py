"""Read-only pinned normal-codec replay; write one fresh certificate, never assets."""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pipeline/character-v2/band-normal-encoding-certificate-4.json'
DIAGNOSTIC = ROOT / 'pipeline/character-v2/band-normal-codec-replay-4-diagnostic.json'
EXPORTER = Path('/Applications/Blender.app/Contents/Resources/5.2/scripts/addons_core/io_scene_gltf2')
PINNED = {'blender/exp/nodes.py': '4ee23688b86f3250057b305fe9397755e6be1dcb4dd99c7ecc39e879a3f9cbcb', 'blender/exp/primitive_extract.py': 'ede08dd6f7931a1206e087117c9bac3422825e9aeb95fbe1097d91c772825550',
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
    if ROOT != Path('/Users/dyalca/Projects/kimorel') or OUT.parent != ROOT/'pipeline/character-v2' or DIAGNOSTIC.parent != OUT.parent or OUT == DIAGNOSTIC:
        raise ValueError('Unexpected replay root or output paths')
    source = ROOT / 'pipeline/character/motion_band.py'
    manifest_path = ROOT / 'pipeline/character-v2/catalog-v2-bands-2/manifest.json'
    manifest_bytes = manifest_path.read_bytes()
    if sha(manifest_bytes) != '1442fdb859e2a2449cebfb2f7e68aba1309ff6bfc2f384d6fb9c9e26e49666bf':
        raise ValueError('Frozen native manifest changed')
    manifest = json.loads(manifest_bytes)
    if len(manifest['selection']) != 6 or len({x['id'] for x in manifest['selection']}) != 6:
        raise ValueError('Expected six unique source-bound assets')
    plan_bytes = (ROOT / 'pipeline/character-v2/band-plan.json').read_bytes()
    if sha(plan_bytes) != manifest['sources']['plan'] or sha(source.read_bytes()) != json.loads(plan_bytes)['sources']['pipeline/character/motion_band.py']:
        raise ValueError('Frozen native plan or original tube source changed')
    helper = ROOT/'pipeline/character-v2/build_exercise_pilot.py'
    if sha(helper.read_bytes()) != json.loads(plan_bytes)['sources']['pipeline/character-v2/build_exercise_pilot.py']:
        raise ValueError('Frozen point helper changed')
    action = ROOT/'pipeline/character-v2/band_action.py'
    if sha(action.read_bytes()) != manifest['sources']['action']:
        raise ValueError('Frozen construction action changed')
    spec = importlib.util.spec_from_file_location('original_band_normal_source', source)
    band = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(band)
    positions, normals, indices = band.geometry()
    # Exact audited build_exercise_pilot.py:25,36-37 operations, not tuple algebra.
    C = Matrix.Rotation(math.pi/2, 4, 'X')
    def point(v):
        return C.to_3x3() @ Vector(v)
    mesh = bpy.data.meshes.new('source-only-normal-codec-replay')
    mesh.from_pydata([point(p) for p in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    for face in mesh.polygons:
        face.use_smooth = True
    mesh.update()
    mesh.normals_split_custom_set_from_vertices([point(n) for n in normals])
    # nodes.py:288 validates original mesh before primitive extraction.
    if mesh.validate():
        raise ValueError('Source-only tube unexpectedly required validation repair')
    source_positions = np.array([tuple(v.co) for v in mesh.vertices], dtype=np.float32)
    # __get_positions: identical 4x4 skinning matmul AND translation add.
    identity = Matrix.Identity(4)
    position_transform = np.matmul(source_positions, np.array(identity.to_3x3().transposed()))
    position_transform += np.array(identity.translation)
    source_positions[:] = position_transform
    source_positions[:, [1, 2]] = source_positions[:, [2, 1]]
    source_positions[:, 2] *= -1
    # Exact pinned primitive_extract.py __get_normals sequence: float32
    # corner normals -> round4 -> normalize -> identity skinned normal
    # transform -> normalize -> Blender Z-up to glTF Y-up. No fitted epsilon.
    raw = np.empty(len(mesh.loops)*3, dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', raw)
    raw_corner_hex = raw.astype('<f4').tobytes().hex()
    encoded = np.round(raw.reshape(len(mesh.loops), 3), 4)
    lengths = np.linalg.norm(encoded, axis=1, keepdims=True)
    np.divide(encoded, lengths, out=encoded, where=lengths != 0)
    first_normalized = encoded.copy()
    # Exact primary-source apply_mat_to_all: mathutils -> numpy native dtype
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
    encoded[~encoded.any(axis=1), 2] = 1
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
        records.append({'position': source_positions[i].tolist(), 'positionFloat32Hex': source_positions[i].astype('<f4').tobytes().hex(),
                        'normalFloat32Hex': raw.hex(), 'unitSquaredError': unit_error, 'sourceOutwardDot': dot})
    assets, diagnostics, mismatches = {}, {}, []
    for selection in manifest['selection']:
        id = selection['id']
        path = manifest_path.parent / (id + '.glb')
        if path.is_symlink() or path.parent != manifest_path.parent or not path.is_file():
            raise ValueError('Unsafe actual asset path')
        data = path.read_bytes()
        if sha(data) != manifest['exercises'][id]['sha256']:
            raise ValueError('Immutable actual asset changed')
        if len(data) < 28 or struct.unpack_from('<3I', data) != (0x46546c67, 2, len(data)):
            raise ValueError('Invalid GLB header')
        size, kind = struct.unpack_from('<2I', data, 12)
        if kind != 0x4e4f534a or size % 4 or 28+size > len(data):
            raise ValueError('Invalid GLB JSON chunk')
        bin_size, bin_kind = struct.unpack_from('<2I', data, 20+size)
        if bin_kind != 0x004e4942 or 28+size+bin_size != len(data):
            raise ValueError('Invalid GLB binary chunk')
        doc = json.loads(data[20:20+size])
        nodes = [n for n in doc['nodes'] if n.get('name') == 'elastic_band']
        if len(nodes) != 1:
            raise ValueError('Expected unique band node')
        node = nodes[0]
        attrs = doc['meshes'][node['mesh']]['primitives'][0]['attributes']
        def layout(name):
            a = doc['accessors'][attrs[name]]
            v = doc['bufferViews'][a['bufferView']]
            if a['componentType'] != 5126 or a['type'] != 'VEC3' or a['count'] != 72 or 'sparse' in a or a.get('normalized'):
                raise ValueError('Unexpected native normal/position layout')
            offset, stride = a.get('byteOffset', 0), v.get('byteStride', 12)
            start = v.get('byteOffset', 0)
            if v.get('buffer', 0) != 0 or stride < 12 or stride % 4 or offset < 0 or start < 0 or offset+71*stride+12 > v['byteLength'] or start+v['byteLength'] > bin_size:
                raise ValueError('Out-of-bounds native attribute')
            return 28+size+start+offset, stride
        po, ps = layout('POSITION')
        no, ns = layout('NORMAL')
        lookup = {r['positionFloat32Hex']: (j, r['normalFloat32Hex']) for j, r in enumerate(records)}
        if len(lookup) != 72:
            raise ValueError('Ambiguous exact source position mapping')
        diagnostics[id], seen = [], set()
        for i in range(72):
            position_hex = data[po+i*ps:po+i*ps+12].hex()
            if position_hex not in lookup or position_hex in seen:
                mismatches.append({'id':id, 'vertex':i, 'positionHex':position_hex, 'reason':'not unique exact source POSITION'})
                continue
            seen.add(position_hex)
            source_index, expected = lookup[position_hex]
            actual = data[no+i*ns:no+i*ns+12].hex()
            loop_index = next(loop.index for loop in mesh.loops if loop.vertex_index == source_index)
            diagnostics[id].append({'vertex': i, 'sourceVertex': source_index, 'expectedHex': expected,
                                    'actualHex': actual, 'equal': expected == actual,
                                    'normalized1Hex': first_normalized[loop_index].astype('<f4').tobytes().hex(),
                                    'matmulValues': transformed[loop_index].tolist(),
                                    'assignedFloat32Hex': assigned[loop_index].astype('<f4').tobytes().hex()})
            if expected != actual:
                mismatches.append({'id': id, 'vertex': i, 'expectedHex': expected, 'actualHex': actual})
        assets[id] = {'sha256': sha(data), 'exactNormalVertices': 72}
    with DIAGNOSTIC.open('x') as stream:
        stream.write(json.dumps({'schema':'kimorel.band-normal-replay-diagnostic/v1',
        'sourceSha256':args.source_sha, 'status':'exact-pass' if not mismatches else 'rejected',
        'sourceRecords': records, 'rawCornerNormalsFloat32Hex': raw_corner_hex,
        'sourcePositionsFloat32Hex': source_positions.astype('<f4').tobytes().hex(),
        'normalTransform': [list(row) for row in normal_transform], 'matmulDtype':str(transformed.dtype),
        'primarySourceStep':'primitive_extract.py::apply_mat_to_all np.matmul -> float32 assignment -> normalize',
        'mismatches':mismatches, 'assets': diagnostics},indent=2)+'\n')
    if mismatches:
        raise ValueError('Exact primary-source replay4 mismatch; see retained diagnostic, no certificate: '+str(mismatches[0]))
    result = {'schema': 'kimorel.band-normal-codec/v1', 'status': 'exact-float32-source-encoding-pass',
              'blender': bpy.app.version_string, 'buildHash': bpy.app.build_hash.decode(),
              'sourceSha256': args.source_sha, 'sourceBandSha256': sha(source.read_bytes()),
              'helperSha256':sha(helper.read_bytes()), 'actionSha256':sha(action.read_bytes()), 'exporterSources': PINNED, 'nativeManifestSha256': sha(manifest_bytes),
              'diagnosticSha256':sha(DIAGNOSTIC.read_bytes()),
              'previousFailedReplaySha256':'6c2351336c39903db72974d955a9b29c689e653e4a0bad4783a3484123dcb822',
              'method': 'source geometry -> pinned custom-normal codec -> round4 -> float32 normalize -> native-dtype identity matmul -> float32 assignment -> normalize -> Y-up; exact bytes, no epsilon substitution',
              'records': records, 'assets': assets}
    with OUT.open('x') as stream:
        stream.write(json.dumps(result, indent=2)+'\n')
    print('EXACT_NORMAL_ENCODING_CERTIFIED', len(assets), 'assets; no asset mutations')


if __name__ == '__main__':
    main()
