import test from 'node:test';
import assert from 'node:assert/strict';
import { runBatch } from '../src/jsonl.ts';

const ABI = [
  {
    type: 'function',
    name: 'transfer',
    inputs: [{ type: 'address' }, { type: 'uint256' }],
  },
];

test('batch encodes each jsonl line', () => {
  const input =
    '{"args":["0x1111111111111111111111111111111111111111",1]}\n\n' +
    '{"args":["0x2222222222222222222222222222222222222222",2]}\n';
  const lines = runBatch(ABI, 'transfer', input).trim().split('\n');
  assert.equal(lines.length, 2);
  assert.equal(JSON.parse(lines[0]).index, 0);
  assert.ok(JSON.parse(lines[0]).calldata.startsWith('0xa9059cbb'));
  assert.equal(JSON.parse(lines[1]).index, 2);
});

test('bad line reports an error and keeps going', () => {
  const input = '{"args":[]}\n{"args":["0x1111111111111111111111111111111111111111",3]}\n';
  const lines = runBatch(ABI, 'transfer', input).trim().split('\n');
  assert.ok(JSON.parse(lines[0]).error);
  assert.ok(JSON.parse(lines[1]).calldata);
});

test('empty input produces empty output', () => {
  assert.equal(runBatch(ABI, 'transfer', '\n\n'), '');
});
