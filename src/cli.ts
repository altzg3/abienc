#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { encodeCalldata, splitArgs, coerceToken, type AbiEntry } from './abi.ts';
import { runBatch } from './jsonl.ts';

export type CliOptions = {
  abiPath: string;
  name: string;
  args: unknown[];
  jsonl: boolean;
};

const USAGE = 'usage: abienc <abi.json> <function> [--args a,b] [--jsonl]';

export function parseOptions(argv: string[]): CliOptions {
  const positional: string[] = [];
  let args: unknown[] = [];
  let jsonl = false;
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--jsonl') {
      jsonl = true;
      continue;
    }
    if (token === '--args') {
      const raw = argv[i + 1];
      if (raw === undefined) throw new Error('--args needs a value');
      args = splitArgs(raw).map(coerceToken);
      i += 1;
      continue;
    }
    if (token === '--help' || token === '-h') throw new Error(USAGE);
    if (token.startsWith('--')) throw new Error('unknown flag: ' + token);
    positional.push(token);
  }
  if (positional.length !== 2) throw new Error(USAGE);
  return { abiPath: positional[0], name: positional[1], args, jsonl };
}

export function main(argv: string[]): number {
  try {
    const options = parseOptions(argv);
    const abi = JSON.parse(readFileSync(options.abiPath, 'utf8')) as AbiEntry[];
    if (!Array.isArray(abi)) throw new Error('abi must be a JSON array');
    if (options.jsonl) {
      process.stdout.write(runBatch(abi, options.name, readFileSync(0, 'utf8')));
      return 0;
    }
    process.stdout.write(encodeCalldata(abi, options.name, options.args) + '\n');
    return 0;
  } catch (error) {
    process.stderr.write((error as Error).message + '\n');
    return 1;
  }
}

if (process.argv[1] !== undefined && process.argv[1].endsWith('cli.ts')) {
  process.exitCode = main(process.argv.slice(2));
}
