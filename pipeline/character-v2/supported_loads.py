"""One independently feasible supported dumbbell; unchanged native body and grip."""
import importlib.util
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('supported_loads_reference', HERE / 'standing_loads.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('dumbbell-chest-fly', 'dumbbell-floor-press', 'dumbbell-pullover',
       'lying-triceps-extension', 'side-lying-dumbbell-external-rotation')


def plan():
    value = json.loads((HERE / 'supported-load-plan.json').read_text())
    if len(value['results']) != 5 or {r['id'] for r in value['results']} != set(IDS):
        raise ValueError('Supported load diagnostic inventory changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong supported-load body')
    return value


def selection():
    ready = [r['id'] for r in plan()['results']
             if r['status'] == 'virtual-preflight-pass-not-exported' and not r['failures']]
    if ready != ['lying-triceps-extension']:
        raise ValueError('Independent supported-load family changed')
    return [r for r in c.inventory() if r['id'] in ready]


def support_geometry(exercise):
    if exercise != 'lying-triceps-extension':
        raise ValueError('Unsupported physical bench contract')
    result = []
    for instance in c.k.PROFILES[exercise]['props']:
        positions, normals, indices = c.legacy.props.geometry(instance['id'])
        result.append({**instance, 'positions': positions, 'normals': normals, 'indices': indices})
    return result


def inputs():
    result = s.inputs()
    # Freeze all earlier attempts, including rejected bands, not only ready selections.
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name != 'catalog-v2-supported-loads-1':
            for file in directory.rglob('*'):
                if file.is_file():
                    result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()


def grip_basis():
    return s.grip_basis()
