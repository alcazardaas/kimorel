"""Shared stationary-back placement; immutable body and original pre-IK envelopes."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('stationary_pinned_reference', HERE/'pike_contact.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
c, BODY, DERIVED = p.c, p.BODY, p.DERIVED
IDS = ('straight-leg-raise', 'supine-heel-slide')
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE/'stationary-back-plan.json').read_text())
    if (value.get('schema') != 'kimorel.stationary-back-plan/v1' or value.get('selection') != list(IDS)
            or tuple(row['id'] for row in value.get('results', [])) != IDS):
        raise ValueError('Exact stationary-back inventory required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported stationary-back source')
    row = next(r for r in plan()['results'] if r['id'] == exercise)
    root, pitch = row['rootY'], row['spineX']
    angular = row['angularConstruction']['intervals']
    chosen = min(angular, key=lambda arc: abs((arc[0]+arc[1])/2))
    interval = row['constructionInterval']
    if (row['construction'] != 'complete-trigonometric-torso-interval-root-midpoint'
            or row['status'] != 'virtual-preflight-pass-not-exported' or row['physical']['failures']
            or not math.isfinite(root) or abs(root) >= .08
            or not math.isfinite(pitch) or abs(pitch) >= .25
            or pitch != (chosen[0]+chosen[1])/2
            or root != (interval['lower']+interval['upper'])/2
            or row['morphReference'] != 'original-canonical-before-placement-IK'):
        raise ValueError('No verified stationary-back construction')
    return {'rootY': root, 'spineX': pitch, 'construction': row['construction'],
            'morphReference': row['morphReference']}


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows) != IDS or any(r['clip'] != 'rep' or r['kind'] != 'repetition' for r in rows):
        raise ValueError('Stationary-back repetition identity changed')
    return rows


def frames(exercise):
    row = correction(exercise)
    result = CANONICAL_FRAMES(exercise)
    k, bones = c.k, c.legacy.BONES
    for frame in result:
        original = frame['joints']
        pose = k.motion_pose(bones, frame['time'], exercise, c.legacy.pose)
        translation, rotation = pose.get(2, (None, k.IDENTITY))
        pose[2] = (translation, k.multiply(rotation, k.axis_x(row['spineX'])))
        positions, rotations = k.forward(bones, pose)
        joints = {bone[0]: {'position': positions[i], 'rotation': rotations[i]} for i, bone in enumerate(bones)}
        chains = []
        if exercise == 'supine-heel-slide':
            for side in ('left', 'right'):
                h,n,f = (original[side+'_'+name] for name in ('thigh','shin','foot'))
                hip,knee,foot = h['position'],n['position'],f['position']
                new_knee = p.pinned_knee(hip,knee,foot,row['rootY'])
                joints[side+'_thigh']['rotation'] = k.multiply(k.align(k.sub(knee,hip),k.sub(new_knee,k.add(hip,(0.,row['rootY'],0.)))),h['rotation'])
                joints[side+'_shin']['rotation'] = k.multiply(k.align(k.sub(foot,knee),k.sub(foot,new_knee)),n['rotation'])
                chains.append((side,new_knee,foot))
        for name,joint in joints.items():
            if name != 'root':
                joint['position'] = k.add(joint['position'],(0.,row['rootY'],0.))
        for side,new_knee,foot in chains:
            joints[side+'_shin']['position'] = new_knee
            joints[side+'_foot'] = dict(original[side+'_foot'])
        frame['joints'] = joints
        frame['markers'] = {name:k.add(point,(0.,row['rootY'],0.)) for name,point in frame['markers'].items()}
        # Morph weights remain those computed from ORIGINAL canonical frames.
    return result


def active_positions():
    return p.active_positions()


def inputs():
    result = p.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-stationary-back-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
