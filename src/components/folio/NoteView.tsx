import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  Copy,
  Download,
  Ellipsis,
  ExternalLink,
  FilePen,
  Globe,
  GlobeLock,
  History,
  Link2,
  Lock,
  LockKeyhole,
  LockKeyholeOpen,
  PencilLine,
  RefreshCw,
  Save,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";

import { describeError } from "@/api/handler";
import { loadContent, useNoteContent } from "@/api/folio";
import { usePlainContent, useVault, type VaultStatus } from "@/api/vault";
import { useNoteEditor } from "@/hooks/use-note-editor";
import { useFolio } from "@/hooks/use-folio";
import {
  copyLink,
  noteLink,
  openLink,
  usePublishActions,
  usePublishing,
} from "@/hooks/use-publishing";
import { dropDraft, readDraft, type Draft } from "@/lib/folio/cache";
import { getEditorId } from "@/lib/folio/editor";
import { fileNameFromTitle, formatBytes } from "@/lib/folio/paths";
import { presenceFor, presenceStore } from "@/lib/folio/presence";
import { folderSearch } from "@/lib/folio/search";
import type { NoteLock, NoteSummary } from "@/lib/folio/types";
import { decryptContent } from "@/lib/folio/vault";
import { lockVault } from "@/lib/folio/vault-session";
import {
  alertDialogClass,
  cancelButtonClass,
  destructiveButtonClass,
  destructiveDialogClass,
  primaryButtonClass,
  quietActionClass,
  readingClass,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Error as ErrorState } from "@/components/Error";
import { LeaveGuard } from "@/components/folio/LeaveGuard";
import { FolioBreadcrumbs } from "@/components/folio/FolioBreadcrumbs";
import {
  MarkdownSkeleton,
  MarkdownView,
  NoteEditor,
} from "@/components/folio/NoteEditor";
import { BackButton, PaneBar } from "@/components/folio/PaneBar";
import { PublishedStatus, UnpublishDialog } from "@/components/folio/Published";

const NoteHistory = lazy(() => import("@/components/folio/NoteHistory"));

const TIME = { hour: "2-digit", minute: "2-digit" } as const;

function lockTime(lock: NoteLock | undefined) {
  return lock?.locked_at ? formatTimestamp(lock.locked_at, TIME) : null;
}

function lockHolder(lock: NoteLock | undefined) {
  return lock?.editor_label || "another device";
}

function isForeignLock(lock: NoteLock | undefined) {
  if (!lock?.editor_id || lock.editor_id === getEditorId()) return false;
  if (!lock.expires_at) return true;
  return Date.parse(lock.expires_at) > Date.now();
}

type Tone = "info" | "warning" | "danger";

const toneClass: Record<Tone, string> = {
  info: "text-violet-200 [&_[data-notice-icon]]:text-violet-400",
  warning: "text-amber-100 [&_[data-notice-icon]]:text-amber-400",
  danger: "text-red-100 [&_[data-notice-icon]]:text-red-400",
};

const noticeButtonClass =
  "h-7 rounded-md px-2 text-xs font-medium text-neutral-200 hover:bg-white/5 hover:text-white";

const noticePrimaryClass =
  "h-7 rounded-md px-2 text-xs font-medium text-violet-300 hover:bg-violet-500/10 hover:text-violet-200";

function Notice({
  tone,
  icon,
  children,
  actions,
}: {
  tone: Tone;
  icon: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      role={tone === "info" ? "status" : "alert"}
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 px-4 py-1.5 text-xs",
        toneClass[tone],
      )}
    >
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-2 py-1">
        <span
          aria-hidden="true"
          data-notice-icon=""
          className="mt-px shrink-0 [&_svg]:size-3.5"
        >
          {icon}
        </span>
        <p className="min-w-0 text-pretty">{children}</p>
      </div>
      {actions && (
        <div className="-mr-2 flex shrink-0 flex-wrap items-center gap-1">
          {actions}
        </div>
      )}
    </div>
  );
}

function downloadMarkdown(title: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileNameFromTitle(title);
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Couldn't copy. Select the text and copy it manually.");
  }
}

