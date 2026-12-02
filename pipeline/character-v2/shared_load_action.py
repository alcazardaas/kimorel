"""Independent physical bars, bone-parent palm markers and immutable source equipment poses."""
import bpy
from mathutils import Matrix


def physical_mesh(name, geometry, point):
    positions, _, indices = geometry
    data = bpy.data.meshes.new(name + '-closed-source-geometry')
    data.from_pydata([point(v) for v in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    material = bpy.data.materials.new(name + '-visible-physical-surface')
    material.diffuse_color = (.09, .11, .13, 1.)
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj['kimorelLoadKind'] = name
    return obj


def action(a, helper, mesh, rig, exercise):
    p, c = a.p, helper.c
    profile = c.k.PROFILES[exercise]
    kind = 'landmine' if profile.get('landminePivot') else 'barbell'
    load = physical_mesh(kind, helper.geometry(exercise), p.point)
    markers, passive = {}, []
    for side, values in helper.markers(exercise).items():
        own = bpy.data.objects.new('landmine_distal_grip' if kind == 'landmine' else side + '_bar_grip', None)
        bpy.context.collection.objects.link(own)
        own.parent, own.location = load, p.point(values['load'])
        passive.append(own)
        hand = bpy.data.objects.new(side + '_hand_' + ('landmine_grip' if kind == 'landmine' else 'bar_grip'), None)
        bpy.context.collection.objects.link(hand)
        hand.parent, hand.parent_type, hand.parent_bone = rig, 'BONE', side + '_hand'
        markers[side] = hand
    if profile.get('barPad'):
        pad = physical_mesh('barbell_pad', c.legacy.barbell.geometry(c.legacy.barbell.PAD), p.point)
        pad.parent = load
        passive.append(pad)
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = 30, 0, 120
    animation = bpy.data.actions.new(profile.get('clip', 'rep'))
    animation.use_fake_user = True
    for owner in (rig, mesh.data.shape_keys, load, *markers.values()):
        owner.animation_data_create().action = animation
        owner.animation_data.action_slot = animation.slots.new(owner.id_type, owner.name)
    hands = tuple(markers)
    grip = {name: Matrix(tuple(tuple(values[col*4+row] for col in range(4)) for row in range(4)))
            for name, values in helper.grip_basis().items() if name.split('_')[0] in hands}
    equipment = helper.equipment_frames(exercise)
    for index, frame in enumerate(helper.frames(exercise)):
        scene.frame_set(index)
        p.desired_pose(rig, frame, grip, c.ROOT_OFFSET)
        for bone in rig.pose.bones:
            bone.rotation_mode = 'QUATERNION'
            for path in ('location', 'rotation_quaternion', 'scale'):
                bone.keyframe_insert(data_path=path, frame=index)
        for name, value in frame['morphWeights'].items():
            key = mesh.data.shape_keys.key_blocks[name]
            key.value = value
            key.keyframe_insert(data_path='value', frame=index)
        value = equipment[index]
        load.matrix_world = Matrix.Translation(p.point(value['translation'])) @ p.rotation(value['rotation'])
        load.rotation_mode = 'QUATERNION'
        for path in ('location', 'rotation_quaternion'):
            load.keyframe_insert(data_path=path, frame=index)
        for side, marker in markers.items():
            hand = frame['joints'][side + '_hand']
            center = c.k.add(c.k.add(hand['position'], c.ROOT_OFFSET), c.k.rotate(helper.markers(exercise)[side]['hand'], hand['rotation']))
            desired_marker = Matrix.Translation(p.point(center)) @ p.rotation(hand['rotation'])
            marker.matrix_world = desired_marker
            marker.rotation_mode = 'QUATERNION'
            for path in ('location', 'rotation_quaternion', 'scale'):
                marker.keyframe_insert(data_path=path, frame=index)
            bpy.context.view_layer.update()
            if ((marker.matrix_world.translation - desired_marker.translation).length > 2e-5 or
                    1 - abs(marker.matrix_world.to_quaternion().normalized().dot(desired_marker.to_quaternion().normalized())) > 2e-5):
                raise ValueError('Bone-parent physical palm marker lost canonical world transform')
    for layer in animation.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = 'LINEAR'
    keys = mesh.data.shape_keys
    track = keys.animation_data.nla_tracks.new()
    track.name = profile.get('clip', 'rep')
    nla = track.strips.new(track.name, 0, animation)
    nla.action_slot = keys.animation_data.action_slot
    track.mute = True
    keys.animation_data.action = None
    scene.frame_set(0)
    return [load, *passive, *markers.values()]
