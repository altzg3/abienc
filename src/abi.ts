export type AbiType =
  | { kind: 'uint'; bits: number }
  | { kind: 'int'; bits: number }
  | { kind: 'address' }
  | { kind: 'bool' }
  | { kind: 'bytes' }
  | { kind: 'string' }
  | { kind: 'fixedBytes'; size: number }
  | { kind: 'array'; element: AbiType; length: number | null };

export type AbiInput = { name?: string; type: string };

export type AbiEntry = { type: string; name?: string; inputs?: AbiInput[] };

const MASK = (1n << 64n) - 1n;

const RHO = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];

const ROUND_CONSTANTS: bigint[] = [
  0x0000000000000001n,
  0x0000000000008082n,
  0x800000000000808an,
  0x8000000080008000n,
  0x000000000000808bn,
  0x0000000080000001n,
  0x8000000080008081n,
  0x8000000000008009n,
  0x000000000000008an,
  0x0000000000000088n,
  0x0000000080008009n,
  0x000000008000000an,
  0x000000008000808bn,
  0x800000000000008bn,
  0x8000000000008089n,
  0x8000000000008003n,
  0x8000000000008002n,
  0x8000000000000080n,
  0x000000000000800an,
  0x800000008000000an,
  0x8000000080008081n,
  0x8000000000008080n,
  0x0000000080000001n,
  0x8000000080008008n,
];

function rotl(value: bigint, shift: number): bigint {
  const amount = BigInt(((shift % 64) + 64) % 64);
  if (amount === 0n) return value & MASK;
  return ((value << amount) | (value >> (64n - amount))) & MASK;
}

function keccakF(state: bigint[]): void {
  for (let round = 0; round < 24; round += 1) {
    const c: bigint[] = [];
    for (let x = 0; x < 5; x += 1) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x += 1) {
      const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) state[y + x] ^= d;
    }
    const b = new Array<bigint>(25).fill(0n);
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(state[x + 5 * y], RHO[x + 5 * y]);
      }
    }
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        const at = x + 5 * y;
        const next = ((x + 1) % 5) + 5 * y;
        const after = ((x + 2) % 5) + 5 * y;
        state[at] = b[at] ^ (~b[next] & MASK & b[after]);
      }
    }
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

export function keccak256(input: Uint8Array): Uint8Array {
  const rate = 136;
  const state = new Array<bigint>(25).fill(0n);
  const blocks = Math.floor(input.length / rate) + 1;
  const padded = new Uint8Array(blocks * rate);
  padded.set(input);
  padded[input.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let lane = 0; lane < rate / 8; lane += 1) {
      let word = 0n;
      for (let byte = 7; byte >= 0; byte -= 1) {
        word = (word << 8n) | BigInt(padded[offset + lane * 8 + byte]);
      }
      state[lane] ^= word;
    }
    keccakF(state);
  }
  const out = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane += 1) {
    let word = state[lane];
    for (let byte = 0; byte < 8; byte += 1) {
      out[lane * 8 + byte] = Number(word & 0xffn);
      word >>= 8n;
    }
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) throw new Error('bad hex: ' + hex);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '0x';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function bigintToBytes(value: bigint): Uint8Array {
  const bytes: number[] = [];
  let rest = value;
  while (rest > 0n) {
    bytes.unshift(Number(rest & 0xffn));
    rest >>= 8n;
  }
  return new Uint8Array(bytes);
}

function leftPad32(bytes: Uint8Array): Uint8Array {
  if (bytes.length > 32) throw new Error('word overflow');
  const out = new Uint8Array(32);
  out.set(bytes, 32 - bytes.length);
  return out;
}

function rightPad32(bytes: Uint8Array): Uint8Array {
  const size = Math.ceil(bytes.length / 32) * 32;
  const out = new Uint8Array(size);
  out.set(bytes);
  return out;
}

function encodeUint(value: bigint, bits: number): Uint8Array {
  if (value < 0n || value >= 1n << BigInt(bits)) throw new Error('uint' + bits + ' out of range');
  return leftPad32(bigintToBytes(value));
}

function encodeInt(value: bigint, bits: number): Uint8Array {
  const limit = 1n << BigInt(bits - 1);
  if (value < -limit || value >= limit) throw new Error('int' + bits + ' out of range');
  return encodeUint(value < 0n ? (1n << BigInt(bits)) + value : value, bits);
}

function toBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) throw new Error('expected an integer');
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const text = value.trim();
    if (/^-?0x[0-9a-fA-F]+$/.test(text)) {
      const negative = text.startsWith('-');
      const body = negative ? text.slice(3) : text.slice(2);
      const parsed = BigInt('0x' + body);
      return negative ? -parsed : parsed;
    }
    return BigInt(text);
  }
  throw new Error('expected an integer value');
}

export function isDynamic(type: AbiType): boolean {
  if (type.kind === 'bytes' || type.kind === 'string') return true;
  if (type.kind === 'array') return type.length === null || isDynamic(type.element);
  return false;
}

