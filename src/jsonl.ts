import { encodeCalldata, type AbiEntry } from './abi.ts';

export type BatchLine = { args?: unknown[] };

export function runBatch(abi: AbiEntry[], name: string, input: string): string {
  const out: string[] = [];
  const lines = input.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (line.length === 0) continue;
    try {
      const request = JSON.parse(line) as BatchLine;
      const args = Array.isArray(request.args) ? request.args : [];
      out.push(JSON.stringify({ index, calldata: encodeCalldata(abi, name, args) }));
    } catch (error) {
      out.push(JSON.stringify({ index, error: (error as Error).message }));
    }
  }
  return out.length === 0 ? '' : out.join('\n') + '\n';
}
