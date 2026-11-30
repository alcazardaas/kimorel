"""Declared constant-root floor variants from a frozen independent feasibility plan."""
import importlib.util
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLAN = HERE / 'floor-root-plan.json'
spec = importlib.util.spec_from_file_location('floor_roots_reference', HERE / 'basic_surfaces.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
CANONICAL_FRAMES = c.frames


def plan():
    value = json.loads(PLAN.read_text())
    if value.get('schema') != 'kimorel.floor-root-plan/v1' or len(value.get('results', [])) != 23:
        raise ValueError('Exact independently classified23-ID floor plan required')
    expected = {row['id'] for row in s.inventory() if not row['authoringSupported']}
    if {row['id'] for row in value['results']} != expected or len({row['id'] for row in value['results']}) != 23:
        raise ValueError('Floor plan identity mismatch')
    for key, path in (
            ('bodySha256', BODY / 'character.glb'),
            ('profilesSha256', c.ROOT / 'pipeline/character/motion-profiles.json'),
            ('contractsSha256', c.ROOT / 'scripts/character-v2-floor-contracts.mjs'),
            ('qaSourceSha256', c.ROOT / 'scripts/character-v2-floor-surfaces-qa.mjs')):
        if value[key] != c.digest(path):
            raise ValueError('Independent plan source changed: ' + key)
    return value


def selection():
    return [row for row in plan()['results'] if row['status'] == 'preflight-ready-not-exported']


def root_for(exercise):
    row = next((row for row in selection() if row['id'] == exercise), None)
    if row is None or row['failures'] or row['core'] is None:
        raise ValueError('Exercise lacks independent whole-skin/support preflight')
    interval = row['rootInterval']
    value = interval['rootY']
    if not math.isfinite(value) or not interval['lower'] <= value <= interval['upper'] or abs(value) > .08:
        raise ValueError('Invalid bounded root declaration')
    return value


def frames(exercise):
    root_y = root_for(exercise)
    result = CANONICAL_FRAMES(exercise)
    for frame in result:
        for name, joint in frame['joints'].items():
            if name != 'root':
                x, y, z = joint['position']
                joint['position'] = (x, y + root_y, z)
        frame['markers'] = {name: (point[0], point[1] + root_y, point[2])
                            for name, point in frame['markers'].items()}
    return result


def inputs():
    protected = s.inputs()
    folder = HERE / 'catalog-v2-basic-standing-1'
    protected.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                      for file in folder.iterdir() if file.is_file()})
    return protected
