"""One declared spine/root placement; original canonical morphs and exact segments."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('superman_reference', HERE/'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('superman',)
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE/'superman-plan.json').read_text())
    if value.get('schema') != 'kimorel.superman-plan/v1' or len(value.get('results', [])) != 1:
        raise ValueError('Exact superman plan required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported superman source')
    row = plan()['results'][0]
    root, pitch = row['rootY'], row['pitch']
    if (row['id'] != exercise or row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported'
            or row['morphReference'] != 'original-canonical-before-placement'
            or not math.isfinite(root) or abs(root) >= .08
            or not math.isfinite(pitch) or abs(pitch) >= .01
            or not row['rootInterval']['lower'] < root < row['rootInterval']['upper']
            or root != (row['rootInterval']['lower']+row['rootInterval']['upper'])/2):
        raise ValueError('No verified superman construction')
    return {'rootY': root, 'pitch': pitch, 'morphReference': row['morphReference']}


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if len(rows) != 1 or rows[0]['clip'] != 'rep' or rows[0]['kind'] != 'repetition':
        raise ValueError('Superman repetition identity changed')
    return rows


def corrected_frames(exercise, root, pitch):
    if exercise not in IDS or not math.isfinite(root) or abs(root) >= .08 or not math.isfinite(pitch) or abs(pitch) >= .01:
        raise ValueError('Invalid superman placement')
    result = CANONICAL_FRAMES(exercise)
    k = c.k
    bones = k.enhanced_bones(c.legacy.BONES) if k.PROFILES[exercise].get('rig') == 'upper-quarter-v2' else c.legacy.BONES
    for frame in result:
        original = frame['joints']
        pose = k.motion_pose(bones, frame['time'], exercise, c.legacy.pose)
        position, quaternion = pose[1]
        pose[1] = (k.add(position, (0., root, 0.)), quaternion)
        position, quaternion = pose.get(2, (None, k.IDENTITY))
        pose[2] = (position, k.multiply(quaternion, k.axis_x(pitch)))
        points, rotations = k.forward(bones, pose)
        frame['joints'] = {b[0]: {'position': points[i], 'rotation': rotations[i]} for i,b in enumerate(bones)}
        for i,b in enumerate(bones):
            if b[1] is not None and b[0] != 'pelvis':  # Declared root placement is not a limb segment.
                before = math.dist(original[b[0]]['position'], original[bones[b[1]][0]]['position'])
                after = math.dist(points[i], points[b[1]])
                if abs(before-after) > 1e-10:
                    raise ValueError('Source segment changed')
        # CANONICAL_FRAMES computed original envelopes before placement; retain exactly.
    return result


def frames(exercise):
    row = correction(exercise)
    return corrected_frames(exercise, row['rootY'], row['pitch'])


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-superman-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
