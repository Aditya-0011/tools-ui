import { useState } from "react";

import { UnfoldVertical } from "lucide-react";

import type { DiffRow } from "@/lib/diff/compare";
import { formatCount } from "@/lib/folio/paths";
import { cn } from "@/lib/utils";

const CONTEXT = 3;
const MIN_FOLD = 2;
const PAGE = 1500;

type Block =
  | { type: "rows"; from: number; to: number }
  | { type: "fold"; from: number; to: number };

function buildBlocks(rows: DiffRow[], opened: ReadonlySet<number>): Block[] {
  const blocks: Block[] = [];
  const push = (type: Block["type"], from: number, to: number) => {
    if (from >= to) return;
    const last = blocks.at(-1);
    if (type === "rows" && last?.type === "rows") last.to = to;
    else blocks.push({ type, from, to });
  };

  let at = 0;
  while (at < rows.length) {
    let end = at;
    const same = rows[at].kind === "same";
    while (end < rows.length && (rows[end].kind === "same") === same) end += 1;
    if (!same) {
      push("rows", at, end);
      at = end;
      continue;
    }
    const from = at === 0 ? 0 : at + CONTEXT;
    const to = end === rows.length ? end : end - CONTEXT;
    if (to - from < MIN_FOLD || opened.has(from)) {
      push("rows", at, end);
    } else {
      push("rows", at, from);
      push("fold", from, to);
      push("rows", to, end);
    }
    at = end;
  }
  return blocks;
}

const rowClass = {
  same: "text-neutral-400",
  added: "bg-emerald-500/10 text-emerald-100",
  removed: "bg-red-500/10 text-red-100",
} as const;

const signClass = {
  same: "",
  added: "text-emerald-300",
  removed: "text-red-300",
} as const;

const wordClass = {
  same: "",
  added: "bg-emerald-500/35",
  removed: "bg-red-500/35",
} as const;

const signs = { same: "", added: "+", removed: "−" } as const;
const spoken = { same: "", added: "Added: ", removed: "Removed: " } as const;

function Row({ row }: { row: DiffRow }) {
  return (
    <div
      className={cn("flex pr-4", rowClass[row.kind])}
      data-diff-row={row.kind}
    >
      <span
        aria-hidden="true"
        className={cn(
          "w-9 shrink-0 text-center select-none",
          signClass[row.kind],
        )}
      >
        {signs[row.kind]}
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
        <span className="sr-only">{spoken[row.kind]}</span>
        {row.parts
          ? row.parts.map((part, index) =>
              part.changed ? (
                <span
                  key={index}
                  className={cn("rounded-sm", wordClass[row.kind])}
                >
                  {part.text}
                </span>
              ) : (
                part.text
              ),
            )
          : row.text || " "}
      </span>
    </div>
  );
}

export function DiffView({ rows }: { rows: DiffRow[] }) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const [limit, setLimit] = useState(PAGE);

  let left = limit;
  let hidden = 0;
  const visible: Block[] = [];
  for (const block of buildBlocks(rows, opened)) {
    if (block.type === "fold") {
      if (left > 0) visible.push(block);
      continue;
    }
    const shown = Math.min(left, block.to - block.from);
    if (shown > 0) visible.push({ ...block, to: block.from + shown });
    hidden += block.to - block.from - shown;
    left -= shown;
  }

  return (
    <div className="py-2 font-mono text-[0.8125rem] leading-relaxed">
      {visible.map((block) => {
        const count = block.to - block.from;
        return block.type === "rows" ? (
          rows
            .slice(block.from, block.to)
            .map((row, index) => <Row key={block.from + index} row={row} />)
        ) : (
          <button
            key={`fold-${block.from}`}
            type="button"
            className="my-1 flex w-full items-center gap-2 bg-violet-500/10 px-3 py-1 text-left font-sans text-xs text-violet-300 outline-none hover:bg-violet-500/20 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-inset pointer-coarse:py-2.5"
            onClick={() => setOpened((now) => new Set(now).add(block.from))}
          >
            <UnfoldVertical aria-hidden="true" className="size-3.5 shrink-0" />
            {formatCount(count)} unchanged lines
          </button>
        );
      })}
      {hidden > 0 && (
        <button
          type="button"
          className="mt-2 w-full px-3 py-2 font-sans text-xs text-violet-300 outline-none hover:bg-violet-500/10 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-inset"
          onClick={() => setLimit((now) => now + PAGE)}
        >
          Show More ({formatCount(hidden)} lines left)
        </button>
      )}
    </div>
  );
}
