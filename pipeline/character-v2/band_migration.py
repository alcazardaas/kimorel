"""Six independently feasible palm bands; seven cuff/handle cases stay pending."""
import importlib.util
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('band_reference', HERE / 'final_support.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
FAMILY = ('band-row', 'band-chest-press', 'band-pull-apart', 'band-face-pull',
          'band-external-rotation', 'band-internal-rotation')


def inventory():
    rows = [r for r in c.inventory() if c.k.PROFILES[r['id']].get('elasticBand')]
    if len(rows) != 13:
        raise ValueError('Band inventory changed')
    return rows


def plan():
    value = json.loads((HERE / 'band-plan.json').read_text())
    if {r['id'] for r in value['results']} != {r['id'] for r in inventory()}:
        raise ValueError('Incomplete band diagnostics')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable native body')
    return value


def selection():
    rows = [r for r in plan()['results'] if r['status'] == 'virtual-preflight-pass-not-exported' and not r['failures']]
    if {r['id'] for r in rows} != set(FAMILY):
        raise ValueError('Incomplete coherent palm family')
    return [r for r in inventory() if r['id'] in FAMILY]


def root_for(exercise):
    row = next(r for r in plan()['results'] if r['id'] == exercise)
    if exercise not in FAMILY or row['failures'] or not row['rootInterval']['feasible']:
        raise ValueError('Missing complete palm-band feasibility')
    root = row['rootY']
    if not row['rootInterval']['lower'] <= root <= row['rootInterval']['upper'] or abs(root) > .08:
        raise ValueError('Invalid declared band root')
    return root


def frames(exercise):
    result, root = c.frames(exercise), root_for(exercise)
    for frame in result:
        for name, joint in frame['joints'].items():
            if name != 'root':
                x, y, z = joint['position']
                joint['position'] = (x, y+root, z)
    return result


def equipment_frames(exercise):
    return [c.k.equipment_pose(c.legacy.BONES, f/30, exercise, c.legacy.pose)['elasticBand'] for f in range(121)]


def hands(exercise):
    return ('left', 'right') if exercise == 'band-pull-apart' else ('right',)


def support_geometry(exercise):
    return s.support_geometry(exercise)


def inputs():
    result = s.inputs()
    for file in (HERE / 'catalog-v2-final-supports-1').iterdir():
        if file.is_file():
            result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()


def grip_basis():
    return s.grip_basis()
