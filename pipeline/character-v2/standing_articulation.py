"""Five no-equipment mobility motions on the immutable shoulder body."""
import importlib.util
import json
from pathlib import Path
HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('standing_articulation_reference', HERE / 'basic_surfaces.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c, BODY, DERIVED = s.c, s.BODY, s.DERIVED
IDS = ('ankle-dorsiflexion-rock', 'cervical-lateral-flexion', 'cervical-rotation', 'chin-tuck', 'scapular-retraction')


def selection():
    rows = [row for row in c.inventory() if row['id'] in IDS]
    if len(rows) != 5:
        raise ValueError('Standing articulation inventory changed')
    for row in rows:
        profile = c.k.PROFILES[row['id']]
        if any(profile.get(key) for key in ('props', 'equipment', 'elasticBand', 'hangingSupport', 'wheelSupport')):
            raise ValueError('Unexpected equipment or external support')
        if profile['contacts'] != ['left_foot', 'right_foot'] or row['clip'] != 'rep' or row['kind'] != 'repetition':
            raise ValueError('Standing articulation source identity changed')
    return rows


def inputs():
    protected = s.inputs()
    for folder in (HERE / 'catalog-v2-basic-standing-1', HERE / 'catalog-v2-floor-root-1'):
        protected.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                          for file in folder.iterdir() if file.is_file()})
    return protected


def active_positions():
    """Union shoulder and groin native provenance before any output is created."""
    result = set()
    for folder in (BODY, s.b.BODY):
        proof = json.loads((folder / 'native-weight-proof.json').read_text())
        if not proof['records']:
            raise ValueError('Missing native restoration provenance')
        result.update(tuple(row['position']) for row in proof['records'])
    return result
