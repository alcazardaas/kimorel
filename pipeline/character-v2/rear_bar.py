"""Shared rear-bar source correction with exact original-plane arms and original morphs."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('rear_bar_shared_reference', HERE/'shared_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('barbell-back-squat', 'barbell-good-morning')
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE/'rear-bar-plan.json').read_text())
    if (value.get('schema') != 'kimorel.rear-bar-plan/v1' or value.get('selection') != list(IDS)
            or tuple(row['id'] for row in value.get('results', [])) != IDS):
        raise ValueError('Exact rear-bar inventory required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported rear-bar source')
    row = next(r for r in plan()['results'] if r['id'] == exercise)
    construction = row['construction']
    offset = construction['chestOffset']
    target = construction['targetDistance']
    witness = construction['witness']
    y,z = witness['point'][1:]
    distance = math.hypot(y,z)
    expected = [0., y*(distance-target)/distance, z*(distance-target)/distance]
    if (row['physical']['failures'] or row['physical']['status'] != 'virtual-preflight-pass-not-exported'
            or len(offset) != 3 or not all(math.isfinite(x) for x in offset)
            or target != (.012-.003+.012+.035)/2
            or math.dist(offset,expected)>1e-14
            or abs(witness['distance']-distance)>1e-14
            or row['morphReference'] != 'original-canonical-before-arm-IK'):
        raise ValueError('No verified rear-bar construction')
    return {'chestOffset': offset, 'morphReference': row['morphReference']}


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows) != IDS or any(r['clip'] != 'rep' or r['kind'] != 'repetition' for r in rows):
        raise ValueError('Rear-bar repetition identity changed')
    return rows


def exact_elbow(start,elbow,end,target):
    k = c.k
    upper,lower,distance = math.dist(start,elbow),math.dist(elbow,end),math.dist(start,target)
    if not abs(upper-lower)<distance<upper+lower:
        raise ValueError('Rear-bar hand target unreachable')
    axis = k.scale(k.sub(target,start),1/distance)
    pole = k.sub(elbow,start)
    pole = k.sub(pole,k.scale(axis,k.dot(pole,axis)))
    norm = math.sqrt(k.dot(pole,pole))
    if norm<=1e-8:
        raise ValueError('Degenerate original arm plane')
    pole = k.scale(pole,1/norm)
    along = (upper*upper-lower*lower+distance*distance)/(2*distance)
    height = math.sqrt(upper*upper-along*along)
    return k.add(k.add(start,k.scale(axis,along)),k.scale(pole,height))


def frames(exercise):
    offset = correction(exercise)['chestOffset']
    result,k = CANONICAL_FRAMES(exercise),c.k
    for frame in result:
        joints = frame['joints']
        shift = k.rotate(offset,joints['chest']['rotation'])
        for side in ('left','right'):
            h,e,w = (joints[side+'_'+name] for name in ('upper_arm','forearm','hand'))
            target = k.add(w['position'],shift)
            new_elbow = exact_elbow(h['position'],e['position'],w['position'],target)
            h['rotation'] = k.multiply(k.align(k.sub(e['position'],h['position']),k.sub(new_elbow,h['position'])),h['rotation'])
            e['rotation'] = k.multiply(k.align(k.sub(w['position'],e['position']),k.sub(target,new_elbow)),e['rotation'])
            e['position'],w['position'] = new_elbow,target
        # ORIGINAL pre-IK morph weights remain untouched.
    return result


def equipment_frames(exercise):
    offset,k = correction(exercise)['chestOffset'],c.k
    original = CANONICAL_FRAMES(exercise)
    result = []
    for i,frame in enumerate(original):
        value = k.equipment_pose(c.legacy.BONES,i/30,exercise,c.legacy.pose)['barbell']
        shift = k.rotate(offset,frame['joints']['chest']['rotation'])
        result.append({'translation':k.add(k.add(value['translation'],c.ROOT_OFFSET),shift),'rotation':value['rotation']})
    return result


def geometry(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported rear-bar geometry')
    return s.geometry(exercise)


def markers(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported rear-bar markers')
    return s.markers(exercise)


def grip_basis():return s.grip_basis()
def active_positions():return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-rear-bar-1':
            result.update({file.relative_to(c.ROOT).as_posix():c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