function encodeValue(type: AbiType, value: unknown): Uint8Array {
  if (type.kind === 'uint') return encodeUint(toBigInt(value), type.bits);
  if (type.kind === 'int') return encodeInt(toBigInt(value), type.bits);
  if (type.kind === 'address') {
    const bytes = hexToBytes(String(value));
    if (bytes.length !== 20) throw new Error('address must be 20 bytes');
    return leftPad32(bytes);
  }
  if (type.kind === 'bool') {
    const truthy = value === true || value === 'true' || value === 1 || value === '1';
    return encodeUint(truthy ? 1n : 0n, 8);
  }
  if (type.kind === 'fixedBytes') {
    const bytes = hexToBytes(String(value));
    if (bytes.length !== type.size) throw new Error('bytes' + type.size + ' size mismatch');
    return rightPad32(bytes);
  }
  if (type.kind === 'bytes' || type.kind === 'string') {
    const bytes = type.kind === 'string' ? new TextEncoder().encode(String(value)) : hexToBytes(String(value));
    return concat([encodeUint(BigInt(bytes.length), 256), rightPad32(bytes)]);
  }
  const items = Array.isArray(value) ? value : [];
  if (type.length !== null && items.length !== type.length) {
    throw new Error('array length mismatch, expected ' + type.length);
  }
  const body = encodeTuple(items.map(() => type.element), items);
  if (type.length === null) return concat([encodeUint(BigInt(items.length), 256), body]);
  return body;
}

export function encodeTuple(types: AbiType[], values: unknown[]): Uint8Array {
  const bodies = types.map((type, index) => encodeValue(type, values[index]));
  let headSize = 0;
  for (let i = 0; i < types.length; i += 1) {
    headSize += isDynamic(types[i]) ? 32 : bodies[i].length;
  }
  const heads: Uint8Array[] = [];
  const tails: Uint8Array[] = [];
  let tailOffset = headSize;
  for (let i = 0; i < types.length; i += 1) {
    if (isDynamic(types[i])) {
      heads.push(encodeUint(BigInt(tailOffset), 256));
      tails.push(bodies[i]);
      tailOffset += bodies[i].length;
    } else {
      heads.push(bodies[i]);
    }
  }
  return concat([...heads, ...tails]);
}

export function canonicalType(type: AbiType): string {
  if (type.kind === 'uint') return 'uint' + type.bits;
  if (type.kind === 'int') return 'int' + type.bits;
  if (type.kind === 'fixedBytes') return 'bytes' + type.size;
  if (type.kind === 'array') return canonicalType(type.element) + '[' + (type.length ?? '') + ']';
  return type.kind;
}

export function parseAbiType(text: string): AbiType {
  const trimmed = text.trim();
  if (trimmed.endsWith(']')) {
    const open = trimmed.lastIndexOf('[');
    if (open < 0) throw new Error('bad type: ' + text);
    const element = parseAbiType(trimmed.slice(0, open));
    const size = trimmed.slice(open + 1, -1);
    if (size === '') return { kind: 'array', element, length: null };
    if (!/^\d+$/.test(size)) throw new Error('bad array size: ' + text);
    return { kind: 'array', element, length: Number(size) };
  }
  if (trimmed === 'address') return { kind: 'address' };
  if (trimmed === 'bool') return { kind: 'bool' };
  if (trimmed === 'bytes') return { kind: 'bytes' };
  if (trimmed === 'string') return { kind: 'string' };
  const sized = /^(u?int)(\d*)$/.exec(trimmed);
  if (sized) {
    const bits = sized[2] === '' ? 256 : Number(sized[2]);
    if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new Error('bad integer width: ' + text);
    return sized[1] === 'uint' ? { kind: 'uint', bits } : { kind: 'int', bits };
  }
  const fixed = /^bytes(\d+)$/.exec(trimmed);
  if (fixed) {
    const size = Number(fixed[1]);
    if (size < 1 || size > 32) throw new Error('bad fixed bytes size: ' + text);
    return { kind: 'fixedBytes', size };
  }
  throw new Error('unsupported type: ' + text);
}

export function selectorFor(name: string, types: AbiType[]): Uint8Array {
  const signature = name + '(' + types.map(canonicalType).join(',') + ')';
  return keccak256(new TextEncoder().encode(signature)).slice(0, 4);
}

export function findFunction(abi: AbiEntry[], name: string): AbiType[] {
  const matches = abi.filter((entry) => entry.type === 'function' && entry.name === name);
  if (matches.length === 0) throw new Error('function not found: ' + name);
  if (matches.length > 1) throw new Error('overloaded function: ' + name);
  return (matches[0].inputs ?? []).map((input) => parseAbiType(input.type));
}

export function encodeCalldata(abi: AbiEntry[], name: string, args: unknown[]): string {
  const types = findFunction(abi, name);
  if (args.length !== types.length) {
    throw new Error('expected ' + types.length + ' args, got ' + args.length);
  }
  return bytesToHex(concat([selectorFor(name, types), encodeTuple(types, args)]));
}

export function splitArgs(text: string): string[] {
  const out: string[] = [];
  let current = '';
  let depth = 0;
  let quote: string | null = null;
  for (const ch of text) {
    if (quote !== null) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '[' || ch === '{') depth += 1;
    if (ch === ']' || ch === '}') depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out.map((token) => token.trim()).filter((token) => token.length > 0);
}

export function coerceToken(token: string): unknown {
  if (token.startsWith('[') || token.startsWith('{') || token.startsWith('"')) return JSON.parse(token);
  return token;
}
