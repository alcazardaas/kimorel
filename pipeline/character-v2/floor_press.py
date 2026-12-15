"""Measured floor support and exact-endpoint elbow planes; original morphs and grips."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location('floor_press_reference_' + name, HERE / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


s, b = load('supported_loads'), load('bench_press')
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('dumbbell-floor-press',)
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE / 'floor-press-plan.json').read_text())
    if (value.get('schema') != 'kimorel.floor-press-plan/v1'
            or value.get('selection') != list(IDS)
            or [r['id'] for r in value.get('results', [])] != list(IDS)):
        raise ValueError('Exact floor-press inventory required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable floor-press body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported floor-press source')
    row = plan()['results'][0]
    angles = [row['spineX'], row['neckX']]
    if (not all(math.isfinite(x) and abs(x) <= .25 for x in angles)
            or not math.isfinite(row['rootY']) or abs(row['rootY']) >= .08
            or set(row['armPlane']) != {'left', 'right'}
            or not all(math.isfinite(x) and abs(x) <= math.pi for x in row['armPlane'].values())
            or row['arms']['reserveMeters'] != .00002
            or len(row['arms']['phases']) != 121 or len(row['torso']['phases']) != 121
            or row['physical']['failures'] or row['status'] != 'virtual-preflight-pass-not-exported'
            or row['morphReference'] != 'original-canonical-before-placement-arm-plane'):
        raise ValueError('No verified floor-press construction')
    if row['rootY'] != -.008 - row['original']['minimumSkinY'] + .00002:
        raise ValueError('Floor-press minimum original-floor root changed')
    if row['spineX'] != min((x for r in row['torso']['intervals'] for x in r), key=abs):
        raise ValueError('Floor-press measured torso selection changed')
    expected_neck = (0 if any(a <= 0 <= z for a, z in row['neckIntervals']) else
                     min((x for r in row['neckIntervals'] for x in r), key=abs))
    if row['neckX'] != expected_neck:
        raise ValueError('Floor-press original-nearest neck selection changed')
    for side in ('left', 'right'):
        intervals = row['arms']['intervals'][side]
        nearest = min(intervals, key=lambda x: min(abs(x[0]), abs(x[1])))
        if row['armPlane'][side] != sum(nearest) / 2:
            raise ValueError('Floor-press arm interval selection changed')
    return {name: row[name] for name in ('rootY', 'spineX', 'neckX', 'armPlane', 'morphReference')}


def corrected(frame, row):
    # Reuse only the frozen constant-length chest/head arcs, not its inventory/plan.
    b.corrected(frame, row)
    k, joints = c.k, frame['joints']
    for side in ('left', 'right'):
        shoulder, elbow, hand = [joints[side + '_' + name] for name in ('upper_arm', 'forearm', 'hand')]
        axis = k.sub(hand['position'], shoulder['position'])
        length = math.sqrt(sum(x * x for x in axis))
        if length <= 0:
            raise ValueError('Degenerate original arm endpoint axis')
        angle = row['armPlane'][side]
        q = tuple(x / length * math.sin(angle / 2) for x in axis) + (math.cos(angle / 2),)
        elbow['position'] = k.add(shoulder['position'], k.rotate(k.sub(elbow['position'], shoulder['position']), q))
        shoulder['rotation'] = k.multiply(q, shoulder['rotation'])
        elbow['rotation'] = k.multiply(q, elbow['rotation'])
    for joint in joints.values():
        joint['position'] = k.add(joint['position'], (0, row['rootY'], 0))
    return frame


def frames(exercise):
    row = correction(exercise)
    return [corrected(frame, row) for frame in CANONICAL_FRAMES(exercise)]


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows) != IDS or any(r['clip'] != 'rep' or r['kind'] != 'repetition' for r in rows):
        raise ValueError('Floor-press repetition identity changed')
    return rows


def support_geometry(exercise):
    correction(exercise)
    if c.k.PROFILES[exercise].get('props'):
        raise ValueError('Floor press must not introduce a support prop')
    return []


def grip_basis():
    return s.grip_basis()


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-floor-press-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
