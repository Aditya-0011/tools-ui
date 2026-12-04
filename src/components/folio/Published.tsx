import { useState } from "react";
import { Link } from "@tanstack/react-router";

import {
  Copy,
  ExternalLink,
  Globe,
  GlobeLock,
  RefreshCw,
  RotateCw,
  X,
} from "lucide-react";

import { useFolio } from "@/hooks/use-folio";
import {
  copyLink,
  noteLink,
  usePublishActions,
  usePublishing,
} from "@/hooks/use-publishing";
import { displayUrl, publicNoteUrl } from "@/lib/folio/publish";
import type { NoteSummary, PublishedNote } from "@/lib/folio/types";
import { formatCount } from "@/lib/folio/paths";
import { noteSearch } from "@/lib/folio/search";
import {
  cancelButtonClass,
  destructiveButtonClass,
  destructiveDialogClass,
  lockedActionClass,
  quietActionClass,
} from "@/lib/styles";
import { formatTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/IconTooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const DATE = { day: "numeric", month: "short", year: "numeric" } as const;

export function PublishedMark({
  note,
  className,
}: {
  note: NoteSummary;
  className?: string;
}) {
  if (!note.published) return null;
  const url = noteLink(note);
  return (
    <Globe
      role="img"
      aria-label="Published"
      data-published=""
      className={cn("size-3.5 shrink-0 text-emerald-400/80", className)}
    >
      <title>{url ? `Published at ${displayUrl(url)}` : "Published"}</title>
    </Globe>
  );
}

export function PublishedStatus({
  note,
  entry,
}: {
  note: NoteSummary;
  entry?: PublishedNote;
}) {
  const url = noteLink(note, entry);
  if (!note.published || !url) return null;
  const outdated = entry?.outdated === true;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={
              outdated
                ? `Published, outdated. Open ${displayUrl(url)}`
                : `Published. Open ${displayUrl(url)}`
            }
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-sm text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500",
              outdated ? "text-amber-300" : "text-emerald-300",
            )}
          />
        }
      >
        <Globe aria-hidden="true" className="size-3.5" />
        <span className="max-lg:sr-only">
          {outdated ? "Published · Outdated" : "Published"}
        </span>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5 rounded-md">
        <span translate="no" className="break-all">
          {displayUrl(url)}
        </span>
        {outdated && (
          <span className="opacity-70">
            The published copy is older than the saved note.
          </span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export function UnpublishDialog({
  title,
  open,
  pending,
  onConfirm,
  onOpenChange,
}: {
  title: string;
  open: boolean;
  pending: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <AlertDialogContent className={destructiveDialogClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>Unpublish this note?</AlertDialogTitle>
          <AlertDialogDescription>
            The public page for{" "}
            <span
              className="font-medium wrap-anywhere text-neutral-100"
              title={title}
            >
              {title}
            </span>{" "}
            stops working right away. Publishing it again later brings back the
            same link.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={cancelButtonClass} disabled={pending}>
            <X className="size-4" aria-hidden="true" />
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className={destructiveButtonClass}
            onClick={onConfirm}
            disabled={pending}
          >
            <GlobeLock className="size-4" aria-hidden="true" />
            {pending ? "Unpublishing…" : "Unpublish"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const rowActionClass = cn(quietActionClass, "pointer-coarse:size-9");

function PublishedRow({
  entry,
  busy,
  onUpdate,
  onUnpublish,
  onNavigate,
}: {
  entry: PublishedNote;
  busy: boolean;
  onUpdate: () => void;
  onUnpublish: () => void;
  onNavigate: () => void;
}) {
  const url = publicNoteUrl(entry.url);
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex min-w-0 items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            to="/folio"
            search={noteSearch(entry.id)}
            onClick={onNavigate}
            className="truncate rounded-sm text-sm font-medium text-neutral-100 outline-none hover:text-violet-300 focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            {entry.title || "Untitled"}
          </Link>
          <p className="text-muted-foreground flex flex-wrap gap-x-1.5 text-xs tabular-nums">
            <span className="max-w-full truncate">
              {entry.folder || "Top level"}
            </span>
            {entry.published_at && (
              <span className="whitespace-nowrap">
                <span aria-hidden="true">· </span>
                Published {formatTimestamp(entry.published_at, DATE)}
              </span>
            )}
          </p>
        </div>
        <div className="-mr-2 flex shrink-0 items-center gap-0.5">
          {url && (
            <>
              <IconTooltip label="Copy Link">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Copy link to ${entry.title}`}
                  className={rowActionClass}
                  onClick={() => void copyLink(url)}
                >
                  <Copy aria-hidden="true" />
                </Button>
              </IconTooltip>
              <IconTooltip label="Open Published Page">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Open published page of ${entry.title}`}
                  className={rowActionClass}
                  render={
                    <a href={url} target="_blank" rel="noopener noreferrer" />
                  }
                  nativeButton={false}
                >
                  <ExternalLink aria-hidden="true" />
                </Button>
              </IconTooltip>
            </>
          )}
          <IconTooltip label="Unpublish">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Unpublish ${entry.title}`}
              disabled={busy}
              focusableWhenDisabled
              className={cn(
                rowActionClass,
                "hover:bg-red-500/10 hover:text-red-400",
                lockedActionClass,
              )}
              onClick={onUnpublish}
            >
              <GlobeLock aria-hidden="true" />
            </Button>
          </IconTooltip>
        </div>
      </div>
      {entry.outdated && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-amber-200">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-amber-400"
            />
            Outdated: the note changed after publishing.
          </span>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            className="-ml-2 h-7 rounded-md px-2 text-xs font-medium text-violet-300 hover:bg-violet-500/10 hover:text-violet-200"
            onClick={onUpdate}
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Update
          </Button>
        </div>
      )}
    </li>
  );
}

export function PublishedSheet() {
  const { closeDialog } = useFolio();
  const publishing = usePublishing();
  const actions = usePublishActions();
  const [confirm, setConfirm] = useState<PublishedNote | null>(null);
  const count = publishing.notes.length;
  const busyId = actions.pendingId;

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) closeDialog();
      }}
    >
      <SheetContent
        side="right"
        className="gap-0 overscroll-contain border-white/10 bg-neutral-950 p-0 data-[side=right]:w-[min(28rem,100vw)] data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="border-b border-white/10 px-4 py-3 pr-14">
          <SheetTitle>Published notes</SheetTitle>
          <SheetDescription className="flex flex-wrap gap-x-1.5 text-xs text-pretty">
            <span>Anyone with a link can read these notes.</span>
            {publishing.max > 0 && (
              <span className="whitespace-nowrap text-neutral-300 tabular-nums">
                {formatCount(count)} / {formatCount(publishing.max)} published
              </span>
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto">
          {publishing.isPending ? (
            <div
              role="status"
              aria-label="Loading published notes"
              className="flex flex-col gap-4 px-4 py-4"
            >
              {["w-2/3", "w-1/2", "w-3/5"].map((width) => (
                <div key={width} className="flex flex-col gap-2">
                  <Skeleton
                    className={cn("h-3.5 rounded-sm bg-neutral-900", width)}
                  />
                  <Skeleton className="h-3 w-1/3 rounded-sm bg-neutral-900" />
                </div>
              ))}
            </div>
          ) : publishing.isError ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-2 px-4 py-4"
            >
              <p className="text-sm text-red-300">
                Couldn&apos;t load your published notes.
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={quietActionClass}
                onClick={() => void publishing.refetch()}
              >
                <RotateCw data-icon="inline-start" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : count === 0 ? (
            <p className="text-muted-foreground px-4 py-4 text-sm text-pretty">
              No published notes yet. Open a note and choose Publish from its ⋯
              menu.
            </p>
          ) : (
            <ul className="divide-y divide-white/5">
              {publishing.notes.map((entry) => (
                <PublishedRow
                  key={entry.id}
                  entry={entry}
                  busy={busyId === entry.id}
                  onUpdate={() => void actions.update(entry.id)}
                  onUnpublish={() => setConfirm(entry)}
                  onNavigate={closeDialog}
                />
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
      <UnpublishDialog
        title={confirm?.title ?? ""}
        open={confirm !== null}
        pending={actions.unpublishing}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        onConfirm={() => {
          if (!confirm) return;
          void actions.unpublish(confirm.id).then(() => setConfirm(null));
        }}
      />
    </Sheet>
  );
}
