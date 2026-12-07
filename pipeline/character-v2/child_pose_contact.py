"""One fixed-source bilateral WORLD foot-pitch/root construction; immutable body."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('child_pose_support_reference', HERE / 'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames
IDS = ('childs-pose',)


def plan():
    value = json.loads((HERE / 'child-pose-plan.json').read_text())
    if len(value['results']) != 1 or tuple(row['id'] for row in value['results']) != IDS:
        raise ValueError('Child pose identity changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported child pose source')
    row = plan()['results'][0]
    pitch, root = row['footPitch'], row['rootY']
    if (row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported'
            or not math.isfinite(pitch) or not math.pi < pitch < 1.5*math.pi
            or not math.isfinite(root) or not row['rootInterval']['lower'] < root < row['rootInterval']['upper']
            or not any(a < pitch < b for a, b in row['allowed'])):
        raise ValueError('No verified child pose construction')
    return {'footPitch': pitch, 'rootY': root}


def selection():
    rows = [row for row in c.inventory() if row['id'] in IDS and correction(row['id'])]
    if len(rows) != 1 or rows[0]['kind'] != 'hold' or rows[0]['clip'] != 'hold':
        raise ValueError('Child pose hold identity changed')
    return rows


def frames(exercise):
    result = CANONICAL_FRAMES(exercise)
    selected = correction(exercise)
    k = c.k
    for frame in result:
        for name, joint in frame['joints'].items():
            if name != 'root':
                point = joint['position']
                joint['position'] = (point[0], point[1]+selected['rootY'], point[2])
            if name in ('left_foot', 'right_foot'):
                joint['rotation'] = k.multiply(k.axis_x(selected['footPitch']-math.pi), joint['rotation'])
        expected = c.pilot.corrective_weights(frame['joints'])
        if any(abs(expected[name]-frame['morphWeights'][name]) > 1e-12 for name in expected):
            raise ValueError('Child foot/root changed original hip/shoulder morph inputs')
    return result


def rigid_geometry(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported child pose source')
    return s.rigid_geometry(exercise)


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-child-pose-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
