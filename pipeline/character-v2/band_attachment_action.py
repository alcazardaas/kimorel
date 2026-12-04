"""Frozen tube construction plus real independent handle and exact limb cuff boxes."""
import importlib.util
from pathlib import Path
import bpy
from mathutils import Matrix
HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location('attachment_action_' + name, HERE / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def physical_prop(name, kind, helper, point):
    positions, normals, indices = helper.c.legacy.props.geometry(kind)
    data = bpy.data.meshes.new(name + '-original-closed-boxes')
    data.from_pydata([point(v) for v in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    data.update()
    if not hasattr(data, 'normals_split_custom_set_from_vertices'):
        raise ValueError('Pinned Blender custom normal API unavailable')
    data.normals_split_custom_set_from_vertices([point(n) for n in normals])
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    material = bpy.data.materials.new(name + '-visible-original-surface')
    material.diffuse_color = (.12, .32, .62, 1.)
    data.materials.append(material)
    obj['kimorelRigidEquipment'] = kind
    return obj


def action(a, helper, mesh, rig, exercise):
    # The original geometry/normal construction is invoked unchanged, not rebuilt.
    objects = load('band_action').action(a, helper, mesh, rig, exercise)
    p, c = a.p, helper.c
    spec = c.k.PROFILES[exercise]['elasticBand']['attachments']
    owners = []
    for i, attachment in enumerate(spec):
        if attachment['bone'].endswith('_hand'):
            marker = bpy.data.objects[attachment['bone'] + '_band_grip']
            marker.name = 'band_distal_' + str(i)
        else:
            marker = bpy.data.objects.new('band_distal_' + str(i), None)
            bpy.context.collection.objects.link(marker)
            marker.parent, marker.parent_type, marker.parent_bone = rig, 'BONE', attachment['bone']
            objects.append(marker)
        owners.append((marker, attachment, attachment['local']))
        if attachment.get('strap'):
            cuff = physical_prop('band_strap_' + str(i), attachment['strap']['id'], helper, p.point)
            cuff.parent, cuff.parent_type, cuff.parent_bone = rig, 'BONE', attachment['bone']
            owners.append((cuff, attachment, attachment['strap']['center']))
            objects.append(cuff)
    handle = physical_prop('band_handle', 'band-handle', helper, p.point) if len(spec) == 2 else None
    if handle:
        objects.append(handle)
    animation = rig.animation_data.action
    for owner in [o[0] for o in owners] + ([handle] if handle else []):
        if owner.animation_data and owner.animation_data.action is animation:
            continue
        owner.animation_data_create().action = animation
        owner.animation_data.action_slot = animation.slots.new(owner.id_type, owner.name)
    frames, equipment = helper.frames(exercise), helper.equipment_frames(exercise)
    for index, (frame, ends) in enumerate(zip(frames, equipment)):
        bpy.context.scene.frame_set(index)
        bpy.context.view_layer.update()
        for owner, attachment, local in owners:
            joint = frame['joints'][attachment['bone']]
            center = c.k.add(c.k.add(joint['position'], c.ROOT_OFFSET), c.k.rotate(local, joint['rotation']))
            desired = Matrix.Translation(p.point(center)) @ p.rotation(joint['rotation'])
            owner.matrix_world = desired
            owner.rotation_mode = 'QUATERNION'
            bpy.context.view_layer.update()
            if max(abs(owner.matrix_world[r][col]-desired[r][col]) for r in range(4) for col in range(4)) > 2e-5:
                raise ValueError('Canonical attachment world frame lost')
            for path in ('location', 'rotation_quaternion', 'scale'):
                owner.keyframe_insert(data_path=path, frame=index)
        if handle:
            handle.matrix_world = Matrix.Translation(p.point(ends['end']))
            handle.rotation_mode = 'QUATERNION'
            for path in ('location', 'rotation_quaternion', 'scale'):
                handle.keyframe_insert(data_path=path, frame=index)
    for layer in animation.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = 'LINEAR'
    bpy.context.scene.frame_set(0)
    return objects
