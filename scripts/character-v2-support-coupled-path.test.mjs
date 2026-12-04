import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  supportCoupledFolder,
  validateSupportCoupledBinding,
} from './character-v2-support-coupled-qa-v2.mjs';
const read = (p) => readFile(p, 'utf8'),
  sha = (b) => createHash('sha256').update(b).digest('hex');
test('native-bound path failure retained; successor changes ONLY output-folder typo, no validator gates', async () => {
  const old = await read('scripts/character-v2-support-coupled-qa.mjs'),
    current = await read('scripts/character-v2-support-coupled-qa-v2.mjs');
  assert.deepEqual(
    current,
    old
      .replace(
        'catalog-v2-support-coupleds-1/',
        'catalog-v2-support-coupled-1/',
      )
      .replace('kimorel.support-coupleds/v1', 'kimorel.support-coupled/v1'),
  );
  assert.equal(
    supportCoupledFolder,
    'pipeline/character-v2/catalog-v2-support-coupled-1/',
  );
  const failure = JSON.parse(
    await read(
      'pipeline/character-v2/support-coupled-checker-path-failure.json',
    ),
  );
  assert.equal(sha(old), failure.frozenChecker.sha256);
  assert.equal(
    sha(failure.actualFixtureBeforeImportCorrection.source),
    failure.actualFixtureBeforeImportCorrection.sha256,
  );
  assert.equal(
    await read(failure.actualFixtureBeforeImportCorrection.path),
    failure.actualFixtureBeforeImportCorrection.source.replace(
      "from './character-v2-support-coupled-qa.mjs'",
      "from './character-v2-support-coupled-qa-v2.mjs'",
    ),
  );
  assert.equal(
    sha(await readFile(supportCoupledFolder + 'manifest.json')),
    failure.nativeManifestSha256,
  );
  assert.equal(failure.nativeExitCode, 0);
  const m = await validateSupportCoupledBinding();
  assert.equal(m.qaSourceSha256, failure.frozenChecker.sha256);
});
