"""Body-only native weight restoration for GLBs with independent elastic skins.

This adapter deliberately refuses compressed, aliased or extension-defined
layouts. It changes only active body JOINTS_0/WEIGHTS_0 element bytes; no JSON,
geometry, endpoint skin, image, animation or inactive-body byte is rewritten.
"""
import hashlib
import json
import math
import struct

BODY_NAME = 'connected-deformation-draft'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def restore_body_weights(data, records, expected_joints):
    require(len(data) >= 28 and struct.unpack_from('<III', data) ==
            (0x46546c67, 2, len(data)), 'Invalid GLB header')
    size, kind = struct.unpack_from('<II', data, 12)
    require(kind == 0x4e4f534a and size % 4 == 0 and 28 + size <= len(data), 'Invalid JSON chunk')
    doc = json.loads(data[20:20+size])
    binary = 28 + size
    length, kind = struct.unpack_from('<II', data, 20+size)
    require(kind == 0x004e4942 and length % 4 == 0 and binary+length == len(data), 'Invalid binary chunk')
    require(len(doc['buffers']) == 1 and 'uri' not in doc['buffers'][0] and
            0 <= length-doc['buffers'][0]['byteLength'] <= 3, 'External or invalid buffer')

    def no_extensions(value):
        if isinstance(value, dict):
            require(not value.get('extensions'), 'Extension-defined layout is unsupported')
            for child in value.values():
                no_extensions(child)
        elif isinstance(value, list):
            for child in value:
                no_extensions(child)
    no_extensions(doc)
    require(not doc.get('extensionsUsed') and not doc.get('extensionsRequired'), 'Unknown extension contract')
    names = tuple(expected_joints)
    require(len(names) == len(set(names)) == 50 and all(isinstance(n, str) for n in names),
            'Expected exactly 50 unique semantic body joints')
    nodes = doc['nodes']
    matches = [i for i, n in enumerate(nodes) if n.get('name') == BODY_NAME]
    require(len(matches) == 1, 'Ambiguous named body node')
    body_index = matches[0]
    node = nodes[body_index]
    require('mesh' in node and 'skin' in node, 'Named body lacks mesh or skin')
    joints = doc['skins'][node['skin']]['joints']
    joint_names = [nodes[i].get('name') for i in joints]
    require(len(joints) == len(set(joints)) == 50 and len(set(joint_names)) == 50 and
            set(joint_names) == set(names), 'Wrong semantic body joint mapping')
    require(sum(n.get('skin') == node['skin'] for n in nodes) == 1 and
            sum(n.get('mesh') == node['mesh'] for n in nodes) == 1, 'Shared body mesh or skin')
    for i, other in enumerate(nodes):
        if i != body_index and 'skin' in other:
            require(len(doc['skins'][other['skin']]['joints']) == 2, 'Unknown additional skin')
    primitives = doc['meshes'][node['mesh']]['primitives']
    require(len(primitives) == 1, 'Expected one body primitive')
    attrs = primitives[0]['attributes']
    require(not any(k.startswith(('JOINTS_', 'WEIGHTS_')) and k not in ('JOINTS_0', 'WEIGHTS_0')
                    for k in attrs), 'Unsupported additional body skin sets')
    targets = {attrs['JOINTS_0'], attrs['WEIGHTS_0']}
    require(len(targets) == 2, 'Aliased body skin accessors')
    views, accessors = doc['bufferViews'], doc['accessors']
    for view in views:
        offset, count = view.get('byteOffset', 0), view['byteLength']
        require(view.get('buffer', 0) == 0 and isinstance(offset, int) and isinstance(count, int) and
                offset >= 0 and count > 0 and offset+count <= doc['buffers'][0]['byteLength'],
                'Invalid buffer view bounds')
    require(all('bufferView' in accessors[i] and 'sparse' not in accessors[i] for i in targets),
            'Body skin targets must be dense')
    target_views = {accessors[i]['bufferView'] for i in targets}
    require(len(target_views) == 2, 'Aliased body skin views')
    # Non-target morph accessors may legally have an implicit-zero base and
    # sparse index/value views. Validate every referenced storage range, without
    # interpreting or rewriting morph values. Editable body accessors stay dense.
    def storage(view_index, offset, count, size, alignment, sparse=False):
        require(isinstance(view_index, int) and 0 <= view_index < len(views), 'Invalid accessor view')
        view = views[view_index]
        stride = view.get('byteStride', size)
        require(not sparse or 'byteStride' not in view, 'Sparse storage cannot be interleaved')
        require(isinstance(offset, int) and offset >= 0 and isinstance(stride, int) and
                stride >= size and stride % alignment == 0 and
                (view.get('byteOffset', 0)+offset) % alignment == 0 and
                offset+(count-1)*stride+size <= view['byteLength'], 'Invalid accessor storage bounds')
        return binary+view.get('byteOffset', 0)+offset

    for index, accessor in enumerate(accessors):
        scalar = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}.get(accessor['componentType'])
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}.get(accessor['type'])
        count = accessor['count']
        require(scalar and width and isinstance(count, int) and count > 0, 'Unknown unsafe accessor layout')
        if 'bufferView' in accessor:
            if index not in targets:
                require(accessor['bufferView'] not in target_views, 'Body skin view aliases accessor')
            storage(accessor['bufferView'], accessor.get('byteOffset', 0), count, scalar*width, scalar)
        else:
            require(accessor.get('byteOffset', 0) == 0, 'Implicit-zero accessor has byte offset')
        if 'sparse' in accessor:
            require(index not in targets and index != attrs['POSITION'], 'Body accessors must be dense')
            sparse = accessor['sparse']
            sparse_count = sparse.get('count')
            require(isinstance(sparse_count, int) and 0 < sparse_count <= count, 'Invalid sparse count')
            indices, values = sparse['indices'], sparse['values']
            component = indices['componentType']
            size = {5121: 1, 5123: 2, 5125: 4}.get(component)
            require(size is not None, 'Invalid sparse index component')
            require(indices['bufferView'] not in target_views and values['bufferView'] not in target_views,
                    'Sparse storage aliases body skin view')
            offset = storage(indices['bufferView'], indices.get('byteOffset', 0), sparse_count, size, size, True)
            storage(values['bufferView'], values.get('byteOffset', 0), sparse_count, scalar*width, scalar, True)
            code = {5121: 'B', 5123: 'H', 5125: 'I'}[component]
            previous = -1
            for i in range(sparse_count):
                value = struct.unpack_from('<'+code, data, offset+i*size)[0]
                require(previous < value < count, 'Invalid sparse index ordering/range')
                previous = value
    for index in target_views:
        view = views[index]
        lo, hi = view.get('byteOffset', 0), view.get('byteOffset', 0)+view['byteLength']
        for j, other in enumerate(views):
            require(j == index or hi <= other.get('byteOffset', 0) or
                    other.get('byteOffset', 0)+other['byteLength'] <= lo, 'Overlapping body skin views')
        require(not any(image.get('bufferView') == index for image in doc.get('images', [])),
                'Image aliases body skin view')
    uses = []
    for mesh in doc['meshes']:
        for primitive in mesh['primitives']:
            uses.extend(primitive['attributes'].values())
            if 'indices' in primitive:
                uses.append(primitive['indices'])
            for morph in primitive.get('targets', []):
                uses.extend(morph.values())
    for skin in doc['skins']:
        if 'inverseBindMatrices' in skin:
            uses.append(skin['inverseBindMatrices'])
    for animation in doc.get('animations', []):
        for sampler in animation['samplers']:
            uses.extend((sampler['input'], sampler['output']))
    require(all(uses.count(index) == 1 for index in targets), 'Body skin accessor reused outside body')

    def layout(name, components, shape, width):
        accessor = accessors[attrs[name]]
        require(accessor['componentType'] in components and accessor['type'] == shape and
                not accessor.get('normalized') and 'bufferView' in accessor and 'sparse' not in accessor,
                'Unsupported body accessor '+name)
        view = views[accessor['bufferView']]
        scalar = {5121: 1, 5123: 2, 5126: 4}[accessor['componentType']]
        stride = view.get('byteStride', scalar*width)
        start = view.get('byteOffset', 0)+accessor.get('byteOffset', 0)
        count = accessor['count']
        require(isinstance(count, int) and count > 0 and isinstance(stride, int) and
                stride >= scalar*width and start % scalar == 0 and
                accessor.get('byteOffset', 0) >= 0 and
                start+(count-1)*stride+scalar*width <= view.get('byteOffset', 0)+view['byteLength'],
                'Invalid body accessor bounds '+name)
        return count, binary+start, stride, scalar
    pc, po, ps, _ = layout('POSITION', {5126}, 'VEC3', 3)
    jc, jo, js, scalar = layout('JOINTS_0', {5121, 5123}, 'VEC4', 4)
    wc, wo, ws, _ = layout('WEIGHTS_0', {5126}, 'VEC4', 4)
    require(pc == jc == wc, 'Body accessor count mismatch')
    lookup = {}
    for record in records:
        key = tuple(record['position'])
        require(len(key) == 3 and all(math.isfinite(v) for v in key), 'Invalid native position')
        require(key not in lookup or lookup[key] == record, 'Ambiguous native position/weights')
        lookup[key] = record
    result, allowed = bytearray(data), bytearray(len(data))
    restored, tiny, restored_indices = 0, 0, []
    for i in range(pc):
        point = struct.unpack_from('<3f', data, po+i*ps)
        require(point in lookup, 'Missing exact native geometry mapping')
        record = lookup[point]
        if not record['active']:
            continue
        values = sorted(record['weights'].items())
        require(0 < len(values) <= 4 and all(name in joint_names and math.isfinite(w) and w > 0
                                          for name, w in values), 'Invalid native named weights')
        total = sum(w for _, w in values)
        require(abs(total-1) < 1e-6, 'Native weights not normalized')
        ids = [joint_names.index(name) for name, _ in values]
        weights = [w/total for _, w in values]
        tiny += sum(w <= .0001 for w in weights)
        ids += [0]*(4-len(ids))
        weights += [0.]*(4-len(weights))
        struct.pack_into('<'+('4B' if scalar == 1 else '4H'), result, jo+i*js, *ids)
        struct.pack_into('<4f', result, wo+i*ws, *weights)
        allowed[jo+i*js:jo+i*js+4*scalar] = b'\1'*(4*scalar)
        allowed[wo+i*ws:wo+i*ws+16] = b'\1'*16
        restored += 1
        restored_indices.append(i)
    require(all(a == b or allowed[i] for i, (a, b) in enumerate(zip(data, result))),
            'Non-target byte changed')
    outside = bytes(v for i, v in enumerate(data) if not allowed[i])
    return bytes(result), {'bodyNode': body_index, 'bodySkin': node['skin'],
                           'restoredVertices': restored, 'restoredVertexIndices': restored_indices,
                           'tinyInfluencesPreserved': tiny,
                           'beforeSha256': hashlib.sha256(data).hexdigest(),
                           'afterSha256': hashlib.sha256(result).hexdigest(),
                           'nonTargetBytesSha256': hashlib.sha256(outside).hexdigest(),
                           'allowedByteCount': sum(allowed)}
