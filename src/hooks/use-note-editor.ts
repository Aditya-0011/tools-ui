import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { apiFetch, describeError } from "@/api/handler";
import {
  cacheContent,
  fetchNote,
  upsertSummary,
  type LoadedNote,
} from "@/api/folio";
import { endSession } from "@/api/query-client";
import { vaultKey } from "@/api/vault";
import { recheckSession } from "@/lib/auth";
import { FetchError } from "@/lib/errors";
import { dropDraft, writeDraft } from "@/lib/folio/cache";
import { EDITOR_LABEL, getEditorId } from "@/lib/folio/editor";
import { setPresence } from "@/lib/folio/presence";
import {
  decryptContent,
  encryptContent,
  exceedsEncryptedLimit,
} from "@/lib/folio/vault";
import { onBeforeVaultLock } from "@/lib/folio/vault-session";
import {
  LockNoteResponseSchema,
  NoteSchema,
  NoteSummarySchema,
  type NoteLock,
  type NoteSummary,
} from "@/lib/folio/types";

const RENEW_INTERVAL_MS = 60_000;
const DRAFT_DEBOUNCE_MS = 400;

export const ENCRYPTED_TOO_LARGE =
  "This note is too large to encrypt. Encrypted notes can hold about 750 KB of text.";

const LOCKED_MESSAGE = "Unlock encrypted notes first.";

class EditorProblem extends Error {}

export type EditorMode =
  "view" | "acquiring" | "blocked" | "editing" | "conflict" | "lost";

export type SaveProblem = { kind: "quota" | "invalid"; message: string };

function handleAuth(error: unknown): boolean {
  if (!(error instanceof FetchError)) return false;
  if (error.status === 401) {
    endSession();
    return true;
  }
  if (error.status === 403) void recheckSession();
  return false;
}

function isNoVaultError(error: FetchError): boolean {
  return (
    error.status === 412 &&
    /encrypt/i.test(error.message) &&
    !/publish/i.test(error.message)
  );
}

function isPublishedError(error: FetchError): boolean {
  return error.status === 412 && /publish/i.test(error.message);
}

function isVersionConflict(error: FetchError): boolean {
  return /version|changed|modified|newer|stale|outdated/i.test(error.message);
}

async function requestLock(id: number, takeOver: boolean) {
  const raw = await apiFetch<unknown>("tools", "/folio/lock", {
    method: "POST",
    body: {
      id,
      editor_id: getEditorId(),
      editor_label: EDITOR_LABEL,
      take_over: takeOver,
    },
  });
  return LockNoteResponseSchema.parse(raw ?? {});
}

function releaseLock(id: number, keepalive = false) {
  return apiFetch("tools", "/folio/release", {
    method: "POST",
    body: { id, editor_id: getEditorId() },
    keepalive,
  }).catch(() => undefined);
}

