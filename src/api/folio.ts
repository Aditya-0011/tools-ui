import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { apiFetch, type RequestMeta } from "@/api/handler";
import { FetchError } from "@/lib/errors";
import {
  dropCachedBody,
  dropDraft,
  readCachedBody,
  writeCachedBody,
} from "@/lib/folio/cache";
import { getEditorId } from "@/lib/folio/editor";
import { isWithin, rebaseFolder } from "@/lib/folio/paths";
import {
  GetNoteVersionResponseSchema,
  ListNotesResponseSchema,
  ListNoteVersionsResponseSchema,
  ListPublishedResponseSchema,
  NoteSchema,
  NoteSummarySchema,
  PublishNoteResponseSchema,
  SearchNotesResponseSchema,
  type CreateNoteRequest,
  type DeleteFolderRequest,
  type DeleteNoteRequest,
  type MoveFolderRequest,
  type NoteLock,
  type NoteMatch,
  type NoteSummary,
  type NotesList,
  type NoteVersion,
  type PublishedList,
  type PublishNoteRequest,
  type PublishNoteResponse,
  type RenameNoteRequest,
  type RestoreVersionRequest,
  type SimpleResponse,
} from "@/lib/folio/types";

export const folioListKey = (userId: number) => ["folio", "list", userId];

export const publishedKey = (userId: number) => ["folio", "published", userId];

export const noteContentKey = (
  userId: number,
  noteId: number,
  version: number,
) => ["folio", "content", userId, noteId, version];

const EMPTY_LIST: NotesList = {
  notes: [],
  quota: {
    max_notes: 0,
    max_bytes: 0,
    used_notes: 0,
    used_bytes: 0,
    max_published: 0,
    used_published: 0,
  },
};

async function fetchList(signal: AbortSignal): Promise<NotesList> {
  try {
    const raw = await apiFetch<unknown>("tools", "/folio/list", { signal });
    return ListNotesResponseSchema.parse(raw ?? {});
  } catch (error) {
    if (error instanceof FetchError && error.status === 404) return EMPTY_LIST;
    throw error;
  }
}

