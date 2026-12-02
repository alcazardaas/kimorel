"""Original unit tube, independent endpoint rig, and immutable canonical trajectories."""
import bpy
from mathutils import Matrix


def action(a, helper, mesh, rig, exercise):
    p, c = a.p, helper.c
    positions, normals, indices = c.legacy.band.geometry()
    data = bpy.data.meshes.new('original-elastic-tube')
    data.from_pydata([p.point(v) for v in positions], [], [indices[i:i+3] for i in range(0, len(indices), 3)])
    for polygon in data.polygons:
        polygon.use_smooth = True
    data.update()
    if not hasattr(data, 'normals_split_custom_set_from_vertices'):
        raise ValueError('Pinned Blender custom normal API unavailable')
    data.normals_split_custom_set_from_vertices([p.point(n) for n in normals])
    tube = bpy.data.objects.new('elastic_band', data)
    bpy.context.collection.objects.link(tube)
    material = bpy.data.materials.new('visible-original-elastic-band')
    material.diffuse_color = (.12, .32, .62, 1.)
    data.materials.append(material)
    armature = bpy.data.armatures.new('independent-band-endpoints')
    band_rig = bpy.data.objects.new('band_rig', armature)
    bpy.context.collection.objects.link(band_rig)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = band_rig
    band_rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for i in range(2):
        bone = armature.edit_bones.new('band_endpoint_' + str(i))
        bone.head, bone.tail = p.point((i, 0, 0)), p.point((i, .1, 0))
    bpy.ops.object.mode_set(mode='OBJECT')
    groups = [tube.vertex_groups.new(name='band_endpoint_' + str(i)) for i in range(2)]
    for index, (x, _, _) in enumerate(positions):
        for group, value in zip(groups, (1-x, x)):
            if value > 0:
                group.add([index], value, 'REPLACE')
    modifier = tube.modifiers.new('original-two-endpoint-skin', 'ARMATURE')
    modifier.object = band_rig
    tube.parent = band_rig
    tube.matrix_parent_inverse = Matrix.Identity(4)
    tube.matrix_basis = Matrix.Identity(4)
    if tube.parent is not band_rig or band_rig.parent is not None or any(abs(v-Matrix.Identity(4)[r][c]) > 1e-12 for r, row in enumerate(band_rig.matrix_world) for c, v in enumerate(row)):
        raise ValueError('Band must bind only to its independent identity armature')
    markers = {}
    for side in helper.hands(exercise):
        marker = bpy.data.objects.new(side + '_hand_band_grip', None)
        bpy.context.collection.objects.link(marker)
        marker.parent, marker.parent_type, marker.parent_bone = rig, 'BONE', side + '_hand'
        markers[side] = marker
    animation = bpy.data.actions.new('rep')
    animation.use_fake_user = True
    for owner in (rig, mesh.data.shape_keys, band_rig, *markers.values()):
        owner.animation_data_create().action = animation
        owner.animation_data.action_slot = animation.slots.new(owner.id_type, owner.name)
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = 30, 0, 120
    grip = {name: Matrix(tuple(tuple(values[col*4+row] for col in range(4)) for row in range(4)))
            for name, values in helper.grip_basis().items() if name.split('_')[0] in markers}
    for index, (frame, ends) in enumerate(zip(helper.frames(exercise), helper.equipment_frames(exercise))):
        scene.frame_set(index)
        p.desired_pose(rig, frame, grip, c.ROOT_OFFSET)
        rotation = c.k.align((1, 0, 0), c.k.sub(ends['end'], ends['start']))
        for i, key in enumerate(('start', 'end')):
            bone = armature.bones['band_endpoint_' + str(i)]
            desired = Matrix.Translation(p.point(ends[key])) @ p.rotation(rotation) @ bone.matrix_local.to_quaternion().to_matrix().to_4x4()
            band_rig.pose.bones[bone.name].matrix_basis = bone.matrix_local.inverted() @ desired
        for owner in (rig, band_rig):
            for bone in owner.pose.bones:
                bone.rotation_mode = 'QUATERNION'
                for path in ('location', 'rotation_quaternion', 'scale'):
                    bone.keyframe_insert(data_path=path, frame=index)
        for name, value in frame['morphWeights'].items():
            key = mesh.data.shape_keys.key_blocks[name]
            key.value = value
            key.keyframe_insert(data_path='value', frame=index)
        for side, marker in markers.items():
            hand = frame['joints'][side + '_hand']
            offset = (.02 if side == 'left' else -.02, -.055, .005)
            center = c.k.add(c.k.add(hand['position'], c.ROOT_OFFSET), c.k.rotate(offset, hand['rotation']))
            desired = Matrix.Translation(p.point(center)) @ p.rotation(hand['rotation'])
            marker.matrix_world = desired
            marker.rotation_mode = 'QUATERNION'
            for path in ('location', 'rotation_quaternion', 'scale'):
                marker.keyframe_insert(data_path=path, frame=index)
            bpy.context.view_layer.update()
            if (marker.matrix_world.translation-desired.translation).length > 2e-5:
                raise ValueError('Band palm marker lost canonical world transform')
    for layer in animation.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = 'LINEAR'
    keys = mesh.data.shape_keys
    track = keys.animation_data.nla_tracks.new()
    track.name = 'rep'
    nla = track.strips.new('rep', 0, animation)
    nla.action_slot = keys.animation_data.action_slot
    track.mute = True
    keys.animation_data.action = None
    scene.frame_set(0)
    return [tube, band_rig, *markers.values()]
