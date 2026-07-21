# abienc

Encode EVM calldata from a JSON ABI and an argument list. Selector comes from a local keccak-256, so no RPC and no npm packages.

```sh
node --experimental-strip-types src/cli.ts erc20.json transfer --args 0x1111111111111111111111111111111111111111,100
0xa9059cbb00000000000000000000000011111111111111111111111111111111111111110000000000000000000000000000000000000000000000000000000000000064
```

Batch mode reads JSONL on stdin and emits one result per line:

```sh
echo '{"args":["0x1111111111111111111111111111111111111111",100]}' | node --experimental-strip-types src/cli.ts erc20.json transfer --jsonl
```

Types covered: uint/int, address, bool, bytes, bytesN, string, fixed and dynamic arrays. Tuples are not encoded yet.

Tests: `node --experimental-strip-types --test tests/*.test.ts`