export function useNotesList(userId: number) {
  return useQuery<NotesList, FetchError>({
    queryKey: folioListKey(userId),
    queryFn: ({ signal }) => fetchList(signal),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export type LoadedNote = {
  id: number;
  version: number;
  content: string;
  lock?: NoteLock;
};

export function updateList(
  queryClient: QueryClient,
  userId: number,
  update: (list: NotesList) => NotesList,
) {
  queryClient.setQueryData<NotesList>(folioListKey(userId), (list) =>
    list ? update(list) : list,
  );
}

export function upsertSummary(
  queryClient: QueryClient,
  userId: number,
  summary: NoteSummary,
) {
  let published = summary.published;
  updateList(queryClient, userId, (list) => {
    const existing = list.notes.find((note) => note.id === summary.id);
    const merged: NoteSummary =
      existing?.published && !summary.published && !summary.public_id
        ? { ...summary, published: true, public_id: existing.public_id }
        : summary;
    published = merged.published;
    const notes = existing
      ? list.notes.map((note) => (note.id === summary.id ? merged : note))
      : [...list.notes, merged];
    return {
      notes,
      quota: {
        ...list.quota,
        used_notes: list.quota.used_notes + (existing ? 0 : 1),
        used_bytes: Math.max(
          0,
          list.quota.used_bytes + summary.size - (existing?.size ?? 0),
        ),
      },
    };
  });
  if (published) {
    void queryClient.invalidateQueries({ queryKey: publishedKey(userId) });
  }
}

function setPublished(
  queryClient: QueryClient,
  userId: number,
  noteId: number,
  publicId: string,
) {
  updateList(queryClient, userId, (list) => {
    const before = list.notes.find((note) => note.id === noteId);
    const delta =
      Boolean(publicId) === Boolean(before?.published) ? 0 : publicId ? 1 : -1;
    return {
      notes: list.notes.map((note) =>
        note.id === noteId
          ? { ...note, published: publicId !== "", public_id: publicId }
          : note,
      ),
      quota: {
        ...list.quota,
        used_published: Math.max(0, list.quota.used_published + delta),
      },
    };
  });
}

function removeWhere(
  queryClient: QueryClient,
  userId: number,
  predicate: (note: NoteSummary) => boolean,
): NoteSummary[] {
  const removed: NoteSummary[] = [];
  updateList(queryClient, userId, (list) => {
    const notes = list.notes.filter((note) => {
      if (!predicate(note)) return true;
      removed.push(note);
      return false;
    });
    const bytes = removed.reduce((sum, note) => sum + note.size, 0);
    const published = removed.filter((note) => note.published).length;
    return {
      notes,
      quota: {
        ...list.quota,
        used_notes: Math.max(0, list.quota.used_notes - removed.length),
        used_bytes: Math.max(0, list.quota.used_bytes - bytes),
        used_published: Math.max(0, list.quota.used_published - published),
      },
    };
  });
  if (removed.some((note) => note.published)) {
    void queryClient.invalidateQueries({ queryKey: publishedKey(userId) });
  }
  return removed;
}

export function cacheContent(
  queryClient: QueryClient,
  userId: number,
  note: LoadedNote,
) {
  queryClient.setQueryData<LoadedNote>(
    noteContentKey(userId, note.id, note.version),
    note,
  );
  void writeCachedBody(userId, note.id, note.version, note.content);
}

export async function fetchNote(
  queryClient: QueryClient,
  userId: number,
  noteId: number,
  signal?: AbortSignal,
): Promise<LoadedNote> {
  const raw = await apiFetch<unknown>("tools", "/folio/get", {
    method: "QUERY",
    body: { id: noteId },
    signal,
  });
  const note = NoteSchema.parse(raw);
  const loaded: LoadedNote = {
    id: noteId,
    version: note.summary.version,
    content: note.content,
    lock: note.lock,
  };
  cacheContent(queryClient, userId, loaded);
  const listed = queryClient
    .getQueryData<NotesList>(folioListKey(userId))
    ?.notes.find((entry) => entry.id === noteId);
  if (listed && listed.version !== note.summary.version) {
    upsertSummary(queryClient, userId, { ...note.summary, id: noteId });
  }
  return loaded;
}

function contentOptions(userId: number, note: NoteSummary) {
  return {
    queryKey: noteContentKey(userId, note.id, note.version),
    queryFn: async ({
      signal,
      client,
    }: {
      signal: AbortSignal;
      client: QueryClient;
    }) => {
      const cached = await readCachedBody(userId, note.id, note.version);
      if (cached !== undefined) {
        return { id: note.id, version: note.version, content: cached };
      }
      return fetchNote(client, userId, note.id, signal);
    },
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  };
}

export function useNoteContent(userId: number, note: NoteSummary | undefined) {
  const placeholder: NoteSummary = note ?? {
    id: 0,
    folder: "",
    title: "",
    size: 0,
    version: 0,
    encrypted: false,
    public_id: "",
    published: false,
  };
  return useQuery<LoadedNote, FetchError>({
    ...contentOptions(userId, placeholder),
    enabled: note !== undefined,
  });
}

export function loadContent(
  queryClient: QueryClient,
  userId: number,
  note: NoteSummary,
): Promise<LoadedNote> {
  return queryClient.fetchQuery(contentOptions(userId, note));
}

const SILENT: RequestMeta = { silent: true };

async function searchNotes(
  queryClient: QueryClient,
  userId: number,
  query: string,
  signal: AbortSignal,
): Promise<NoteMatch[]> {
  const raw = await apiFetch<unknown>("tools", "/folio/search", {
    method: "QUERY",
    body: { query },
    signal,
  });
  const { matches } = SearchNotesResponseSchema.parse(raw ?? {});
  const known = new Map(
    queryClient
      .getQueryData<NotesList>(folioListKey(userId))
      ?.notes.map((note) => [note.id, note.version]),
  );
  for (const { note } of matches) {
    if (known.get(note.id) !== note.version) {
      upsertSummary(queryClient, userId, note);
    }
  }
  return matches;
}

export function useNoteSearch(userId: number, query: string) {
  return useQuery<NoteMatch[], FetchError>({
    queryKey: ["folio", "search", userId, query],
    queryFn: ({ signal, client }) => searchNotes(client, userId, query, signal),
    enabled: query !== "",
    placeholderData: query ? keepPreviousData : undefined,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
    meta: SILENT,
  });
}

const versionsKey = (userId: number, noteId: number) => [
  "folio",
  "versions",
  userId,
  noteId,
];

export type NoteHistoryData = {
  versions: NoteVersion[];
  current: LoadedNote;
};

export function useNoteVersions(userId: number, noteId: number) {
  return useQuery<NoteHistoryData, FetchError>({
    queryKey: versionsKey(userId, noteId),
    queryFn: async ({ signal, client }) => {
      const [current, raw] = await Promise.all([
        fetchNote(client, userId, noteId, signal),
        apiFetch<unknown>("tools", "/folio/versions", {
          method: "QUERY",
          body: { id: noteId },
          signal,
        }),
      ]);
      const { versions } = ListNoteVersionsResponseSchema.parse(raw ?? {});
      return { versions, current };
    },
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    meta: SILENT,
  });
}

export function useVersionContent(
  userId: number,
  noteId: number,
  versionId: number | undefined,
) {
  return useQuery<string, FetchError>({
    queryKey: ["folio", "version", userId, noteId, versionId ?? 0],
    queryFn: async ({ signal }) => {
      const raw = await apiFetch<unknown>("tools", "/folio/version", {
        method: "QUERY",
        body: { id: noteId, version_id: versionId },
        signal,
      });
      return GetNoteVersionResponseSchema.parse(raw ?? {}).content;
    },
    enabled: versionId !== undefined,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    meta: SILENT,
  });
}

export function useRestoreVersion(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<NoteSummary, FetchError, RestoreVersionRequest>({
    mutationFn: async ({ id, version_id, version }) => {
      const raw = await apiFetch<unknown>("tools", "/folio/version/restore", {
        method: "POST",
        body: { id, version_id, version, editor_id: getEditorId() },
      });
      return NoteSummarySchema.parse(raw);
    },
    onSuccess: (summary, { content }) => {
      cacheContent(queryClient, userId, {
        id: summary.id,
        version: summary.version,
        content,
      });
      upsertSummary(queryClient, userId, summary);
      toast.success("Version restored. The text it replaced is in History.");
    },
    onError: (_error, { id }) =>
      queryClient.invalidateQueries({ queryKey: versionsKey(userId, id) }),
  });
}

export function useCreateNote(userId: number, options?: { silent?: boolean }) {
  const queryClient = useQueryClient();
  return useMutation<NoteSummary, FetchError, CreateNoteRequest>({
    mutationFn: async (request) => {
      const raw = await apiFetch<unknown>("tools", "/folio/add", {
        method: "POST",
        body: request,
      });
      return NoteSummarySchema.parse(raw);
    },
    onSuccess: (summary, request) => {
      upsertSummary(queryClient, userId, summary);
      cacheContent(queryClient, userId, {
        id: summary.id,
        version: summary.version,
        content: request.content,
      });
    },
    meta: options?.silent ? SILENT : undefined,
  });
}

export function useRenameNote(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<NoteSummary, FetchError, RenameNoteRequest>({
    mutationFn: async (request) => {
      const raw = await apiFetch<unknown>("tools", "/folio/rename", {
        method: "POST",
        body: request,
      });
      return NoteSummarySchema.parse(raw);
    },
    onSuccess: (summary) => upsertSummary(queryClient, userId, summary),
  });
}

export function useDeleteNote(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, DeleteNoteRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/delete", {
        method: "POST",
        body: request,
      }),
    onSuccess: (_data, { id }) => {
      removeWhere(queryClient, userId, (note) => note.id === id);
      void dropCachedBody(userId, id);
      void dropDraft(userId, id);
    },
  });
}

