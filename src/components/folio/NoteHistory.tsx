import { useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";

import { Bot, ChevronLeft, RotateCcw, Undo2, X } from "lucide-react";

import {
  useNoteVersions,
  useRestoreVersion,
  useVersionContent,
} from "@/api/folio";
import { useComparison } from "@/hooks/use-comparison";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatBytes, formatCount } from "@/lib/folio/paths";
import { historySearch, noteSearch } from "@/lib/folio/search";
import type { NoteSummary, NoteVersion } from "@/lib/folio/types";
import { primaryButtonClass, quietActionClass } from "@/lib/styles";
import { formatTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DiffView } from "@/components/diff/DiffView";
import { Error as ErrorState } from "@/components/Error";
import { FolioBreadcrumbs } from "@/components/folio/FolioBreadcrumbs";
import { PaneBar } from "@/components/folio/PaneBar";
import { IconTooltip } from "@/components/IconTooltip";

type Target = "current" | "next";

function versionLabel(version: NoteVersion) {
  if (version.restore) return "Before your restore";
  return version.source
    ? `Before ${version.source}’s edit`
    : "Before an agent’s edit";
}

function VersionList({
  versions,
  selectedId,
  onSelect,
}: {
  versions: NoteVersion[];
  selectedId: number | undefined;
  onSelect: (id: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2 p-2">
      <p className="text-muted-foreground px-2 pt-1 text-xs text-pretty">
        Copies made before an agent’s edit
      </p>
      <ul className="flex flex-col gap-px">
        {versions.map((version) => {
          const isActive = version.id === selectedId;
          const Icon = version.restore ? Undo2 : Bot;
          return (
            <li key={version.id}>
              <button
                type="button"
                aria-current={isActive ? "true" : undefined}
                className={cn(
                  "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm text-neutral-300 outline-none hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-500",
                  isActive &&
                    "bg-violet-500/15 text-violet-100 hover:bg-violet-500/20",
                )}
                onClick={() => onSelect(version.id)}
              >
                <Icon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-neutral-500"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="wrap-anywhere">{versionLabel(version)}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {formatTimestamp(version.created_at)} ·{" "}
                    {formatBytes(version.size)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-muted-foreground px-2 text-xs text-pretty">
        Kept for 30 days, up to 20 per note.
      </p>
    </div>
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground px-4 py-3 text-sm text-pretty">
      {children}
    </p>
  );
}

function DiffSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading changes"
      className="flex flex-col gap-2.5 p-4"
    >
      {["w-1/2", "w-3/4", "w-2/3", "w-5/6", "w-2/5"].map((width) => (
        <Skeleton
          key={width}
          className={cn("h-3.5 rounded-sm bg-neutral-900", width)}
        />
      ))}
    </div>
  );
}

function VersionChanges({
  userId,
  note,
  version,
  newer,
  current,
  target,
  onTarget,
  onRestored,
}: {
  userId: number;
  note: NoteSummary;
  version: NoteVersion;
  newer: NoteVersion | undefined;
  current: { version: number; content: string };
  target: Target;
  onTarget: (target: Target) => void;
  onRestored: () => void;
}) {
  const against = target === "next" ? newer : undefined;
  const before = useVersionContent(userId, note.id, version.id);
  const next = useVersionContent(userId, note.id, against?.id);
  const after = against ? next.data : current.content;
  const { result, failed } = useComparison(before.data, after);
  const restore = useRestoreVersion(userId);
  const error = before.error ?? (against ? next.error : null);
  const unchanged = result && result.added + result.removed === 0;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/10 px-4 py-2">
        <div
          role="group"
          aria-label="Compare with"
          className="flex rounded-md border border-white/10 p-0.5"
        >
          {(["current", "next"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={target === value}
              className="text-muted-foreground h-7 rounded-sm px-2.5 text-xs font-medium outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-violet-500 aria-pressed:bg-violet-500/20 aria-pressed:text-violet-100 pointer-coarse:h-9"
              onClick={() => onTarget(value)}
            >
              {value === "current" ? "Current Note" : "Next Version"}
            </button>
          ))}
        </div>
        {result && (
          <p className="flex gap-2 text-xs tabular-nums">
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
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto overscroll-contain">
        {error ? (
          <div className="p-4">
            <ErrorState
              content="version"
              onRetry={() => {
                void before.refetch();
                if (against) void next.refetch();
              }}
            />
          </div>
        ) : failed ? (
          <Message>
            These versions couldn’t be compared in this browser. You can still
            restore this one.
          </Message>
        ) : !result ? (
          <DiffSkeleton />
        ) : unchanged ? (
          <Message>
            {against
              ? "No changes between these versions."
              : "No changes. This version is the same as the note."}
          </Message>
        ) : (
          <DiffView
            key={`${version.id}-${against?.id ?? `v${current.version}`}`}
            rows={result.rows}
          />
        )}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-3 border-t border-white/10 px-4 py-2">
        <p className="text-muted-foreground mr-auto min-w-0 text-xs text-pretty max-sm:sr-only">
          Changes since {formatTimestamp(version.created_at)}
        </p>
        <Button
          size="sm"
          className={primaryButtonClass}
          disabled={
            restore.isPending ||
            before.data === undefined ||
            before.data === current.content
          }
          onClick={() => {
            if (before.data === undefined) return;
            restore.mutate(
              {
                id: note.id,
                version_id: version.id,
                version: current.version,
                content: before.data,
              },
              { onSuccess: onRestored },
            );
          }}
        >
          <RotateCcw data-icon="inline-start" aria-hidden="true" />
          {restore.isPending ? "Restoring…" : "Restore This Version"}
        </Button>
      </div>
    </div>
  );
}

export default function NoteHistory({
  userId,
  note,
  versionId,
}: {
  userId: number;
  note: NoteSummary;
  versionId: number | undefined;
}) {
  const navigate = useNavigate();
  const wide = useMediaQuery("(min-width: 1024px)");
  const history = useNoteVersions(userId, note.id);
  const [target, setTarget] = useState<Target>("current");

  const versions = history.data?.versions ?? [];
  const found = versions.findIndex((version) => version.id === versionId);
  const index = found === -1 && wide ? 0 : found;
  const selected = versions[index];
  const showList = wide || !selected;

  const close = () =>
    void navigate({ to: "/folio", search: noteSearch(note.id) });
  const select = (id: number) =>
    void navigate({
      to: "/folio",
      search: historySearch(note.id, id),
      replace: wide,
    });

  return (
    <section
      aria-label={`History of ${note.title}`}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PaneBar
        actions={
          <Button
            size="sm"
            variant="ghost"
            className={quietActionClass}
            onClick={close}
          >
            <X data-icon="inline-start" aria-hidden="true" />
            Close
          </Button>
        }
      >
        {!wide && (
          <IconTooltip label="Back">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={showList ? "Back to the note" : "Back to versions"}
              className={cn(quietActionClass, "-ml-2 shrink-0")}
              onClick={
                showList
                  ? close
                  : () =>
                      void navigate({
                        to: "/folio",
                        search: historySearch(note.id),
                        replace: true,
                      })
              }
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
          </IconTooltip>
        )}
        <FolioBreadcrumbs folder={note.folder} current={note.title} />
        <span className="shrink-0 text-xs text-violet-300">History</span>
      </PaneBar>
      {history.isPending ? (
        <DiffSkeleton />
      ) : history.error || !history.data ? (
        <div className="p-4">
          <ErrorState
            content="history"
            onRetry={() => void history.refetch()}
          />
        </div>
      ) : versions.length === 0 ? (
        <Message>
          No earlier versions. When an AI assistant edits this note, the text
          from before its edit is kept here for 30 days. Your own edits aren’t
          recorded.
        </Message>
      ) : (
        <div className="flex min-h-0 flex-1">
          {showList && (
            <div
              className={cn(
                "min-h-0 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto",
                wide ? "w-60 shrink-0 border-r border-white/10" : "flex-1",
              )}
            >
              <VersionList
                versions={versions}
                selectedId={selected?.id}
                onSelect={select}
              />
            </div>
          )}
          {selected && (
            <VersionChanges
              userId={userId}
              note={note}
              version={selected}
              newer={versions[index - 1]}
              current={history.data.current}
              target={target}
              onTarget={setTarget}
              onRestored={close}
            />
          )}
        </div>
      )}
    </section>
  );
}
