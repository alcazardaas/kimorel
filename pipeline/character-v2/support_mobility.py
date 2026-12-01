"""Frozen feasible physical-support selection and original rigid geometry."""
import importlib.util
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('support_mobility_reference', HERE / 'standing_articulation.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('bulgarian-split-squat', 'seated-calf-raise', 'seated-knee-extension', 'seated-trunk-rotation',
       'sit-to-stand', 'step-up', 'bench-dip', 'childs-pose', 'forearm-wall-slide',
       'half-kneeling-hip-flexor-stretch', 'ninety-ninety-hip-rotation', 'pike-push-up', 'shoulder-pendulum', 'wall-sit')


def plan():
    value = json.loads((HERE / 'support-mobility-plan.json').read_text())
    if set(row['id'] for row in value['results']) != set(IDS) or len(value['results']) != 14:
        raise ValueError('Support inventory changed')
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong preflight body')
    c.verify_hashes(c.ROOT, value['sources'])
    return value


def selection():
    ready = {row['id'] for row in plan()['results'] if row['status'] == 'virtual-preflight-pass-not-exported' and not row['failures']}
    return [row for row in c.inventory() if row['id'] in ready]


def rigid_geometry(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported rigid support source')
    result = []
    for instance in c.k.PROFILES[exercise].get('props', []):
        vertices, normals, indices = c.legacy.props.geometry(instance['id'])
        if len(vertices) != len(normals) or len(indices) != len(vertices)//4*6:
            raise ValueError('Invalid source cuboid geometry')
        result.append({**instance, 'positions': vertices, 'normals': normals, 'indices': indices})
    return result


def inputs():
    result = s.inputs()
    for file in (HERE / 'catalog-v2-standing-articulation-1').iterdir():
        if file.is_file():
            result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()