export function useMoveFolder(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, MoveFolderRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/folder/move", {
        method: "POST",
        body: request,
      }),
    onSuccess: (_data, { from_folder, to_folder }) => {
      updateList(queryClient, userId, (list) => ({
        ...list,
        notes: list.notes.map((note) =>
          isWithin(note.folder, from_folder)
            ? {
                ...note,
                folder: rebaseFolder(note.folder, from_folder, to_folder),
              }
            : note,
        ),
      }));
    },
  });
}

export function useDeleteFolder(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, DeleteFolderRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/folder/delete", {
        method: "POST",
        body: request,
      }),
    onSuccess: (_data, { folder }) => {
      const removed = removeWhere(queryClient, userId, (note) =>
        isWithin(note.folder, folder),
      );
      for (const note of removed) {
        void dropCachedBody(userId, note.id);
        void dropDraft(userId, note.id);
      }
    },
  });
}

const PUBLISHING_OFF: PublishedList = { publishing_enabled: false, notes: [] };

async function fetchPublished(signal: AbortSignal): Promise<PublishedList> {
  try {
    const raw = await apiFetch<unknown>("tools", "/folio/published", {
      signal,
    });
    return ListPublishedResponseSchema.parse(raw ?? {});
  } catch (error) {
    if (
      error instanceof FetchError &&
      (error.status === 403 || error.status === 404)
    ) {
      return PUBLISHING_OFF;
    }
    throw error;
  }
}

export function usePublishedList(userId: number, enabled: boolean) {
  return useQuery<PublishedList, FetchError>({
    queryKey: publishedKey(userId),
    queryFn: ({ signal }) => fetchPublished(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    meta: SILENT,
  });
}

export function usePublishNote(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<PublishNoteResponse, FetchError, PublishNoteRequest>({
    mutationFn: async (request) => {
      const raw = await apiFetch<unknown>("tools", "/folio/publish", {
        method: "POST",
        body: request,
      });
      return PublishNoteResponseSchema.parse(raw ?? {});
    },
    onSuccess: (response, { id }) => {
      if (response.public_id) {
        setPublished(queryClient, userId, id, response.public_id);
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: publishedKey(userId) }),
    meta: SILENT,
  });
}

export function useUnpublishNote(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, PublishNoteRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/unpublish", {
        method: "POST",
        body: request,
      }),
    onSuccess: (_data, { id }) => setPublished(queryClient, userId, id, ""),
    onError: (error, { id }) => {
      if (error.status === 404) setPublished(queryClient, userId, id, "");
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: publishedKey(userId) }),
    meta: SILENT,
  });
}
