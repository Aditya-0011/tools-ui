import { wordParts, type Engine, type Part } from "@/lib/diff/engine";

export type DiffRow = {
  kind: "same" | "added" | "removed";
  text: string;
  oldLine?: number;
  newLine?: number;
  parts?: Part[];
};

export type Comparison = {
  rows: DiffRow[];
  added: number;
  removed: number;
};

const MAX_WORD_PAIRS = 400;
const MAX_WORD_LINE = 4000;

export function compareTexts(
  engine: Engine,
  before: string,
  after: string,
): Comparison {
  const oldLines = before.split("\n");
  const newLines = after.split("\n");
  const rows: DiffRow[] = [];
  let added = 0;
  let removed = 0;
  let oldAt = 0;
  let newAt = 0;
  let pairs = 0;

  const copyUntil = (oldEnd: number) => {
    while (oldAt < oldEnd) {
      rows.push({
        kind: "same",
        text: oldLines[oldAt],
        oldLine: ++oldAt,
        newLine: ++newAt,
      });
    }
  };

  for (const hunk of engine(oldLines, newLines)) {
    copyUntil(hunk.oldStart);
    const first = rows.length;
    for (let i = 0; i < hunk.oldCount; i += 1) {
      rows.push({ kind: "removed", text: oldLines[oldAt], oldLine: ++oldAt });
    }
    for (let i = 0; i < hunk.newCount; i += 1) {
      rows.push({ kind: "added", text: newLines[newAt], newLine: ++newAt });
    }
    removed += hunk.oldCount;
    added += hunk.newCount;

    const matched = Math.min(hunk.oldCount, hunk.newCount);
    for (let i = 0; i < matched && pairs < MAX_WORD_PAIRS; i += 1) {
      const from = rows[first + i];
      const to = rows[first + hunk.oldCount + i];
      if (from.text.length + to.text.length > MAX_WORD_LINE) continue;
      pairs += 1;
      let words: ReturnType<typeof wordParts>;
      try {
        words = wordParts(engine, from.text, to.text);
      } catch {
        pairs = MAX_WORD_PAIRS;
        break;
      }
      if (!words) continue;
      from.parts = words.before;
      to.parts = words.after;
    }
  }
  copyUntil(oldLines.length);

  return { rows, added, removed };
}
