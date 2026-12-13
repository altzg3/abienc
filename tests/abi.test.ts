import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keccak256,
  bytesToHex,
  parseAbiType,
  selectorFor,
  encodeCalldata,
  splitArgs,
  coerceToken,
} from '../src/abi.ts';

const ERC20 = [
  {
    type: 'function',
    name: 'transfer',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
    ],
  },
];

test('keccak256 matches the empty digest', () => {
  assert.equal(
    bytesToHex(keccak256(new Uint8Array())),
    '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
  );
});

test('transfer selector is stable', () => {
  const types = [parseAbiType('address'), parseAbiType('uint256')];
  assert.equal(bytesToHex(selectorFor('transfer', types)), '0xa9059cbb');
});

test('address and uint256 fill two words', () => {
  const calldata = encodeCalldata(ERC20, 'transfer', ['0x1111111111111111111111111111111111111111', 100]);
  assert.equal(calldata.length, 10 + 128);
  assert.ok(calldata.startsWith('0xa9059cbb'));
  assert.ok(calldata.endsWith('64'));
});

test('bool encodes as a single word', () => {
  const abi = [{ type: 'function', name: 'flip', inputs: [{ type: 'bool' }] }];
  const calldata = encodeCalldata(abi, 'flip', ['true']);
  assert.equal(calldata.slice(10), '0'.repeat(63) + '1');
});

test('bytes4 is right padded', () => {
  const abi = [{ type: 'function', name: 'kind', inputs: [{ type: 'bytes4' }] }];
  const body = encodeCalldata(abi, 'kind', ['0xdeadbeef']).slice(10);
  assert.equal(body, 'deadbeef' + '0'.repeat(56));
});

test('dynamic string uses an offset tail', () => {
  const abi = [{ type: 'function', name: 'tag', inputs: [{ type: 'string' }] }];
  const body = encodeCalldata(abi, 'tag', ['hi']).slice(10);
  assert.equal(body.slice(0, 64), '0'.repeat(62) + '20');
  assert.equal(body.slice(64, 128), '0'.repeat(63) + '2');
  assert.ok(body.slice(128).startsWith('6869'));
});

test('array types parse and tokens split', () => {
  const type = parseAbiType('uint256[]');
  assert.equal(type.kind, 'array');
  assert.deepEqual(splitArgs('["1","2"],true').map(coerceToken), [['1', '2'], 'true']);
});

test('range guard rejects oversized uint8', () => {
  const abi = [{ type: 'function', name: 'byte', inputs: [{ type: 'uint8' }] }];
  assert.throws(() => encodeCalldata(abi, 'byte', [256]));
});
