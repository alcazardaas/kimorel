"""One exact bilateral pinned-ankle source correction; ORIGINAL canonical morph reference."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('pike_support_reference', HERE / 'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames
IDS = ('pike-push-up',)


def plan():
    value = json.loads((HERE / 'pike-plan.json').read_text())
    if len(value['results']) != 1 or tuple(row['id'] for row in value['results']) != IDS:
        raise ValueError('Pike identity changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported pike source')
    row = plan()['results'][0]
    root = row['rootY']
    if (row['failures'] or row['status'] != 'virtual-preflight-pass-not-exported'
            or not math.isfinite(root) or not root < 0
            or not row['rootInterval']['lower'] < root < row['rootInterval']['upper']
            or root != (row['rootInterval']['lower']+row['rootInterval']['upper'])/2
            or row['morphReference'] != 'original-canonical-before-IK'):
        raise ValueError('No verified pike construction')
    return {'rootY': root, 'morphReference': row['morphReference']}



def selection():
    rows = [row for row in c.inventory() if row['id'] in IDS and correction(row['id'])]
    if len(rows) != 1 or rows[0]['kind'] != 'repetition' or rows[0]['clip'] != 'rep':
        raise ValueError('Pike repetition identity changed')
    return rows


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



def corrected_frames(exercise, root):
    if exercise not in IDS or not math.isfinite(root) or root > 0:
        raise ValueError('Invalid pike source correction')
    result = CANONICAL_FRAMES(exercise)
    k = c.k
    for frame in result:
        joints = frame['joints']
        chains = []
        for side in ('left', 'right'):
            h,n,f = (joints[side+'_'+name] for name in ('thigh','shin','foot'))
            hip,knee,foot = h['position'],n['position'],f['position']
            new_knee = pinned_knee(hip,knee,foot,root)
            h['rotation'] = k.multiply(k.align(k.sub(knee,hip),k.sub(new_knee,k.add(hip,(0.,root,0.)))),h['rotation'])
            n['rotation'] = k.multiply(k.align(k.sub(foot,knee),k.sub(foot,new_knee)),n['rotation'])
            chains.append((n,f,new_knee,foot))
        for name,joint in joints.items():
            if name != 'root':
                joint['position'] = k.add(joint['position'],(0.,root,0.))
        for n,f,new_knee,foot in chains:
            n['position'],f['position'] = new_knee,foot
        # ORIGINAL-MORPH-REFERENCE contract: c.frames computed envelopes BEFORE IK.
        # Do not recompute the hip envelope from corrected thigh rotations.
    return result


def frames(exercise):
    return corrected_frames(exercise, correction(exercise)['rootY'])


def rigid_geometry(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported pike source')
    return s.rigid_geometry(exercise)


def active_positions():
    return s.active_positions()


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-pike-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
