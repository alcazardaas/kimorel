"""Declared shoulder-centred angular stance; no IK, body or source-profile edits."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('load_stance_reference', HERE / 'standing_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames
IDS = ('dumbbell-front-raise', 'dumbbell-lateral-raise', 'dumbbell-romanian-deadlift', 'dumbbell-triceps-kickback')


def corrected_frames(exercise, angle):
    if exercise not in IDS or not math.isfinite(angle) or not 0 <= angle <= math.pi/2:
        raise ValueError('Invalid angular stance declaration')
    frames = CANONICAL_FRAMES(exercise)
    k = c.k
    for frame in frames:
        joints = frame['joints']
        for side, sign in (('left', 1), ('right', -1)):
            q = k.axis_z(sign*angle)
            origin = joints[side+'_upper_arm']['position']
            for name in ('upper_arm', 'forearm', 'hand'):
                joint = joints[side+'_'+name]
                joint['position'] = k.add(origin, k.rotate(k.sub(joint['position'], origin), q))
                if name != 'hand':
                    joint['rotation'] = k.multiply(q, joint['rotation'])
        # Original envelopes deliberately remain original. Do not recalculate them
        # from a new shoulder plane and silently change source muscle choreography.
    return frames


def plan():
    value = json.loads((HERE / 'load-stance-plan-3.json').read_text())
    if len(value['results']) != 4 or {r['id'] for r in value['results']} != set(IDS):
        raise ValueError('Four-standing-load correction inventory changed')
    c.verify_hashes(c.ROOT, value['sources'])
    return value


def selection():
    ready = {r['id'] for r in plan()['results'] if not r['failures'] and r['status'] == 'virtual-preflight-pass-not-exported'}
    if ready != set(IDS):
        raise ValueError('All four standing stances require verified preflight')
    return [r for r in c.inventory() if r['id'] in ready]


def correction(exercise):
    row = next(r for r in plan()['results'] if r['id'] == exercise)
    if row['failures'] or row['angle'] is None:
        raise ValueError('No verified angular stance')
    lo, hi = row['allowed'][0]
    if row['angle'] != (lo+hi)/2 or not 0 < row['angle'] < row['maximum']:
        raise ValueError('Angular stance is not the declared analytic midpoint')
    return row['angle']


def frames(exercise):
    return corrected_frames(exercise, correction(exercise))


def grip_basis():
    return s.grip_basis()


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-load-stance-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
