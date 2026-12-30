import { useEffect, useState } from "react";

import { useComparison } from "@/hooks/use-comparison";
import {
  compareFiles,
  plainLines,
  readText,
  type FileCheck,
  type FileText,
} from "@/lib/collate/files";
import type { EngineName } from "@/lib/diff/worker";

const TYPING_DELAY = 150;

export type Side = { text: string; file: File | null };

export const isEmpty = (side: Side) => side.file === null && side.text === "";

type Checked = {
  before: File;
  after: File;
  percent: number;
  check: FileCheck | null;
  problem: string | null;
};

function useFileCheck(before: File | null, after: File | null) {
  const [checked, setChecked] = useState<Checked | null>(null);

  useEffect(() => {
    if (!before || !after) return;
    const abort = new AbortController();
    const report = (part: Partial<Checked>) => {
      if (abort.signal.aborted) return;
      setChecked({
        before,
        after,
        percent: 0,
        check: null,
        problem: null,
        ...part,
      });
    };
    compareFiles(before, after, abort.signal, (percent) =>
      report({ percent }),
    ).then(
      (check) => report({ check }),
      () =>
        report({
          problem: "Couldn’t read the files. If one changed, open it again.",
        }),
    );
    return () => abort.abort();
  }, [before, after]);

  return checked && checked.before === before && checked.after === after
    ? checked
    : null;
}

function useFileText(file: File | null, enabled: boolean): FileText | null {
  const [read, setRead] = useState<{ file: File; value: FileText } | null>(
    null,
  );

  useEffect(() => {
    if (!file || !enabled) return;
    let live = true;
    void readText(file).then((value) => {
      if (live) setRead({ file, value });
    });
    return () => {
      live = false;
    };
  }, [file, enabled]);

  return read && read.file === file ? read.value : null;
}

export function useCollation(
  before: Side,
  after: Side,
  deep: boolean,
  engine: EngineName,
) {
  const ready = !isEmpty(before) && !isEmpty(after);
  const bothFiles = before.file !== null && after.file !== null;
  const files = useFileCheck(
    bothFiles ? before.file : null,
    bothFiles ? after.file : null,
  );
  const check = files?.check ?? null;
  const inside = ready && (!bothFiles || (deep && check?.identical === false));

  const oldFile = useFileText(before.file, inside);
  const newFile = useFileText(after.file, inside);
  const oldRead: FileText | null = before.file
    ? oldFile
    : { text: before.text };
  const newRead: FileText | null = after.file ? newFile : { text: after.text };
  const texts =
    inside && oldRead && newRead && "text" in oldRead && "text" in newRead
      ? { before: plainLines(oldRead.text), after: plainLines(newRead.text) }
      : null;
  const comparison = useComparison(texts?.before, texts?.after, {
    engine,
    delay: TYPING_DELAY,
  });

  const problems = inside
    ? [oldRead, newRead].flatMap((read) =>
        read && "problem" in read ? [read.problem] : [],
      )
    : [];
  if (files?.problem) problems.push(files.problem);

  return {
    ready,
    bothFiles,
    check,
    percent: files?.percent ?? 0,
    inside,
    problem: problems[0] ?? null,
    comparison,
    pending:
      ready &&
      problems.length === 0 &&
      ((bothFiles && !check) ||
        (inside && (texts === null || comparison.pending))),
  };
}