export function useNoteEditor({
  userId,
  note,
  loaded,
  vaultKey: key,
}: {
  userId: number;
  note: NoteSummary;
  loaded: LoadedNote | undefined;
  vaultKey: CryptoKey | null;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<EditorMode>("view");
  const [lock, setLock] = useState<NoteLock | undefined>(undefined);
  const [text, setText] = useState("");
  const [savedText, setSavedText] = useState("");
  const [baseVersion, setBaseVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(null);

  const holding = mode === "editing" || mode === "conflict";
  const hasText = holding || mode === "lost";
  const dirty = hasText && text !== savedText;

  const latest = useRef({
    mode,
    text,
    savedText,
    baseVersion,
    saving,
    holding,
    loaded,
    key,
    encrypted: note.encrypted,
    dirty,
  });
  useEffect(() => {
    latest.current = {
      mode,
      text,
      savedText,
      baseVersion,
      saving,
      holding,
      loaded,
      key,
      encrypted: note.encrypted,
      dirty,
    };
  });

  const updateText = useCallback((value: string) => {
    latest.current = {
      ...latest.current,
      text: value,
      dirty: latest.current.holding && value !== latest.current.savedText,
    };
    setText(value);
  }, []);

  const toPlain = useCallback(
    async (content: string) => {
      if (!latest.current.encrypted) return content;
      const current = latest.current.key;
      if (!current) throw new EditorProblem(LOCKED_MESSAGE);
      return decryptContent(current, note.id, content);
    },
    [note.id],
  );

  const loseLock = useCallback(
    (nextLock?: NoteLock) => {
      setLock(nextLock);
      setMode("lost");
      if (nextLock) return;
      void apiFetch<unknown>("tools", "/folio/get", {
        method: "QUERY",
        body: { id: note.id },
      })
        .then((raw) => {
          const holder = NoteSchema.parse(raw).lock;
          if (holder && holder.editor_id !== getEditorId()) setLock(holder);
        })
        .catch(() => undefined);
    },
    [note.id],
  );

  const startEdit = useCallback(
    async ({
      takeOver = false,
      initialText,
    }: { takeOver?: boolean; initialText?: string } = {}) => {
      const current = latest.current;
      if (current.mode === "acquiring") return;
      if (current.encrypted && !current.key) {
        toast.error(LOCKED_MESSAGE);
        return;
      }
      const previous = current.mode;
      setMode("acquiring");
      setProblem(null);
      try {
        const result = await requestLock(note.id, takeOver);
        if (!result.acquired) {
          setLock(result.lock);
          setMode("blocked");
          return;
        }
        let base = latest.current.loaded;
        if (!base || (result.version && base.version !== result.version)) {
          base = await fetchNote(queryClient, userId, note.id);
        }
        let plain: string;
        try {
          plain = await toPlain(base.content);
        } catch (error) {
          void releaseLock(note.id);
          throw error;
        }
        setLock(result.lock);
        setSavedText(plain);
        setBaseVersion(result.version || base.version);
        setText(initialText ?? (previous === "lost" ? current.text : plain));
        setMode("editing");
      } catch (error) {
        if (handleAuth(error)) return;
        toast.error(describeError(error));
        setMode(previous === "lost" ? "lost" : "view");
      }
    },
    [note.id, queryClient, toPlain, userId],
  );

  const renew = useCallback(async () => {
    if (!latest.current.holding) return;
    try {
      const result = await requestLock(note.id, false);
      if (!latest.current.holding) return;
      if (!result.acquired) loseLock(result.lock);
    } catch (error) {
      if (handleAuth(error)) return;
      if (error instanceof FetchError && error.status === 409) loseLock();
    }
  }, [loseLock, note.id]);

  useEffect(() => {
    if (!holding) return;
    const timer = window.setInterval(() => void renew(), RENEW_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [holding, renew]);

  const save = useCallback(
    async ({
      close = false,
      encrypt,
      keyOverride,
    }: {
      close?: boolean;
      encrypt?: boolean;
      keyOverride?: CryptoKey;
    } = {}) => {
      const current = latest.current;
      if (current.mode !== "editing" || current.saving) return false;
      const target = encrypt ?? current.encrypted;
      const activeKey = keyOverride ?? current.key;
      setSaving(true);
      setProblem(null);
      const plain = current.text;
      try {
        let content = plain;
        if (target) {
          if (!activeKey) throw new EditorProblem(LOCKED_MESSAGE);
          content = await encryptContent(activeKey, note.id, plain);
          if (exceedsEncryptedLimit(content)) {
            throw new EditorProblem(ENCRYPTED_TOO_LARGE);
          }
        }
        const raw = await apiFetch<unknown>("tools", "/folio/save", {
          method: "POST",
          body: {
            id: note.id,
            editor_id: getEditorId(),
            version: current.baseVersion,
            content,
            encrypted: target,
          },
        });
        const summary = { ...NoteSummarySchema.parse(raw), encrypted: target };
        upsertSummary(queryClient, userId, summary);
        cacheContent(queryClient, userId, {
          id: summary.id,
          version: summary.version,
          content,
        });
        void dropDraft(userId, note.id);
        setSavedText(plain);
        setBaseVersion(summary.version);
        toast.success(
          encrypt === undefined || encrypt === current.encrypted
            ? "Note saved"
            : target
              ? "Note encrypted"
              : "Encryption removed",
          { id: "note-saved" },
        );
        if (close) {
          void releaseLock(note.id);
          setMode("view");
        }
        return true;
      } catch (error) {
        if (error instanceof EditorProblem) {
          setProblem({ kind: "invalid", message: error.message });
          return false;
        }
        if (handleAuth(error)) return false;
        if (error instanceof FetchError) {
          if (isNoVaultError(error)) {
            void queryClient.invalidateQueries({ queryKey: vaultKey(userId) });
            setProblem({ kind: "invalid", message: error.message });
            return false;
          }
          if (isPublishedError(error)) {
            setProblem({
              kind: "invalid",
              message: "Unpublish this note before encrypting it",
            });
            return false;
          }
          if (error.status === 409) {
            if (isVersionConflict(error)) setMode("conflict");
            else loseLock();
            return false;
          }
          if (error.status === 412) {
            setProblem({ kind: "quota", message: error.message });
            return false;
          }
          if (error.status === 400) {
            setProblem({ kind: "invalid", message: error.message });
            return false;
          }
          if (error.status === 413) {
            setProblem({
              kind: "invalid",
              message:
                "This note is too large to save. Notes can be up to 1 MB.",
            });
            return false;
          }
        }
        toast.error(describeError(error));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [loseLock, note.id, queryClient, userId],
  );

  const setEncryption = useCallback(
    async (target: boolean, keyOverride?: CryptoKey) => {
      const current = latest.current;
      const activeKey = keyOverride ?? current.key;
      if (current.mode === "editing") {
        return save({ encrypt: target, keyOverride: activeKey ?? undefined });
      }
      if (current.mode !== "view" && current.mode !== "blocked") return false;
      if (!activeKey) {
        toast.error(LOCKED_MESSAGE);
        return false;
      }
      setConverting(true);
      try {
        const result = await requestLock(note.id, false);
        if (!result.acquired) {
          setLock(result.lock);
          setMode("blocked");
          toast.error(
            "This note is being edited in another session. Try again once it is closed.",
          );
          return false;
        }
        try {
          let base = latest.current.loaded;
          if (!base || (result.version && base.version !== result.version)) {
            base = await fetchNote(queryClient, userId, note.id);
          }
          const plain = current.encrypted
            ? await decryptContent(activeKey, note.id, base.content)
            : base.content;
          const content = target
            ? await encryptContent(activeKey, note.id, plain)
            : plain;
          if (target && exceedsEncryptedLimit(content)) {
            throw new EditorProblem(ENCRYPTED_TOO_LARGE);
          }
          const raw = await apiFetch<unknown>("tools", "/folio/save", {
            method: "POST",
            body: {
              id: note.id,
              editor_id: getEditorId(),
              version: result.version || base.version,
              content,
              encrypted: target,
            },
          });
          const summary = {
            ...NoteSummarySchema.parse(raw),
            encrypted: target,
          };
          upsertSummary(queryClient, userId, summary);
          cacheContent(queryClient, userId, {
            id: summary.id,
            version: summary.version,
            content,
          });
          void dropDraft(userId, note.id);
          toast.success(target ? "Note encrypted" : "Encryption removed");
          return true;
        } finally {
          void releaseLock(note.id);
        }
      } catch (error) {
        if (handleAuth(error)) return false;
        if (error instanceof FetchError && isNoVaultError(error)) {
          void queryClient.invalidateQueries({ queryKey: vaultKey(userId) });
        }
        if (error instanceof FetchError && isPublishedError(error)) {
          toast.error("Unpublish this note before encrypting it.");
          return false;
        }
        toast.error(describeError(error));
        return false;
      } finally {
        setConverting(false);
      }
    },
    [note.id, queryClient, save, userId],
  );

  const stopEditing = useCallback(
    ({ discard }: { discard: boolean }) => {
      if (latest.current.holding) void releaseLock(note.id);
      if (discard) void dropDraft(userId, note.id);
      setProblem(null);
      setMode("view");
    },
    [note.id, userId],
  );

  const reloadLatest = useCallback(async () => {
    try {
      const fresh = await fetchNote(queryClient, userId, note.id);
      const plain = await toPlain(fresh.content);
      setSavedText(plain);
      setText(plain);
      setBaseVersion(fresh.version);
      setMode("editing");
    } catch (error) {
      if (handleAuth(error)) return;
      toast.error(describeError(error));
    }
  }, [note.id, queryClient, toPlain, userId]);

  useEffect(() => {
    if (!dirty) {
      if (hasText) void dropDraft(userId, note.id);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        const current = latest.current;
        let content = text;
        if (current.encrypted) {
          if (!current.key) return;
          content = await encryptContent(current.key, note.id, text);
        }
        if (cancelled) return;
        await writeDraft({
          userId,
          noteId: note.id,
          baseVersion,
          content,
          encrypted: current.encrypted,
          updatedAt: Date.now(),
        });
      })().catch(() => undefined);
    }, DRAFT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [baseVersion, dirty, hasText, note.id, text, userId]);

  useEffect(() => {
    if (!note.encrypted) return;
    return onBeforeVaultLock(async (session, { keepDrafts }) => {
      const current = latest.current;
      if (session.userId !== userId) return;
      const showing =
        current.holding ||
        current.mode === "lost" ||
        current.mode === "acquiring";
      if (!showing) return;
      if (keepDrafts && current.dirty) {
        try {
          await writeDraft({
            userId,
            noteId: note.id,
            baseVersion: current.baseVersion,
            content: await encryptContent(session.key, note.id, current.text),
            encrypted: true,
            updatedAt: Date.now(),
          });
        } catch {
          void dropDraft(userId, note.id);
        }
      }
      if (current.holding) await releaseLock(note.id);
      latest.current = {
        ...current,
        mode: "view",
        text: "",
        savedText: "",
        holding: false,
        dirty: false,
      };
      setText("");
      setSavedText("");
      setProblem(null);
      setMode("view");
    });
  }, [note.encrypted, note.id, userId]);

  useEffect(() => {
    setPresence(note.id, holding);
  }, [holding, note.id]);

  useEffect(
    () => () => {
      setPresence(null, false);
      if (latest.current.holding) void releaseLock(note.id);
    },
    [note.id],
  );

  useEffect(() => {
    const onPageHide = () => {
      if (latest.current.holding) void releaseLock(note.id, true);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && latest.current.holding) void renew();
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [note.id, renew]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        if (latest.current.mode === "editing") void save();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [save]);

  return {
    mode,
    lock,
    text,
    setText: updateText,
    dirty,
    saving,
    converting,
    problem,
    clearProblem: () => setProblem(null),
    startEdit,
    save,
    setEncryption,
    stopEditing,
    reloadLatest,
  };
}