function LockedNote({
  status,
  onUnlock,
}: {
  status: VaultStatus;
  onUnlock: () => void;
}) {
  const missing = status === "none";
  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-md border border-white/10 text-violet-400"
      >
        <LockKeyhole className="size-4" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium text-neutral-100">
          This note is encrypted
        </h2>
        <p className="text-muted-foreground max-w-prose text-sm text-pretty">
          {missing
            ? "Encryption isn't set up for your account anymore, so this note can't be opened."
            : status === "error"
              ? "Couldn't check your encryption settings. Reload the page to try again."
              : "Unlock encrypted notes with your encryption password to read or edit it."}
        </p>
      </div>
      {status === "locked" && (
        <Button size="sm" className={primaryButtonClass} onClick={onUnlock}>
          <LockKeyholeOpen data-icon="inline-start" aria-hidden="true" />
          Unlock
        </Button>
      )}
    </div>
  );
}

export function NoteView({ note }: { note: NoteSummary }) {
  const queryClient = useQueryClient();
  const { userId, history, versionId, openDialog, openHistory } = useFolio();
  const content = useNoteContent(userId, note);
  const vault = useVault(userId);
  const editor = useNoteEditor({
    userId,
    note,
    loaded: content.data,
    vaultKey: vault.key,
  });
  const plain = usePlainContent({
    userId,
    loaded: content.data,
    encrypted: note.encrypted,
    epoch: vault.epoch,
  });
  const locked = note.encrypted && vault.status !== "unlocked";
  const readable = note.encrypted ? plain.data : content.data?.content;
  const peers = useSyncExternalStore(
    presenceStore.subscribe,
    presenceStore.getSnapshot,
  );
  const presence = presenceFor(peers, note.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmTakeOver, setConfirmTakeOver] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [saveFirst, setSaveFirst] = useState<"publish" | "update" | null>(null);
  const [encryptBlocked, setEncryptBlocked] = useState(false);
  const publishing = usePublishing();
  const publishActions = usePublishActions();
  const publishedEntry = publishing.byId.get(note.id);
  const publicUrl = noteLink(note, publishedEntry);
  const outdated = publishedEntry?.outdated === true;
  const publishBusy = publishActions.pendingId === note.id;

  const key = vault.key;
  const encrypted = note.encrypted;
  useEffect(() => {
    let active = true;
    const resolve = async (): Promise<Draft | null> => {
      if (readable === undefined) return null;
      if (encrypted && !key) return null;
      const found = await readDraft(userId, note.id);
      if (!found) return null;
      if (Boolean(found.encrypted) !== encrypted) {
        await dropDraft(userId, note.id);
        return null;
      }
      if (!encrypted || !key) {
        return found.content !== readable ? found : null;
      }
      try {
        const text = await decryptContent(key, note.id, found.content);
        return text !== readable ? { ...found, content: text } : null;
      } catch {
        await dropDraft(userId, note.id);
        return null;
      }
    };
    void resolve().then((next) => {
      if (active) setDraft(next);
    });
    return () => {
      active = false;
    };
  }, [encrypted, key, note.id, readable, userId]);

  const { mode } = editor;
  const showsEditor =
    mode === "editing" || mode === "conflict" || mode === "lost";
  const offerDraft =
    draft !== null && !showsEditor && mode !== "acquiring" && !locked;

  const exportNote = async (unlockedKey: CryptoKey | null = key) => {
    if (showsEditor) {
      downloadMarkdown(note.title, editor.text);
      return;
    }
    if (note.encrypted && !unlockedKey) {
      openDialog({
        type: "vault-unlock",
        after: (next) => void exportNote(next),
      });
      return;
    }
    try {
      const loaded =
        content.data ?? (await loadContent(queryClient, userId, note));
      const text =
        note.encrypted && unlockedKey
          ? await decryptContent(unlockedKey, note.id, loaded.content)
          : loaded.content;
      downloadMarkdown(note.title, text);
    } catch (error) {
      toast.error(describeError(error));
    }
  };

  const unlock = () => openDialog({ type: "vault-unlock" });

  const changeEncryption = (target: boolean, afterUnpublish = false) => {
    if (target && note.published && !afterUnpublish) {
      setEncryptBlocked(true);
      return;
    }
    if (vault.status === "unlocked") {
      void editor.setEncryption(target);
      return;
    }
    const after = (next: CryptoKey) => void editor.setEncryption(target, next);
    if (vault.status === "none") openDialog({ type: "vault-setup", after });
    else if (vault.status === "locked") {
      openDialog({ type: "vault-unlock", after });
    } else {
      toast.error("Couldn't check your encryption settings. Try again.");
    }
  };

  const runPublish = (kind: "publish" | "update") =>
    kind === "update"
      ? publishActions.update(note.id)
      : publishActions.publish(note.id);

  const startPublish = (kind: "publish" | "update") => {
    if (editor.dirty) {
      setSaveFirst(kind);
      return;
    }
    void runPublish(kind);
  };

  const saveAndPublish = async () => {
    const kind = saveFirst;
    if (!kind) return;
    const saved = await editor.save();
    setSaveFirst(null);
    if (saved) await runPublish(kind);
  };

  const cancel = () => {
    if (editor.dirty) setConfirmDiscard(true);
    else editor.stopEditing({ discard: true });
  };

  const meta = [
    note.updated_at ? `Updated ${formatTimestamp(note.updated_at)}` : null,
    formatBytes(note.size),
  ]
    .filter(Boolean)
    .join(" · ");

  const viewLock = content.data?.lock;

  const status = editor.dirty ? (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-amber-300">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-400" />
      <span className="max-sm:sr-only">Unsaved changes</span>
    </span>
  ) : mode === "editing" ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-violet-300 max-lg:hidden">
      <Lock aria-hidden="true" className="size-3" />
      Editing here
    </span>
  ) : mode === "view" && isForeignLock(viewLock) ? null : note.encrypted ? (
    <span className="text-muted-foreground hidden shrink-0 truncate text-xs tabular-nums xl:inline">
      {meta}
    </span>
  ) : (
    <span className="text-muted-foreground hidden shrink-0 truncate text-xs tabular-nums xl:inline">
      {meta}
    </span>
  );

  if (history && !note.encrypted && !showsEditor && mode !== "acquiring") {
    return (
      <Suspense
        fallback={
          <div className="p-4">
            <MarkdownSkeleton />
          </div>
        }
      >
        <NoteHistory userId={userId} note={note} versionId={versionId} />
      </Suspense>
    );
  }

  return (
    <article
      className="flex min-h-0 flex-1 flex-col"
      aria-labelledby="note-heading"
    >
      <LeaveGuard
        when={editor.dirty}
        onDiscard={() => editor.stopEditing({ discard: true })}
      />
      <h1 id="note-heading" className="sr-only">
        {note.title}
      </h1>
      <PaneBar
        actions={
          <>
            {showsEditor ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className={quietActionClass}
                  onClick={cancel}
                  disabled={editor.saving}
                >
                  {mode === "editing" ? "Cancel" : "Close"}
                </Button>
                {mode === "editing" && (
                  <Button
                    size="sm"
                    className={primaryButtonClass}
                    onClick={() => void editor.save()}
                    disabled={editor.saving}
                    aria-keyshortcuts="Control+S Meta+S"
                  >
                    <Save data-icon="inline-start" aria-hidden="true" />
                    {editor.saving ? "Saving…" : "Save"}
                  </Button>
                )}
              </>
            ) : mode === "blocked" || locked ? null : (
              <Button
                size="sm"
                className={primaryButtonClass}
                onClick={() => void editor.startEdit()}
                disabled={
                  mode === "acquiring" ||
                  editor.converting ||
                  !content.data ||
                  readable === undefined
                }
              >
                <PencilLine data-icon="inline-start" aria-hidden="true" />
                {mode === "acquiring" ? "Opening…" : "Edit"}
              </Button>
            )}
            <DropdownMenu>
              <IconTooltip label="More Actions">
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`More actions for ${note.title}`}
                      className={quietActionClass}
                    />
                  }
                >
                  <Ellipsis aria-hidden="true" />
                </DropdownMenuTrigger>
              </IconTooltip>
              <DropdownMenuContent
                align="end"
                className={cn(
                  "rounded-md",
                  publishing.available ? "w-60" : "w-52",
                )}
              >
                {mode === "editing" && (
                  <>
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        className="rounded-md"
                        disabled={editor.saving}
                        onClick={() => void editor.save({ close: true })}
                      >
                        <Save aria-hidden="true" />
                        Save & Close
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    className="rounded-md"
                    onClick={() => void exportNote()}
                  >
                    <Download aria-hidden="true" />
                    {locked ? "Unlock & Export .md" : "Export .md"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="rounded-md"
                    onClick={() => openDialog({ type: "rename", note })}
                  >
                    <FilePen aria-hidden="true" />
                    Rename or Move
                  </DropdownMenuItem>
                  {!note.encrypted && (
                    <DropdownMenuItem
                      className="rounded-md"
                      disabled={
                        showsEditor || mode === "acquiring" || editor.converting
                      }
                      onClick={() => openHistory(note.id)}
                    >
                      <History aria-hidden="true" />
                      History
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                {publishing.available && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      {note.published ? (
                        <>
                          {publicUrl && (
                            <>
                              <DropdownMenuItem
                                className="rounded-md"
                                onClick={() => void copyLink(publicUrl)}
                              >
                                <Link2 aria-hidden="true" />
                                Copy Link
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="rounded-md"
                                onClick={() => openLink(publicUrl)}
                              >
                                <ExternalLink aria-hidden="true" />
                                Open Published Page
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem
                            className={cn(
                              "rounded-md",
                              outdated &&
                                "text-amber-200 focus:text-amber-100 [&_svg]:text-amber-400",
                            )}
                            disabled={publishBusy}
                            onClick={() => startPublish("update")}
                          >
                            <RefreshCw aria-hidden="true" />
                            Update Published Copy
                            {outdated && (
                              <span
                                aria-label="Outdated"
                                role="img"
                                className="ml-auto size-1.5 shrink-0 rounded-full bg-amber-400"
                              />
                            )}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            className="rounded-md"
                            disabled={publishBusy}
                            onClick={() => setConfirmUnpublish(true)}
                          >
                            <GlobeLock aria-hidden="true" />
                            Unpublish
                          </DropdownMenuItem>
                        </>
                      ) : note.encrypted ? (
                        <DropdownMenuItem
                          className="rounded-md"
                          disabled
                          title="Remove encryption to publish"
                        >
                          <Globe aria-hidden="true" />
                          <span className="flex flex-col">
                            Publish
                            <span className="text-muted-foreground text-xs">
                              Remove encryption to publish
                            </span>
                          </span>
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem
                          className="rounded-md"
                          disabled={publishBusy}
                          onClick={() => startPublish("publish")}
                        >
                          <Globe aria-hidden="true" />
                          {publishBusy ? "Publishing…" : "Publish"}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuGroup>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {note.encrypted ? (
                    <>
                      {vault.status === "unlocked" && (
                        <DropdownMenuItem
                          className="rounded-md"
                          onClick={() => void lockVault()}
                        >
                          <LockKeyhole aria-hidden="true" />
                          Lock Encrypted Notes
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        className="rounded-md"
                        disabled={
                          editor.saving ||
                          editor.converting ||
                          vault.status === "none" ||
                          (mode !== "view" &&
                            mode !== "editing" &&
                            mode !== "blocked")
                        }
                        onClick={() => changeEncryption(false)}
                      >
                        <LockKeyholeOpen aria-hidden="true" />
                        Remove Encryption
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem
                      className="rounded-md"
                      disabled={
                        editor.saving ||
                        editor.converting ||
                        (mode !== "view" &&
                          mode !== "editing" &&
                          mode !== "blocked")
                      }
                      onClick={() => changeEncryption(true)}
                    >
                      <LockKeyhole aria-hidden="true" />
                      Encrypt This Note
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    className="rounded-md"
                    onClick={() => openDialog({ type: "delete-note", note })}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <BackButton fallback={folderSearch(note.folder)} />
        <FolioBreadcrumbs folder={note.folder} current={note.title} />
        {note.encrypted && (
          <span
            title={locked ? "Encrypted, locked" : "Encrypted, unlocked"}
            className="inline-flex shrink-0 items-center gap-1 text-xs text-violet-300"
          >
            {locked ? (
              <LockKeyhole aria-hidden="true" className="size-3.5" />
            ) : (
              <LockKeyholeOpen aria-hidden="true" className="size-3.5" />
            )}
            <span className="max-sm:sr-only">Encrypted</span>
          </span>
        )}
        <PublishedStatus note={note} entry={publishedEntry} />
        {status}
      </PaneBar>

      {presence !== "none" && (
        <Notice tone="info" icon={<Users />}>
          {presence === "editing"
            ? "This note is being edited in another tab of this browser."
            : "This note is also open in another tab of this browser."}
        </Notice>
      )}

      {offerDraft && (
        <Notice
          tone="warning"
          icon={<History />}
          actions={
            <>
              <Button
                variant="ghost"
                className={noticeButtonClass}
                onClick={() => {
                  void dropDraft(userId, note.id);
                  setDraft(null);
                }}
              >
                Discard
              </Button>
              <Button
                variant="ghost"
                className={noticePrimaryClass}
                onClick={() => {
                  const text = draft.content;
                  setDraft(null);
                  void editor.startEdit({ initialText: text });
                }}
              >
                Restore Draft
              </Button>
            </>
          }
        >
          Restore unsaved draft from{" "}
          {formatTimestamp(new Date(draft.updatedAt).toISOString(), TIME)}?
          {draft.baseVersion !== note.version &&
            " The note has changed since, so check the result before saving."}
        </Notice>
      )}

      {mode === "blocked" && (
        <Notice
          tone="warning"
          icon={<Lock />}
          actions={
            <Button
              variant="ghost"
              className={noticePrimaryClass}
              onClick={() => setConfirmTakeOver(true)}
            >
              Take Over Editing
            </Button>
          }
        >
          Being edited on {lockHolder(editor.lock)}
          {lockTime(editor.lock) ? ` since ${lockTime(editor.lock)}` : ""}. You
          can read it, but only one session can edit at a time.
        </Notice>
      )}

      {mode === "view" && isForeignLock(viewLock) && (
        <Notice tone="info" icon={<Lock />}>
          Being edited on {lockHolder(viewLock)}
          {lockTime(viewLock) ? ` since ${lockTime(viewLock)}` : ""}.
        </Notice>
      )}

      {mode === "lost" && (
        <Notice
          tone="danger"
          icon={<TriangleAlert />}
          actions={
            <>
              <Button
                variant="ghost"
                className={noticeButtonClass}
                onClick={() => void copyText(editor.text)}
              >
                <Copy data-icon="inline-start" aria-hidden="true" />
                Copy Text
              </Button>
              <Button
                variant="ghost"
                className={noticePrimaryClass}
                onClick={() => setConfirmTakeOver(true)}
              >
                Take Back Editing
              </Button>
            </>
          }
        >
          Editing was taken over
          {editor.lock?.editor_label
            ? ` on ${editor.lock.editor_label}`
            : " in another session"}
          , so this tab can no longer save. Your text is still below and kept in
          this browser&apos;s local draft. Copy it, or take editing back.
        </Notice>
      )}

      {mode === "conflict" && (
        <Notice
          tone="danger"
          icon={<TriangleAlert />}
          actions={
            <>
              <Button
                variant="ghost"
                className={noticeButtonClass}
                onClick={() => void copyText(editor.text)}
              >
                <Copy data-icon="inline-start" aria-hidden="true" />
                Copy My Text
              </Button>
              <Button
                variant="ghost"
                className={noticePrimaryClass}
                onClick={() => void editor.reloadLatest()}
              >
                Load Latest Version
              </Button>
            </>
          }
        >
          This note was changed elsewhere after you started editing, so saving
          would overwrite it. Copy your text first, then load the latest version
          and reapply your changes.
        </Notice>
      )}

      {editor.problem && (
        <Notice
          tone="danger"
          icon={<TriangleAlert />}
          actions={
            <Button
              variant="ghost"
              className={noticeButtonClass}
              onClick={editor.clearProblem}
            >
              Dismiss
            </Button>
          }
        >
          {editor.problem.kind === "quota"
            ? `Not saved: ${editor.problem.message || "your storage limit is reached"}. Free up space by deleting notes, or ask an admin to raise your limit.`
            : `Not saved: ${editor.problem.message}`}
        </Notice>
      )}

      {showsEditor ? (
        <NoteEditor
          title={note.title}
          text={editor.text}
          readOnly={mode === "lost"}
          onChange={editor.setText}
        />
      ) : (
        <div className="min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto overscroll-contain">
          <div className={cn(readingClass, "px-4 py-5 md:px-8 md:py-6")}>
            <p className="text-muted-foreground mb-4 text-xs tabular-nums xl:hidden">
              {meta}
            </p>
            {locked ? (
              vault.status === "loading" ? (
                <MarkdownSkeleton />
              ) : (
                <LockedNote status={vault.status} onUnlock={unlock} />
              )
            ) : content.isPending ||
              (note.encrypted && plain.isPending && !plain.error) ? (
              <MarkdownSkeleton />
            ) : content.error || !content.data ? (
              <ErrorState
                content="note"
                onRetry={() => void content.refetch()}
              />
            ) : plain.error ? (
              <p role="alert" className="text-sm text-pretty text-red-300">
                {describeError(plain.error)}
              </p>
            ) : readable?.trim() ? (
              <MarkdownView content={readable} />
            ) : (
              <p className="text-muted-foreground text-sm">
                This note is empty. Select Edit to start writing.
              </p>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={confirmTakeOver} onOpenChange={setConfirmTakeOver}>
        <AlertDialogContent className={alertDialogClass}>
          <AlertDialogHeader>
            <AlertDialogTitle>Take over editing?</AlertDialogTitle>
            <AlertDialogDescription>
              The other session ({lockHolder(editor.lock)}) loses the edit lock
              and can no longer save. Its unsaved text stays in that
              browser&apos;s local draft.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cancelButtonClass}>
              <X className="size-4" aria-hidden="true" />
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className={primaryButtonClass}
              onClick={() => {
                setConfirmTakeOver(false);
                void editor.startEdit({ takeOver: true });
              }}
            >
              <PencilLine className="size-4" aria-hidden="true" />
              Take Over
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <UnpublishDialog
        title={note.title}
        open={confirmUnpublish}
        pending={publishActions.unpublishing}
        onOpenChange={setConfirmUnpublish}
        onConfirm={() => {
          void publishActions
            .unpublish(note.id)
            .then(() => setConfirmUnpublish(false));
        }}
      />

      <AlertDialog
        open={saveFirst !== null}
        onOpenChange={(open) => {
          if (!open && !editor.saving) setSaveFirst(null);
        }}
      >
        <AlertDialogContent className={alertDialogClass}>
          <AlertDialogHeader>
            <AlertDialogTitle>Save before publishing?</AlertDialogTitle>
            <AlertDialogDescription>
              Publishing uses the saved version of this note. Your unsaved
              changes won&apos;t be on the public page unless you save them
              first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className={cancelButtonClass}
              disabled={editor.saving}
            >
              <X className="size-4" aria-hidden="true" />
              Cancel
            </AlertDialogCancel>
            <Button
              variant="outline"
              className="rounded-md"
              disabled={editor.saving}
              onClick={() => {
                const kind = saveFirst;
                setSaveFirst(null);
                if (kind) void runPublish(kind);
              }}
            >
              <Globe className="size-4" aria-hidden="true" />
              Publish Saved Version
            </Button>
            {mode === "editing" && (
              <AlertDialogAction
                className={primaryButtonClass}
                disabled={editor.saving}
                onClick={() => void saveAndPublish()}
              >
                <Save className="size-4" aria-hidden="true" />
                {editor.saving ? "Saving…" : "Save & Publish"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={encryptBlocked} onOpenChange={setEncryptBlocked}>
        <AlertDialogContent className={alertDialogClass}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Unpublish this note before encrypting it
            </AlertDialogTitle>
            <AlertDialogDescription>
              Encrypted notes can&apos;t have a public page.{" "}
              {publishing.available
                ? "Unpublishing stops its link from working, then the note is encrypted."
                : "Ask an admin to unpublish it, then encrypt it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className={cancelButtonClass}
              disabled={publishActions.unpublishing}
            >
              <X className="size-4" aria-hidden="true" />
              {publishing.available ? "Cancel" : "Close"}
            </AlertDialogCancel>
            {publishing.available && (
              <AlertDialogAction
                className={primaryButtonClass}
                disabled={publishActions.unpublishing}
                onClick={() => {
                  void publishActions.unpublish(note.id).then((done) => {
                    setEncryptBlocked(false);
                    if (done) changeEncryption(true, true);
                  });
                }}
              >
                <LockKeyhole className="size-4" aria-hidden="true" />
                {publishActions.unpublishing
                  ? "Unpublishing…"
                  : "Unpublish & Encrypt"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent className={destructiveDialogClass}>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to this note haven&apos;t been saved. Discarding
              removes them and releases the edit lock.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cancelButtonClass}>
              <PencilLine className="size-4" aria-hidden="true" />
              Keep Editing
            </AlertDialogCancel>
            <AlertDialogAction
              className={destructiveButtonClass}
              onClick={() => {
                setConfirmDiscard(false);
                editor.stopEditing({ discard: true });
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}

export function MissingNote() {
  return (
    <section
      aria-label="Note not found"
      className="flex min-h-0 flex-1 flex-col"
    >
      <PaneBar>
        <BackButton fallback={folderSearch("")} />
        <h1 className="truncate text-sm font-medium text-neutral-100">
          Note not found
        </h1>
      </PaneBar>
      <p className="text-muted-foreground px-4 py-3 text-sm text-pretty">
        It may have been deleted or moved in another session.{" "}
        <Link
          to="/folio"
          search={folderSearch("")}
          activeOptions={{ exact: true }}
          className="text-violet-400 underline-offset-4 hover:text-violet-300 hover:underline"
        >
          Back to all notes
        </Link>
      </p>
    </section>
  );
}
