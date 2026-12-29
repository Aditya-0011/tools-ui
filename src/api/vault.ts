import { useSyncExternalStore } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { apiFetch, type RequestMeta } from "@/api/handler";
import { folioListKey, noteContentKey, type LoadedNote } from "@/api/folio";
import { queryClient as appQueryClient } from "@/api/query-client";
import { recheckSession, type Identity } from "@/lib/auth";
import { FetchError } from "@/lib/errors";
import { dropCachedBody, dropDraft } from "@/lib/folio/cache";
import {
  GetNoteVaultResponseSchema,
  type NoteVault,
  type NotesList,
  type SetupNoteVaultRequest,
  type SimpleResponse,
  type UpdateNoteVaultRequest,
} from "@/lib/folio/types";
import {
  WrongPasswordError,
  WrongRecoveryKeyError,
  decryptContent,
} from "@/lib/folio/vault";
import {
  getVaultKey,
  lockVault,
  vaultSessionStore,
} from "@/lib/folio/vault-session";

export const vaultKey = (userId: number) => ["folio", "vault", userId];

export const plainKeyPrefix = ["folio", "plain"];

const SILENT: RequestMeta = { silent: true };

vaultSessionStore.subscribe(() => {
  if (!vaultSessionStore.getSnapshot()) {
    appQueryClient.removeQueries({ queryKey: plainKeyPrefix });
  }
});

export function usePlainContent({
  userId,
  loaded,
  encrypted,
  epoch,
}: {
  userId: number;
  loaded: LoadedNote | undefined;
  encrypted: boolean;
  epoch: number;
}) {
  const noteId = loaded?.id ?? 0;
  const version = loaded?.version ?? 0;
  return useQuery<string, Error>({
    queryKey: [...plainKeyPrefix, userId, epoch, noteId, version],
    queryFn: ({ client }) => {
      const note = client.getQueryData<LoadedNote>(
        noteContentKey(userId, noteId, version),
      );
      const key = getVaultKey(userId);
      if (!note || !key) throw new Error("Locked");
      return decryptContent(key, noteId, note.content);
    },
    enabled: encrypted && epoch > 0 && loaded !== undefined,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: SILENT,
  });
}

async function fetchVault(signal: AbortSignal): Promise<NoteVault | null> {
  try {
    const raw = await apiFetch<unknown>("tools", "/folio/vault", { signal });
    return GetNoteVaultResponseSchema.parse(raw ?? {}).vault ?? null;
  } catch (error) {
    if (error instanceof FetchError && error.status === 404) return null;
    throw error;
  }
}

export function useNoteVault(userId: number) {
  return useQuery<NoteVault | null, FetchError>({
    queryKey: vaultKey(userId),
    queryFn: ({ signal }) => fetchVault(signal),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function refetchVault(queryClient: QueryClient, userId: number) {
  return queryClient.refetchQueries({ queryKey: vaultKey(userId) });
}

export async function withLatestVault<T>(
  queryClient: QueryClient,
  userId: number,
  vault: NoteVault,
  attempt: (vault: NoteVault) => Promise<T>,
): Promise<{ result: T; vault: NoteVault }> {
  try {
    return { result: await attempt(vault), vault };
  } catch (error) {
    if (
      !(error instanceof WrongPasswordError) &&
      !(error instanceof WrongRecoveryKeyError)
    ) {
      throw error;
    }
    const latest = await queryClient.fetchQuery({
      queryKey: vaultKey(userId),
      queryFn: ({ signal }) => fetchVault(signal),
      staleTime: 0,
    });
    if (!latest || latest.version === vault.version) throw error;
    return { result: await attempt(latest), vault: latest };
  }
}

export function useUnlockedSessionCheck(userId: number) {
  const session = useSyncExternalStore(
    vaultSessionStore.subscribe,
    vaultSessionStore.getSnapshot,
  );
  useQuery<number, FetchError>({
    queryKey: ["folio", "session-check", userId],
    queryFn: async ({ signal }) => {
      const identity = await apiFetch<Identity>("auth", "/session", { signal });
      if (identity.user_id !== userId) void recheckSession();
      return identity.user_id;
    },
    enabled: session?.userId === userId,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: "always",
    meta: SILENT,
  });
}

export type VaultStatus = "loading" | "error" | "none" | "locked" | "unlocked";

export function useVault(userId: number) {
  const query = useNoteVault(userId);
  const session = useSyncExternalStore(
    vaultSessionStore.subscribe,
    vaultSessionStore.getSnapshot,
  );
  const active = session && session.userId === userId ? session : null;
  const vault = query.data ?? null;
  const status: VaultStatus = query.isPending
    ? "loading"
    : query.error && !query.data
      ? "error"
      : !vault
        ? "none"
        : active
          ? "unlocked"
          : "locked";
  return {
    status,
    vault,
    key: status === "unlocked" ? (active?.key ?? null) : null,
    epoch: active?.epoch ?? 0,
    refetch: query.refetch,
  };
}

export function useSetupVault(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, SetupNoteVaultRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/vault/setup", {
        method: "POST",
        body: request,
      }),
    onSuccess: () => refetchVault(queryClient, userId),
    meta: SILENT,
  });
}

export function useUpdateVault(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, UpdateNoteVaultRequest>({
    mutationFn: (request) =>
      apiFetch<SimpleResponse>("tools", "/folio/vault/update", {
        method: "POST",
        body: request,
      }),
    onSuccess: (_data, request) => {
      queryClient.setQueryData<NoteVault | null>(vaultKey(userId), (vault) =>
        vault
          ? {
              ...vault,
              kdf_salt: request.kdf_salt,
              kdf_iterations: request.kdf_iterations,
              wrapped_key: request.wrapped_key,
              recovery_salt: request.recovery_salt ?? vault.recovery_salt,
              recovery_iterations:
                request.recovery_iterations ?? vault.recovery_iterations,
              recovery_wrapped_key:
                request.recovery_wrapped_key ?? vault.recovery_wrapped_key,
              version: request.version + 1,
            }
          : vault,
      );
    },
    meta: SILENT,
  });
}

export function useResetVault(userId: number) {
  const queryClient = useQueryClient();
  return useMutation<SimpleResponse, FetchError, void>({
    mutationFn: async () => {
      await lockVault({ keepDrafts: false });
      return apiFetch<SimpleResponse>("tools", "/folio/vault/reset", {
        method: "POST",
        body: {},
      });
    },
    onSuccess: async () => {
      const removed: number[] = [];
      queryClient.setQueryData<NotesList>(folioListKey(userId), (list) => {
        if (!list) return list;
        const gone = list.notes.filter((note) => note.encrypted);
        removed.push(...gone.map((note) => note.id));
        const bytes = gone.reduce((sum, note) => sum + note.size, 0);
        return {
          notes: list.notes.filter((note) => !note.encrypted),
          quota: {
            ...list.quota,
            used_notes: Math.max(0, list.quota.used_notes - gone.length),
            used_bytes: Math.max(0, list.quota.used_bytes - bytes),
          },
        };
      });
      for (const id of removed) {
        void dropCachedBody(userId, id);
        void dropDraft(userId, id);
      }
      queryClient.setQueryData(vaultKey(userId), null);
      queryClient.removeQueries({ queryKey: plainKeyPrefix });
    },
    meta: SILENT,
  });
}
