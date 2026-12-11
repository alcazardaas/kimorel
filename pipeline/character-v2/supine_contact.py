"""Shared sacrum-supine declarations; original morphs precede root/optional leg IK."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('supine_pinned_reference', HERE/'pike_contact.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
c, BODY, DERIVED = p.c, p.BODY, p.DERIVED
IDS = ('bicycle-crunch', 'curl-up')
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads((HERE/'supine-plan.json').read_text())
    if (value.get('schema') != 'kimorel.supine-plan/v1' or value.get('selection') != list(IDS)
            or tuple(row['id'] for row in value.get('results', [])) != IDS):
        raise ValueError('Exact shared supine inventory required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported supine source')
    row = next(r for r in plan()['results'] if r['id'] == exercise)
    expected = ('constant-sacrum-clearance-root-trajectory' if exercise == IDS[0]
                else 'constant-root-original-ankle-plane-IK')
    roots = row['rootSamples']
    if (row['construction'] != expected or row['status'] != 'virtual-preflight-pass-not-exported'
            or row['physical']['failures'] or row['morphReference'] != 'original-canonical-before-IK'
            or len(roots) != 121 or not all(math.isfinite(x) and abs(x) < .08 for x in roots)
            or abs(roots[0]-roots[-1]) >= 2e-5):
        raise ValueError('No verified supine construction')
    interval = row['constructionInterval']
    if exercise == IDS[0]:
        target = (interval['lower']+interval['upper'])/2
        if interval['target'] != target or any(root != target-phase['supports'][0]['y']
                for root, phase in zip(roots, row['original']['phases'])):
            raise ValueError('Root trajectory is not original sacrum-clearance construction')
    elif any(root != (interval['lower']+interval['upper'])/2 for root in roots):
        raise ValueError('Pinned-leg root is not the complete declared midpoint')
    return {'rootSamples': roots, 'construction': expected, 'morphReference': row['morphReference']}


def selection():
    rows = [r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows) != IDS or any(r['clip'] != 'rep' or r['kind'] != 'repetition' for r in rows):
        raise ValueError('Supine repetition identity changed')
    return rows


def frames(exercise):
    row = correction(exercise)
    result = CANONICAL_FRAMES(exercise)
    k = c.k
    for frame, root in zip(result, row['rootSamples']):
        joints = frame['joints']
        chains = []
        if exercise == 'curl-up':
            for side in ('left', 'right'):
                h,n,f = (joints[side+'_'+name] for name in ('thigh','shin','foot'))
                hip,knee,foot = h['position'],n['position'],f['position']
                new_knee = p.pinned_knee(hip,knee,foot,root)
                h['rotation'] = k.multiply(k.align(k.sub(knee,hip),k.sub(new_knee,k.add(hip,(0.,root,0.)))),h['rotation'])
                n['rotation'] = k.multiply(k.align(k.sub(foot,knee),k.sub(foot,new_knee)),n['rotation'])
                chains.append((n,f,new_knee,foot))
        for name,joint in joints.items():
            if name != 'root':
                joint['position'] = k.add(joint['position'],(0.,root,0.))
        for n,f,new_knee,foot in chains:
            n['position'],f['position'] = new_knee,foot
        frame['markers'] = {name:k.add(point,(0.,root,0.)) for name,point in frame['markers'].items()}
        # Original envelopes remain EXACT even when pinned-leg IK changes hip angles.
    return result


def active_positions():
    return p.active_positions()


def inputs():
    result = p.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-supine-1':
            result.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                           for file in directory.rglob('*') if file.is_file()})
    return result
