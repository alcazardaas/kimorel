"""Seven original attachment contracts on unchanged native body and source motion."""
import importlib.util
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('attachment_reference', HERE / 'band_migration.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('band-ankle-dorsiflexion', 'band-ankle-plantarflexion', 'band-hip-adduction',
       'band-pallof-press', 'band-terminal-knee-extension', 'band-triceps-pushdown',
       'seated-band-hamstring-curl')


def plan():
    value = json.loads((HERE / 'band-attachments-plan-2.json').read_text())
    if {r['id'] for r in value['results']} != set(IDS) or len(value['results']) != 7:
        raise ValueError('Seven complete attachment diagnostics required')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def inventory():
    """The frozen band adapter owns the complete thirteen-ID source inventory."""
    return s.inventory()


def selection():
    value = plan()
    ready = {r['id'] for r in value['results'] if r['status'] == 'virtual-pass-not-exported' and r['physical'] and not r['failures']}
    if not value['selection'] or set(value['selection']) != ready:
        raise ValueError('Selection must equal independently feasible attachment set')
    return [r for r in c.inventory() if r['id'] in ready]


def root_for(exercise):
    value = plan()
    row = next(r for r in value['results'] if r['id'] == exercise)
    lo, hi = row['rootInterval']['lower'], row['rootInterval']['upper']
    root = row['rootY']
    derived = row['rootDerivation']
    midpoint = (derived['lower'] + derived['upper']) / 2
    if exercise not in value['selection'] or row['failures'] or not row['physical'] or not lo <= root <= hi or root != midpoint or abs(root) > .08:
        raise ValueError('Missing complete attachment feasibility')
    return root


def frames(exercise):
    root, result = root_for(exercise), c.frames(exercise)
    for frame in result:
        for name, joint in frame['joints'].items():
            if name != 'root':
                x, y, z = joint['position']
                joint['position'] = (x, y + root, z)
    return result


def equipment_frames(exercise):
    if exercise not in IDS:
        raise ValueError('Unknown attachment motion')
    return s.equipment_frames(exercise)


def hands(exercise):
    return tuple(a['bone'].split('_')[0] for a in c.k.PROFILES[exercise]['elasticBand']['attachments'] if a['bone'].endswith('_hand'))


def inputs():
    result = s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-band-attachments-2':
            for file in directory.rglob('*'):
                if file.is_file():
                    if file.is_symlink():
                        raise ValueError('Symlink protected input')
                    result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()


def grip_basis():
    return s.grip_basis()


def support_geometry(exercise):
    return s.support_geometry(exercise)
