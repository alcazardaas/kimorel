"""One fixed-knee shin-sphere equator construction; immutable native body."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('support_coupled_reference', HERE / 'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames
IDS = ('half-kneeling-hip-flexor-stretch',)


def plan():
    value = json.loads((HERE / 'support-coupled-plan.json').read_text())
    if len(value['results']) != 1 or tuple(row['id'] for row in value['results']) != IDS:
        raise ValueError('Coupled support identity changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported coupled source')
    row = plan()['results'][0]
    pitch = row['footPitch']
    if (row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported'
            or row['ankleHeightMode'] != 'fixed-knee-shin-sphere-equator'
            or not math.isfinite(pitch) or not math.pi < pitch < 1.5*math.pi
            or not any(a < pitch < b for a, b in row['allowed'])):
        raise ValueError('No verified coupled construction')
    return {'footPitch': pitch, 'ankleHeightMode': row['ankleHeightMode']}


def selection():
    return [row for row in c.inventory() if row['id'] in IDS and correction(row['id'])]


def frames(exercise):
    result = CANONICAL_FRAMES(exercise)
    pitch = correction(exercise)['footPitch']
    k = c.k
    for frame in result:
        joints = frame['joints']
        knee, foot = joints['right_shin'], joints['right_foot']
        old = foot['position']
        if old[2] >= knee['position'][2]:
            raise ValueError('Original posterior ankle branch changed')
        length = math.dist(knee['position'], old)
        position = (knee['position'][0], knee['position'][1], knee['position'][2]-length)
        knee['rotation'] = k.multiply(k.align(k.sub(old, knee['position']), k.sub(position, knee['position'])), knee['rotation'])
        foot['position'] = position
        foot['rotation'] = k.multiply(k.axis_x(pitch-math.pi), foot['rotation'])
        expected = c.pilot.corrective_weights(joints)
        if any(abs(expected[name]-frame['morphWeights'][name]) > 1e-12 for name in expected):
            raise ValueError('Coupled shin/foot changed original hip/shoulder morph inputs')
    return result


def rigid_geometry(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported coupled source')
    return s.rigid_geometry(exercise)


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-support-coupled-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
