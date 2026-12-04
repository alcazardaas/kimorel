import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  bodyRaw,
  contractFile,
  outputFile,
} from './character-v2-shoulder-regions-feasibility.mjs';
import {
  checkProof,
  verifyCertificate,
} from './character-v2-shoulder-regions-proof.mjs';

test('frozen75-trajectory necessary certificate and all72raw/hash baselines remain bound', async () => {
  const result = await checkProof();
  assert.equal(result.constraints, 32633700);
  assert.equal(result.candidateSelected, false);
  assert.equal(result.physicalConstraintsTested, false);
});

test('plane/radius/witness/count corruption cannot turn necessary math into asset acceptance', async () => {
  const report = JSON.parse(await readFile(outputFile)),
    contract = JSON.parse(await readFile(contractFile));
  const raw = bodyRaw(
    await readFile(
      'pipeline/character-v2/catalog-v2-basic-repair-1/character.glb',
    ),
  );
  for (const mutate of [
    (r) => {
      r.candidateSelected = true;
    },
    (r) => {
      r.physicalConstraintsTested = true;
    },
    (r) => {
      r.constraints--;
    },
    (r) => {
      r.cuts[0].constraint.R += 0.001;
    },
    (r) => {
      r.cuts[0].c += 0.001;
    },
    (r) => {
      r.mathematicalWitness = [2, 2];
    },
  ]) {
    const copy = globalThis.structuredClone(report);
    mutate(copy);
    assert.throws(() => verifyCertificate(copy, contract, raw.positions));
  }
});
