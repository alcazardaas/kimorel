"""Reuse frozen tube/marker/solid construction; only the declared cuff center moves."""
import importlib.util
from pathlib import Path
import bpy
from mathutils import Matrix
HERE=Path(__file__).resolve().parent


def load(name):
    spec=importlib.util.spec_from_file_location('hamstring_cuff_action_'+name,HERE/(name+'.py'))
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value


def action(a,helper,mesh,rig,exercise):
    objects=load('band_attachment_action').action(a,helper,mesh,rig,exercise)
    cuff=bpy.data.objects['band_strap_0'];declaration=helper.correction(exercise)
    attachment=helper.c.k.PROFILES[exercise]['elasticBand']['attachments'][0]
    for i,frame in enumerate(helper.frames(exercise)):
        bpy.context.scene.frame_set(i)
        joint=frame['joints'][attachment['bone']]
        center=helper.c.k.add(helper.c.k.add(joint['position'],helper.c.ROOT_OFFSET),helper.c.k.rotate(declaration['cuffCenter'],joint['rotation']))
        desired=Matrix.Translation(a.p.point(center))@a.p.rotation(joint['rotation'])
        cuff.matrix_world=desired;cuff.rotation_mode='QUATERNION';bpy.context.view_layer.update()
        if max(abs(cuff.matrix_world[r][col]-desired[r][col])for r in range(4)for col in range(4))>2e-5:
            raise ValueError('Declared cuff center lost canonical world frame')
        for path in ('location','rotation_quaternion','scale'):cuff.keyframe_insert(data_path=path,frame=i)
    bpy.context.scene.frame_set(0)
    return objects
