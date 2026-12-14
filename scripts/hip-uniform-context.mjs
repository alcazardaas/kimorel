/** Restricted diagnostic context; explicitly not a production JIT contract. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
export const directory =
  'pipeline/character-v2/hip-abduction-uniform-runtime-1/';
export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function validateContext(pins, current) {
  for (const key of ['node', 'v8', 'arch', 'platform', 'nodeBinarySha256'])
    assert.equal(current[key], pins[key], 'Runtime context mismatch: ' + key);
  assert.equal(
    current.nodeOptions,
    pins.requiredNodeOptions,
    'Unexpected NODE_OPTIONS',
  );
  assert.deepEqual(
    [...current.flags].sort(),
    [...pins.requiredFlags].sort(),
    'Exact diagnostic flags required',
  );
  assert.deepEqual(
    current.builtin,
    pins.mathSqrtBuiltin,
    'MathSqrt builtin mismatch',
  );
  return true;
}
export function parseBuiltin(text) {
  const rows = [
    ...text.matchAll(/^0x[0-9a-f]+\s+([0-9a-f]+)\s+([0-9a-f]{8})\s+(.+)$/gm),
  ].map((m) => ({ offset: parseInt(m[1], 16), opcode: m[2], assembly: m[3] }));
  assert.equal(rows.length, 65, 'Unexpected MathSqrt code');
  for (let n = 0; n < rows.length; n++) assert.equal(rows[n].offset, n * 4);
  assert.match(rows[14].assembly, /^fsqrt d0, d0/);
  assert.match(rows[59].assembly, /^str d0, \[sp\]/);
  assert.match(rows[62].assembly, /^ldr d0, \[sp\]/);
  return {
    instructionCount: rows.length,
    instructionSha256: sha(rows.map((r) => r.opcode).join('')),
    sqrtOffset: rows[14].offset,
    sqrtOpcode: rows[14].opcode,
    slowAllocationSaveOffset: rows[59].offset,
    slowAllocationSaveOpcode: rows[59].opcode,
    slowAllocationRestoreOffset: rows[62].offset,
    slowAllocationRestoreOpcode: rows[62].opcode,
  };
}
export async function inspectContext() {
  const pins = JSON.parse(
    await readFile(directory + 'arithmetic-context-pins.json', 'utf8'),
  );
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(process.execPath))
    hash.update(chunk);
  const dump = spawnSync(
    process.execPath,
    [
      ...pins.requiredFlags,
      '--print-builtin-code',
      '--print-builtin-code-filter=MathSqrt',
      '-e',
      'console.log(Math.sqrt(2))',
    ],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 },
  );
  assert.equal(dump.status, 0, 'MathSqrt disassembly unavailable');
  const current = {
    node: process.version,
    v8: process.versions.v8,
    arch: process.arch,
    platform: process.platform,
    nodeBinarySha256: hash.digest('hex'),
    nodeOptions: process.env.NODE_OPTIONS,
    flags: process.execArgv.filter((x) => !x.startsWith('--test')),
    builtin: parseBuiltin(dump.stdout),
  };
  validateContext(pins, current);
  return { pins, current };
}
