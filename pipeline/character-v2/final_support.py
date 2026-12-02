"""Frozen four-ready final-support selection with explicit whole-body root corrections."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('final_support_reference', HERE / 'shared_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED


def inventory():
    rows = [r for r in c.inventory() if c.k.PROFILES[r['id']].get('hangingSupport') or c.k.PROFILES[r['id']].get('wheelSupport')]
    if len(rows) != 5:
        raise ValueError('Final-support inventory changed')
    return rows


def plan():
    value = json.loads((HERE / 'final-support-plan.json').read_text())
    if len(value['results']) != 5 or {r['id'] for r in value['results']} != {r['id'] for r in inventory()}:
        raise ValueError('Final-support diagnostic inventory changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong final-support body')
    return value


def selection():
    ready = {r['id'] for r in plan()['results'] if r['status'] == 'virtual-preflight-pass-not-exported' and not r['failures']}
    return [r for r in inventory() if r['id'] in ready]


def root_for(exercise):
    row = next((r for r in plan()['results'] if r['id'] == exercise), None)
    if row is None or row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported':
        raise ValueError('Missing complete final-support preflight')
    value, bounds = row['rootY'], row['rootInterval']
    if not math.isfinite(value) or not bounds['lower'] <= value <= bounds['upper'] or abs(value) > .08:
        raise ValueError('Invalid declared final-support root correction')
    return value


def frames(exercise):
    result, root_y = c.frames(exercise), root_for(exercise)
    for frame in result:
        for name, joint in frame['joints'].items():
            if name != 'root':
                x, y, z = joint['position']
                joint['position'] = (x, y + root_y, z)
    return result


def equipment_frames(exercise):
    if not c.k.PROFILES[exercise].get('wheelSupport'):
        return []
    return [c.k.equipment_pose(c.legacy.BONES, f/30, exercise, c.legacy.pose)['wheel'] for f in range(121)]


def geometry(exercise):
    if not c.k.PROFILES[exercise].get('wheelSupport'):
        raise ValueError('Hanging support uses original rigid frame geometry')
    return c.legacy.barbell.geometry(c.legacy.final.WHEEL_SEGMENTS)


def markers(exercise):
    p = c.k.PROFILES[exercise]
    return {side: {'hand': (sign*.02, -.055, .005),
                   'target': (sign*p['hangingSupport']['span'], p['hangingSupport']['height'], p['hangingSupport']['z']) if p.get('hangingSupport') else (sign*.18, 0., 0.)}
            for side, sign in (('left', 1), ('right', -1))}


def support_geometry(exercise):
    result = []
    for instance in c.k.PROFILES[exercise].get('props', []):
        positions, normals, indices = c.legacy.props.geometry(instance['id'])
        result.append({**instance, 'positions': positions, 'normals': normals, 'indices': indices})
    return result


def inputs():
    result = s.inputs()
    for file in (HERE / 'catalog-v2-shared-loads-1').iterdir():
        if file.is_file():
            result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()


def grip_basis():
    return s.grip_basis()
