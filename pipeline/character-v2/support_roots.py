"""Declared analytic support-root and stationary-foot IK corrections; immutable body."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('support_roots_reference', HERE / 'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames
IDS = ('seated-knee-extension', 'step-up')


def plan():
    value = json.loads((HERE / 'support-root-plan.json').read_text())
    if len(value['results']) != 2 or {r['id'] for r in value['results']} != set(IDS):
        raise ValueError('Two-support correction identity changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong corrected support body')
    return value


def selection():
    ready = {r['id'] for r in plan()['results'] if not r['failures'] and r['status'] == 'virtual-preflight-pass-not-exported'}
    return [r for r in c.inventory() if r['id'] in ready]


def correction(exercise):
    value = next(r for r in plan()['results'] if r['id'] == exercise)
    root = value['rootY']
    if not math.isfinite(root) or not 0 < root < .08 or value['failures']:
        raise ValueError('No verified support correction')
    return root, value['pinRight']


def pinned_knee(hip, knee, foot, root):
    k = c.k
    start = k.add(hip, (0., root, 0.))
    target = foot
    upper, lower = math.dist(hip, knee), math.dist(knee, foot)
    distance = math.dist(start, target)
    if not abs(upper-lower) < distance < upper+lower:
        raise ValueError('Fixed-foot target unreachable')
    axis = k.scale(k.sub(target, start), 1/distance)
    pole = k.sub(k.add(knee, (0., root, 0.)), start)
    dot = sum(a*b for a, b in zip(pole, axis))
    pole = k.sub(pole, k.scale(axis, dot))
    length = math.sqrt(sum(x*x for x in pole))
    if length <= 1e-8:
        raise ValueError('Degenerate source bend plane')
    pole = k.scale(pole, 1/length)
    along = (upper*upper-lower*lower+distance*distance)/(2*distance)
    height = math.sqrt(upper*upper-along*along)
    return k.add(k.add(start, k.scale(axis, along)), k.scale(pole, height))


def frames(exercise):
    result = CANONICAL_FRAMES(exercise)
    root, pin = correction(exercise)
    k = c.k
    for frame in result:
        joints = frame['joints']
        if pin:
            h, n, f = (joints[name] for name in ('right_thigh', 'right_shin', 'right_foot'))
            hip, knee, foot = h['position'], n['position'], f['position']
            new_knee = pinned_knee(hip, knee, foot, root)
            h['rotation'] = k.multiply(k.align(k.sub(knee, hip), k.sub(new_knee, k.add(hip, (0., root, 0.)))), h['rotation'])
            n['rotation'] = k.multiply(k.align(k.sub(foot, knee), k.sub(foot, new_knee)), n['rotation'])
        for name, joint in joints.items():
            if name != 'root':
                joint['position'] = k.add(joint['position'], (0., root, 0.))
        if pin:
            n['position'], f['position'] = new_knee, foot
        # Retain original declared envelopes; assert corrective selection is unchanged.
        expected = c.pilot.corrective_weights(joints)
        if any(abs(expected[name]-frame['morphWeights'][name]) > 1e-12 for name in expected):
            raise ValueError('Stationary-foot IK changed the source morph envelope')
    return result


def rigid_geometry(exercise):
    return s.rigid_geometry(exercise)


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-support-roots-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
