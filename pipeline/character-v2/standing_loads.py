"""Frozen complete loaded inventory; only proven standing dumbbells authorable here."""
import importlib.util
import json
import math
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('standing_loads_reference', HERE / 'support_mobility.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED


def inventory():
    rows = [row for row in c.inventory() if row['batch'] == 'CV2-09ALL-04']
    if len(rows) != 26:
        raise ValueError('Loaded source inventory changed')
    return rows


def plan():
    value = json.loads((HERE / 'loaded-plan.json').read_text())
    if {r['id'] for r in value['results']} != {r['id'] for r in inventory()} or len(value['results']) != 26:
        raise ValueError('Loaded diagnostic inventory changed')
    c.verify_hashes(c.ROOT, value['sources'])
    if value['bodySha256'] != DERIVED['character.glb']:
        raise ValueError('Wrong loaded preflight body')
    return value


def selection():
    ready = {r['id'] for r in plan()['results'] if r['status'] == 'virtual-preflight-pass-not-exported' and not r['failures']}
    rows = [r for r in inventory() if r['id'] in ready]
    for row in rows:
        p = c.k.PROFILES[row['id']]
        if not p.get('equipment') or p.get('props') or not all(n.endswith('_foot') for n in p['contacts']):
            raise ValueError('Incomplete loaded family is not authorable')
    return rows


def grip_basis():
    value = json.loads((HERE / 'loaded-grip.json').read_text())
    c.verify_hashes(c.ROOT, {value['source']: value['sourceSha256'], value['body']: value['bodySha256']})
    if len(value['basis']) != 30 or any(not name.rsplit('_', 1)[-1].isdigit() for name in value['basis']):
        raise ValueError('Invalid pilot digit identity')
    if any(len(row) != 16 or not all(math.isfinite(x) for x in row) for row in value['basis'].values()):
        raise ValueError('Invalid digit matrix basis')
    return value['basis']


def inputs():
    result = s.inputs()
    for file in (HERE / 'catalog-v2-support-mobility-1').iterdir():
        if file.is_file():
            result[file.relative_to(c.ROOT).as_posix()] = c.digest(file)
    return result


def active_positions():
    return s.active_positions()
