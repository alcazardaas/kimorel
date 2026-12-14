"""Measured hip-thrust uniform body/bar root correction; fixed original bench."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('hip_thrust_shared_reference', HERE/'shared_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('hip-thrust',)
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE/'hip-thrust-plan.json').read_text())
    if value.get('schema') != 'kimorel.hip-thrust-plan/v1' or value.get('selection') != list(IDS) or [r['id'] for r in value.get('results', [])] != list(IDS):
        raise ValueError('Exact hip-thrust inventory required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported hip-thrust source')
    row = plan()['results'][0]
    construction = row['construction']
    intervals = construction['feasible']
    root = construction['rootY']
    if (len(intervals) != 1 or len(intervals[0]) != 2 or not all(math.isfinite(x) for x in [root,*intervals[0]])
            or not -.08 <= intervals[0][0] < intervals[0][1] <= .08 or root != sum(intervals[0])/2
            or row['physical']['rootY'] != root
            or construction['samples'] != 121 or len(construction['contact']) != 121
            or row['physical']['failures'] or row['physical']['status'] != 'virtual-preflight-pass-not-exported'
            or row['morphReference'] != 'original-canonical-unmodified'):
        raise ValueError('No verified hip-thrust construction')
    return {'rootY':root,'morphReference':row['morphReference']}


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows) != IDS or any(r['clip'] != 'rep' or r['kind'] != 'repetition' for r in rows):
        raise ValueError('Hip-thrust repetition identity changed')
    return rows


def frames(exercise):
    root = correction(exercise)['rootY']
    result = CANONICAL_FRAMES(exercise)
    for frame in result:
        for name,joint in frame['joints'].items():
            if name != 'root':
                x,y,z = joint['position']
                joint['position'] = (x,y+root,z)
    return result


def equipment_frames(exercise):
    root = correction(exercise)['rootY']
    result = []
    for i in range(121):
        value = c.k.equipment_pose(c.legacy.BONES,i/30,exercise,c.legacy.pose)['barbell']
        x,y,z = c.k.add(value['translation'],c.ROOT_OFFSET)
        result.append({'translation':(x,y+root,z),'rotation':value['rotation']})
    return result


def geometry(exercise):
    correction(exercise)
    return s.geometry(exercise)


def markers(exercise):
    correction(exercise)
    return s.markers(exercise)


def support_geometry(exercise):
    correction(exercise)
    return s.support_geometry(exercise)


def grip_basis():return s.grip_basis()
def active_positions():return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-hip-thrust-1':
            result.update({file.relative_to(c.ROOT).as_posix():c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
