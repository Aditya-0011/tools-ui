import { diffArrays } from "diff";

import type { Engine, Hunk } from "@/lib/diff/engine";

export const JS_LIMIT_SECONDS = 3;

export function createJsEngine(): Engine {
  const deadline = performance.now() + JS_LIMIT_SECONDS * 1000;

  return (before, after) => {
    const timeout = Math.max(1, deadline - performance.now());
    const changes = diffArrays(before, after, { timeout });
    if (!changes) {
      throw new Error(
        `JavaScript gave up after ${JS_LIMIT_SECONDS} seconds on these texts.`,
      );
    }
    const hunks: Hunk[] = [];
    let oldAt = 0;
    let newAt = 0;
    let open: Hunk | null = null;
    for (const { value, added, removed } of changes) {
      const count = value.length;
      if (!added && !removed) {
        oldAt += count;
        newAt += count;
        open = null;
        continue;
      }
      if (!open) {
        open = { oldStart: oldAt, oldCount: 0, newStart: newAt, newCount: 0 };
        hunks.push(open);
      }
      if (removed) {
        open.oldCount += count;
        oldAt += count;
      } else {
        open.newCount += count;
        newAt += count;
      }
    }
    return hunks;
  };
}
