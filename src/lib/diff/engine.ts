export type Hunk = {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
};

export type Part = { text: string; changed: boolean };

export type Engine = (before: string[], after: string[]) => Hunk[];

type Exports = {
  memory: WebAssembly.Memory;
  reserve: (size: number) => number;
  compare: (text: number, oldSize: number, newSize: number) => number;
  hunks: () => number;
};

const TOKEN = /[\p{L}\p{M}\p{N}_]+|\s+|[^\s\p{L}\p{M}\p{N}_]/gu;

export async function loadEngine(source: ArrayBuffer): Promise<Engine> {
  const { instance } = await WebAssembly.instantiate(source);
  const xdiff = instance.exports as Exports;
  const encoder = new TextEncoder();

  return (before, after) => {
    const oldBytes = encoder.encode(before.join("\n") + "\n");
    const newBytes = encoder.encode(after.join("\n") + "\n");
    const text = xdiff.reserve(oldBytes.length + newBytes.length) >>> 0;
    if (text === 0) throw new Error("Not enough memory to compare");
    const memory = new Uint8Array(xdiff.memory.buffer);
    memory.set(oldBytes, text);
    memory.set(newBytes, text + oldBytes.length);

    const count = xdiff.compare(text, oldBytes.length, newBytes.length);
    if (count < 0) throw new Error("Comparing failed");
    const values = new Int32Array(
      xdiff.memory.buffer,
      xdiff.hunks() >>> 0,
      count * 4,
    );
    return Array.from({ length: count }, (_, index) => ({
      oldStart: values[index * 4],
      oldCount: values[index * 4 + 1],
      newStart: values[index * 4 + 2],
      newCount: values[index * 4 + 3],
    }));
  };
}

function toParts(tokens: string[], ranges: [start: number, count: number][]) {
  const parts: Part[] = [];
  let at = 0;
  const push = (end: number, changed: boolean) => {
    if (end > at) parts.push({ text: tokens.slice(at, end).join(""), changed });
    at = end;
  };
  for (const [start, count] of ranges) {
    push(start, false);
    push(start + count, true);
  }
  push(tokens.length, false);
  return parts;
}

const keptLength = (parts: Part[]) =>
  parts.reduce(
    (sum, part) => sum + (part.changed ? 0 : part.text.trim().length),
    0,
  );

export function wordParts(
  engine: Engine,
  before: string,
  after: string,
): { before: Part[]; after: Part[] } | null {
  const oldTokens = before.match(TOKEN) ?? [];
  const newTokens = after.match(TOKEN) ?? [];
  const hunks = engine(oldTokens, newTokens);
  const result = {
    before: toParts(
      oldTokens,
      hunks.map((hunk) => [hunk.oldStart, hunk.oldCount]),
    ),
    after: toParts(
      newTokens,
      hunks.map((hunk) => [hunk.newStart, hunk.newCount]),
    ),
  };
  const longest = Math.max(before.trim().length, after.trim().length);
  return keptLength(result.before) * 4 >= longest ? result : null;
}
