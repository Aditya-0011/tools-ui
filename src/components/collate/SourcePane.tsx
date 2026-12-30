import { useId, useRef, useState, type DragEvent } from "react";

import { FileText, Upload, X } from "lucide-react";

import { isEmpty, type Side } from "@/hooks/use-collation";
import { formatBytes, formatCount } from "@/lib/folio/paths";
import {
  editorClass,
  paneClass,
  paneHeaderClass,
  paneLabelClass,
} from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IconTooltip } from "@/components/IconTooltip";

const INLINE_LIMIT = 1_000_000;

function lineCount(text: string) {
  let count = 1;
  for (
    let at = text.indexOf("\n");
    at !== -1;
    at = text.indexOf("\n", at + 1)
  ) {
    count += 1;
  }
  return count === 1 ? "1 line" : `${formatCount(count)} lines`;
}

export function SourcePane({
  title,
  side,
  className,
  onChange,
}: {
  title: string;
  side: Side;
  className?: string;
  onChange: (side: Side) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const id = useId();
  const name = title.toLowerCase();

  const onDragOver = (event: DragEvent) => {
    if (![...event.dataTransfer.types].includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragging(true);
  };

  const onDrop = (event: DragEvent) => {
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (!file) return;
    event.preventDefault();
    onChange({ text: "", file });
  };

  return (
    <section
      aria-labelledby={id}
      className={cn(paneClass, className)}
      onDragOver={onDragOver}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={onDrop}
    >
      <div className={paneHeaderClass}>
        <h2 id={id} className={paneLabelClass}>
          {title}
        </h2>
        {!isEmpty(side) && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {side.file ? formatBytes(side.file.size) : lineCount(side.text)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <IconTooltip label="Open File">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Open the ${name} file`}
              className="rounded-md text-neutral-400 hover:text-violet-300"
              onClick={() => input.current?.click()}
            >
              <Upload aria-hidden="true" />
            </Button>
          </IconTooltip>
          {!isEmpty(side) && (
            <IconTooltip label={`Clear ${title}`}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Clear ${name}`}
                className="rounded-md text-neutral-400 hover:text-white"
                onClick={() => onChange({ text: "", file: null })}
              >
                <X aria-hidden="true" />
              </Button>
            </IconTooltip>
          )}
          <input
            ref={input}
            type="file"
            hidden
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onChange({ text: "", file });
            }}
          />
        </div>
      </div>

      {side.file ? (
        <p className="flex min-w-0 items-center gap-2 py-2 text-sm">
          <FileText
            aria-hidden="true"
            className="size-4 shrink-0 text-violet-400"
          />
          <span className="truncate text-neutral-200" title={side.file.name}>
            {side.file.name}
          </span>
        </p>
      ) : (
        <Textarea
          aria-labelledby={id}
          name={name}
          value={side.text}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          placeholder="Paste text or drop a file…"
          className={editorClass}
          onChange={(event) =>
            onChange({ text: event.target.value, file: null })
          }
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text/plain");
            if (pasted.length <= INLINE_LIMIT || side.text !== "") return;
            event.preventDefault();
            onChange({ text: "", file: new File([pasted], "Pasted text") });
          }}
        />
      )}

      {dragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-neutral-950/90 text-sm font-medium text-violet-300 shadow-[inset_0_0_0_2px_var(--color-violet-500)]"
        >
          Drop to use this file
        </div>
      )}
    </section>
  );
}
