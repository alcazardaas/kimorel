"""Frozen five-ready shared-load selection with explicit whole-body root corrections."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('shared_loads_reference', HERE / 'standing_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED


def inventory():
    rows = [r for r in c.inventory() if c.k.PROFILES[r['id']].get('sharedBar') or c.k.PROFILES[r['id']].get('landminePivot')]
    if len(rows) != 10:
        raise ValueError('Shared-load inventory changed')
    return rows


def plan():
    value = json.loads((HERE / 'shared-load-plan.json').read_text())
    if len(value['results']) != 10 or {r['id'] for r in value['results']} != {r['id'] for r in inventory()}:
        raise ValueError('Shared-load diagnostic inventory changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong shared-load body')
    return value


def selection():
    ready = {r['id'] for r in plan()['results'] if r['status'] == 'virtual-preflight-pass-not-exported' and not r['failures']}
    return [r for r in inventory() if r['id'] in ready]


def root_for(exercise):
    row = next((r for r in plan()['results'] if r['id'] == exercise), None)
    if row is None or row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported':
        raise ValueError('Missing complete shared-load preflight')
    value, bounds = row['rootY'], row['rootInterval']
    if not math.isfinite(value) or not bounds['lower'] <= value <= bounds['upper'] or abs(value) > .08:
        raise ValueError('Invalid declared shared-load root correction')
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
    profile = c.k.PROFILES[exercise]
    kind = 'landmine' if profile.get('landminePivot') else 'barbell'
    result = []
    root_y = root_for(exercise)
    for f in range(121):
        value = c.k.equipment_pose(c.legacy.BONES, f/30, exercise, c.legacy.pose)[kind]
        x, y, z = value['translation']
        if kind == 'barbell':
            y += c.ROOT_OFFSET[1] + root_y
        result.append({'translation': (x, y, z), 'rotation': value['rotation']})
    return result


def geometry(exercise):
    p = c.k.PROFILES[exercise]
    return c.legacy.barbell.geometry(c.legacy.landmine.SEGMENTS) if p.get('landminePivot') else c.legacy.barbell.geometry()


def markers(exercise):
    p = c.k.PROFILES[exercise]
    if p.get('landminePivot'):
        return {'right': {'hand': (-.02, -.055, .005), 'load': tuple(c.legacy.landmine.GRIP)}}
    span = p.get('barGripSpan', c.legacy.barbell.GRIP_SPAN)
    return {side: {'hand': (sign*.02, -.055, .005), 'load': (sign*span, 0., 0.)}
            for side, sign in (('left', 1), ('right', -1))}


def support_geometry(exercise):
    result = []
    for instance in c.k.PROFILES[exercise].get('props', []):
        positions, normals, indices = c.legacy.props.geometry(instance['id'])
        result.append({**instance, 'positions': positions, 'normals': normals, 'indices': indices})
    return result


def inputs():
    result = s.inputs()
    for file in (HERE / 'catalog-v2-standing-loads-1').iterdir():
        if file.is_file():
            result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()


def grip_basis():
    return s.grip_basis()
