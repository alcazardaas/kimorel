"""Historical export sources and current checker identities stay independently checked."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
HERE = Path(__file__).resolve().parents[1] / 'character-v2'
spec = importlib.util.spec_from_file_location('history_test', HERE / 'shoulder_load_source_history.py')
history = importlib.util.module_from_spec(spec)
spec.loader.exec_module(history)
class Tests(unittest.TestCase):
    def test_exact_history_and_current_checker(self):
        proof = history.verify_current()
        self.assertEqual(len(proof['historicalSources']), 4)
        manifest = json.loads(history.checked(history.MANIFEST).read_text())
        for path, sha in manifest['sources'].items():
            target = history.source_path(path, sha)
            self.assertEqual(history.digest(target), sha)
        for path, entry in history.HISTORICAL.items():
            self.assertNotEqual(history.digest(history.ROOT / path), entry['sha256'])
    def test_wrong_hash_missing_scope_and_forged_snapshot_reject(self):
        path = next(iter(history.HISTORICAL))
        with self.assertRaises(ValueError): history.source_path(path, '0' * 64)
        with self.assertRaises(ValueError): history.source_path('package.json', '0' * 64)
        proof = json.loads(history.checked(history.PROOF).read_text())
        for change in ('map', 'active', 'snapshot'):
            mutated = copy.deepcopy(proof)
            if change == 'map': mutated['historicalSources'][path]['snapshot'] = '../outside'
            elif change == 'active': del mutated['activeSources'][path]
            else: mutated['historicalSources'][path]['sha256'] = '0' * 64
            with tempfile.TemporaryDirectory() as t:
                replacement = Path(t) / 'proof.json'
                replacement.write_text(json.dumps(mutated))
                original = history.checked
                with patch.object(history, 'checked', lambda p: replacement if p == history.PROOF else original(p)):
                    with self.assertRaises(ValueError): history.verify_current()
    def test_path_and_symlink_are_not_fallbacks(self):
        for path in ('/etc/passwd', '../package.json', 'a//b'):
            with self.assertRaises(ValueError): history.checked(path)
        with tempfile.TemporaryDirectory(dir=history.ROOT, prefix='.shoulder-history-test-') as t:
            target = Path(t) / 'source'
            target.symlink_to(history.ROOT / 'package.json')
            with self.assertRaises(ValueError): history.checked(target.relative_to(history.ROOT).as_posix())
if __name__ == '__main__': unittest.main()
