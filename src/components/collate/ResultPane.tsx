import { useId, type ReactNode } from "react";

import { LoaderCircle, Timer } from "lucide-react";

import type { useCollation } from "@/hooks/use-collation";
import type { EngineName } from "@/lib/diff/worker";
import { formatCount } from "@/lib/folio/paths";
import { paneClass, paneHeaderClass, paneLabelClass } from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DiffView } from "@/components/diff/DiffView";

function formatElapsed(elapsed: number) {
  if (elapsed < 0.1) return "under 0.1 ms";
  if (elapsed < 10) return `${elapsed.toFixed(1)} ms`;
  if (elapsed < 1000) return `${Math.round(elapsed)} ms`;
  return `${(elapsed / 1000).toFixed(1)} s`;
}

const engineNames = { js: "JavaScript", wasm: "WebAssembly" } as const;

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground py-1 text-sm text-pretty">
      {children}
    </div>
  );
}

export function ResultPane({
  className,
  collation,
  engine,
  deep,
  onDeep,
  onEngine,
}: {
  className?: string;
  collation: ReturnType<typeof useCollation>;
  engine: EngineName;
  deep: boolean;
  onDeep: (deep: boolean) => void;
  onEngine: (engine: EngineName) => void;
}) {
  const id = useId();
  const { ready, bothFiles, check, inside, problem, comparison, pending } =
    collation;
  const result = comparison.result ?? comparison.stale;
  const sameLines = result !== null && result.added + result.removed === 0;
  const other = engine === "js" ? "wasm" : "js";

  let verdict = "";
  if (ready && check) verdict = check.identical ? "Identical" : "Different";
  else if (ready && inside && result)
    verdict = sameLines ? "Identical" : "Different";

  let body: ReactNode;
  if (!ready) {
    body = (
      <Message>
        Add text or a file on both sides. Nothing leaves your browser.
      </Message>
    );
  } else if (problem) {
    body = <Message>{problem}</Message>;
  } else if (check?.identical) {
    body = <Message>The files are the same.</Message>;
  } else if (check && !inside) {
    body = (
      <Message>Turn on Deep Scan to see what changed inside the files.</Message>
    );
  } else if (comparison.failure) {
    body = (
      <Message>
        {comparison.failure}{" "}
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 text-violet-300"
          onClick={() => onEngine(other)}
        >
          Try {engineNames[other]}
        </Button>
      </Message>
    );
  } else if (inside && result) {
    body = sameLines ? (
      <Message>
        {check
          ? "The text is the same. Only the line endings differ."
          : "No differences."}
      </Message>
    ) : (
      <div
        className={cn(
          "-mx-4 -mb-3 min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto",
          pending && "opacity-70",
        )}
      >
        <DiffView rows={result.rows} />
      </div>
    );
  }

  return (
    <section aria-labelledby={id} className={cn(paneClass, className)}>
      <div className={paneHeaderClass}>
        <h2 id={id} className={paneLabelClass}>
          Result
        </h2>
        <p
          role="status"
          className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-xs tabular-nums"
        >
          {verdict && (
            <span className="text-sm font-medium text-white">{verdict}</span>
          )}
          {ready && check && (!inside || problem) && (
            <span className="text-muted-foreground">{check.detail}</span>
          )}
          {inside && result && !sameLines && (
            <>
              <span className="text-emerald-300">
                <span aria-hidden="true">+</span>
                {formatCount(result.added)}
                <span className="sr-only"> lines added</span>
              </span>
              <span className="text-red-300">
                <span aria-hidden="true">−</span>
                {formatCount(result.removed)}
                <span className="sr-only"> lines removed</span>
              </span>
            </>
          )}
          {inside && comparison.result && (
            <span
              data-elapsed={comparison.elapsed}
              className="flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-0.5 font-medium text-violet-200"
            >
              <Timer aria-hidden="true" className="size-3.5" />
              {formatElapsed(comparison.elapsed)} in {engineNames[engine]}
            </span>
          )}
          {pending && (
            <span className="text-muted-foreground flex items-center gap-1.5">
              <LoaderCircle
                aria-hidden="true"
                className="size-3 animate-spin motion-reduce:animate-none"
              />
              {bothFiles && !check && collation.percent > 0
                ? `Comparing… ${collation.percent}%`
                : "Comparing…"}
            </span>
          )}
        </p>
        {bothFiles && (
          <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-xs text-neutral-300">
            <Switch
              size="sm"
              checked={deep}
              onCheckedChange={onDeep}
              className="focus-visible:border-violet-500 data-checked:border-violet-500 data-checked:bg-violet-500"
            />
            Deep Scan
          </label>
        )}
      </div>
      {body}
    </section>
  );
}
