"""Immutable derived-body reuse and exact basic/floor/hold batch selection."""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('basic_catalog_source', HERE / 'catalog_motion.py')
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)
BODY = HERE / 'catalog-v2-groin-1'
OUTPUT = HERE / 'catalog-v2-basic-1'
DERIVED = {
    'source.blend': '53463aaaad1d13b997fa59eb1e4c847f824e86a754e8db70fb76c84fc24c671b',
    'character.glb': '679001b03a0bcb858d43839c2c007c43e553bb82b367e82667d6d9abda5b75dc',
    'native-weight-proof.json': 'd56a83fe5879cad8c0995c9bbeb55c888dcd87f3ba826a104e699a96839d28b4',
}


def selection():
    rows = [row for row in c.inventory() if row['batch'] == 'CV2-09ALL-02']
    if len(rows) != 31 or sum(row['kind'] == 'hold' for row in rows) != 4:
        raise ValueError('Basic batch identity changed')
    return rows


def inputs():
    protected = c.input_contract()
    for directory in (c.PILOT, HERE / 'catalog-v2', BODY):
        protected.update({file.relative_to(c.ROOT).as_posix(): c.digest(file)
                          for file in directory.iterdir() if file.is_file()})
    c.verify_hashes(BODY, DERIVED)
    return protected


def destination(path=OUTPUT):
    if path.parent != HERE or path.exists() or path.is_symlink():
        raise ValueError('Output must be a fresh non-overwriting local directory')
    return path
