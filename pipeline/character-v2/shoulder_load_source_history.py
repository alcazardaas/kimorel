"""Exact export-time source snapshots; never a general hash fallback."""
import hashlib
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
MANIFEST = 'pipeline/character-v2/catalog-v2-shoulder-loads-1/manifest.json'
MANIFEST_SHA = '3e812c70041abbd2868c4baab09fa107e3461497c68b3135237564dddc795832'
PROOF = 'pipeline/character-v2/shoulder-load-checker-fix-1/active-source-proof.json'
HISTORICAL = {'scripts/character-v2-shoulder-loads-reference.mjs': {'sha256': '1352280650695c8a02a44dc33d50673f360875a38337079d920509be1c8c73f4', 'snapshot': 'pipeline/character-v2/shoulder-load-checker-fix-1/sources/1-character-v2-shoulder-loads-reference.mjs.txt'}, 'scripts/character-v2-shoulder-loads-actual.test.mjs': {'sha256': '3d1601cc4b22e0bf0197c08c9ba8ecf075781eb90abd454334dc104b2c85495b', 'snapshot': 'pipeline/character-v2/shoulder-load-checker-fix-1/sources/2-character-v2-shoulder-loads-actual.test.mjs.txt'}, 'pipeline/character-v2/shoulder_loads.py': {'sha256': 'ea6d7459a7d961b1d2a2babbc0e9f55f9f81f2b15cbce3aff0f798f7b3ff1e23', 'snapshot': 'pipeline/character-v2/shoulder-load-checker-fix-1/sources/3-shoulder_loads.py.txt'}, 'pipeline/tests/test_shoulder_loads.py': {'sha256': '58d6b29917ce770186fdcc5a175fdb0e40805cb2d242ced0321ae497f5b1c530', 'snapshot': 'pipeline/character-v2/shoulder-load-checker-fix-1/sources/4-test_shoulder_loads.py.txt'}}
CURRENT = ['scripts/character-v2-shoulder-loads-reference.mjs', 'scripts/character-v2-shoulder-loads-actual.test.mjs', 'pipeline/character-v2/shoulder_loads.py', 'pipeline/tests/test_shoulder_loads.py', 'scripts/character-v2-shoulder-loads-source-history.mjs', 'scripts/character-v2-shoulder-loads-source-history.test.mjs', 'pipeline/character-v2/shoulder_load_source_history.py', 'pipeline/tests/test_shoulder_load_source_history.py', 'scripts/character-v2-shoulder-loads-report-v2.mjs', 'scripts/character-v2-shoulder-loads-rigid-v2.mjs', 'scripts/character-v2-shoulder-loads-supported-v2.mjs', 'scripts/character-v2-shoulder-loads-successor.test.mjs']
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def checked(relative):
    if not isinstance(relative, str) or relative.startswith('/') or any(p in ('', '.', '..') for p in relative.split('/')):
        raise ValueError('Unsafe checker source path')
    path = ROOT
    for part in relative.split('/'):
        path = path / part
        if path.is_symlink(): raise ValueError('Symlink checker source')
    if not path.is_file(): raise ValueError('Missing checker source')
    return path
def verify_current():
    if digest(checked(MANIFEST)) != MANIFEST_SHA: raise ValueError('Frozen native manifest changed')
    manifest = json.loads(checked(MANIFEST).read_text())
    proof = json.loads(checked(PROOF).read_text())
    if proof.get('schema') != 'kimorel.shoulder-load-checker-sources/v1' or proof.get('manifestSha256') != MANIFEST_SHA:
        raise ValueError('Wrong active source proof')
    if proof.get('historicalSources') != HISTORICAL or set(proof.get('activeSources', {})) != set(CURRENT):
        raise ValueError('Unapproved source snapshot scope')
    for path, info in HISTORICAL.items():
        if manifest['sources'].get(path) != info['sha256'] or digest(checked(info['snapshot'])) != info['sha256']:
            raise ValueError('Historical source snapshot changed')
    for path, sha in proof['activeSources'].items():
        if digest(checked(path)) != sha: raise ValueError('Active checker source changed: ' + path)
    return proof
def source_path(relative, expected):
    info = HISTORICAL.get(relative)
    if info:
        if expected != info['sha256']: raise ValueError('Unapproved historical source hash')
        path = checked(info['snapshot'])
    else:
        path = checked(relative)
    if digest(path) != expected: raise ValueError('Frozen input changed: ' + relative)
    return path
