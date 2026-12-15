"""Floor press: unchanged dumbbells, original grip offsets and declared helper frames."""
import bpy
from mathutils import Matrix


def action(a, helper, mesh, rig, exercise):
    p, c = a.p, helper.c
    profile = c.k.PROFILES[exercise]
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = 30, 0, 120
    animation = bpy.data.actions.new(profile.get('clip', 'rep'))
    animation.use_fake_user = True
    positions, _, indices = c.legacy.dumbbell_geometry()
    data = bpy.data.meshes.new('source-closed-twelve-sided-dumbbell')
    data.from_pydata([p.point(v) for v in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    material = bpy.data.materials.new('visible-rigid-dumbbell')
    material.diffuse_color = (.09, .11, .13, 1.)
    data.materials.append(material)
    props = []
    hands = profile.get('equipmentHands', ['left', 'right'])
    for side in hands:
        obj = bpy.data.objects.new(side + '_hand_dumbbell', data)
        bpy.context.collection.objects.link(obj)
        obj['kimorelLoadKind'], obj['kimorelLoadSide'] = 'dumbbell', side
        props.append(obj)
    for owner in (rig, mesh.data.shape_keys, *props):
        owner.animation_data_create().action = animation
        owner.animation_data.action_slot = animation.slots.new(owner.id_type, owner.name)
    grip = {name: Matrix(tuple(tuple(values[col*4+row] for col in range(4)) for row in range(4)))
            for name, values in helper.grip_basis().items() if name.split('_')[0] in hands}
    for index, frame in enumerate(helper.frames(exercise)):
        if c.k.equipment_pose(c.legacy.BONES, frame['time'], exercise, c.legacy.pose):
            raise ValueError('Independent moving equipment requires its own adapter')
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
        for obj, side in zip(props, hands):
            hand = frame['joints'][side + '_hand']
            center = c.k.add(c.k.add(hand['position'], c.ROOT_OFFSET), c.k.rotate((.02 if side == 'left' else -.02, -.055, .005), hand['rotation']))
            obj.matrix_world = Matrix.Translation(p.point(center)) @ p.rotation(hand['rotation'])
            obj.rotation_mode = 'QUATERNION'
            for path in ('location', 'rotation_quaternion'):
                obj.keyframe_insert(data_path=path, frame=index)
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
    return props
