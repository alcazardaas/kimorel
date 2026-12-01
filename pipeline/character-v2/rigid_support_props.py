"""Blender rigid cuboid adapter; source geometry/instances, no human mutation."""
import bpy


def build_props(rows, point):
    result = []
    for row in rows:
        name = 'equipment_' + row['id']
        if bpy.data.objects.get(name):
            raise ValueError('Unexpected existing equipment identity')
        mesh = bpy.data.meshes.new(name + '-physical-cuboids')
        mesh.from_pydata([point(p) for p in row['positions']], [],
                         [row['indices'][i:i+3] for i in range(0, len(row['indices']), 3)])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = point(row['translation'])
        obj['kimorelRigidEquipment'] = row['id']
        result.append(obj)
    return result
