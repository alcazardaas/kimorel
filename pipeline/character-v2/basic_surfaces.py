"""Exact remaining-basic inventory and immutable shoulder-body reuse; no corrections."""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('basic_surfaces_reference', HERE / 'basic_catalog.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
c = b.c
BODY = HERE / 'catalog-v2-basic-repair-1'
DERIVED = {
    'source.blend': '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
    'character.glb': '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
    'native-weight-proof.json': '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
}
READY = ('single-leg-romanian-deadlift', 'split-squat', 'standing-hamstring-stretch',
         'standing-hip-abduction', 'standing-hip-extension', 'standing-hip-flexion')
FAMILIES = {
    'side-support': ('side-lying-clamshell', 'side-lying-hip-abduction', 'side-plank', 'thoracic-open-book'),
    'quadruped': ('bird-dog', 'cat-cow', 'fire-hydrant', 'quadruped-hip-extension', 'quadruped-thoracic-rotation'),
    'prone': ('prone-hamstring-curl', 'prone-hip-extension', 'superman'),
}


def inventory():
    rows = [dict(row) for row in b.selection() if row['id'] not in ('forearm-plank', 'supine-serratus-punch')]
    if len(rows) != 29 or not set(READY) <= {row['id'] for row in rows}:
        raise ValueError('Remaining basic identity changed')
    for row in rows:
        row['surfaceFamily'] = ('standing' if row['id'] in READY else next(
            (name for name, ids in FAMILIES.items() if row['id'] in ids), 'supine'))
        row['authoringSupported'] = row['id'] in READY
        row['pendingEvidence'] = [] if row['authoringSupported'] else ['Independent family-specific anatomical support/phase constraints and whole-skin feasibility required']
    return rows


def selection():
    return [row for row in inventory() if row['authoringSupported']]


def inputs():
    protected = b.inputs()
    for folder in (BODY, HERE / 'catalog-v2-basic-1', HERE / 'catalog-v2-serratus-contact-1'):
        protected.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                          for file in folder.iterdir() if file.is_file()})
    c.verify_hashes(BODY, DERIVED)
    return protected
