import { toast } from "sonner";

import {
  usePublishNote,
  usePublishedList,
  useUnpublishNote,
} from "@/api/folio";
import { useAuth } from "@/contexts/AuthContext";
import { useFolio } from "@/hooks/use-folio";
import {
  canPublish,
  displayUrl,
  publicNoteUrl,
  publishErrorMessage,
} from "@/lib/folio/publish";
import type { NoteSummary, PublishedNote } from "@/lib/folio/types";

const EMPTY: PublishedNote[] = [];

export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied", { id: "link-copied" });
  } catch {
    toast.error("Couldn't copy the link. Open it and copy it from the page.");
  }
}

export function openLink(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

export function usePublishing() {
  const { identity } = useAuth();
  const { userId, list } = useFolio();
  const allowed = canPublish(identity);
  const query = usePublishedList(userId, allowed);
  const enabled = query.data?.publishing_enabled === true;
  const notes = query.data?.notes ?? EMPTY;
  const byId = new Map(notes.map((entry) => [entry.id, entry]));
  return {
    allowed,
    enabled,
    available: allowed && enabled,
    notes,
    byId,
    max: list.quota.max_published,
    isPending: allowed && query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function noteLink(
  note: Pick<NoteSummary, "public_id" | "published">,
  entry?: PublishedNote,
): string | null {
  if (!note.published && !entry) return null;
  return publicNoteUrl(entry?.url);
}

export function usePublishActions() {
  const { userId } = useFolio();
  const publish = usePublishNote(userId);
  const unpublish = useUnpublishNote(userId);

  const run = async (id: number, update: boolean) => {
    try {
      const result = await publish.mutateAsync({ id });
      const url = publicNoteUrl(result.url);
      toast.success(update ? "Published copy updated" : "Note published", {
        id: "note-published",
        description: url ? displayUrl(url) : undefined,
        action: url
          ? { label: "Copy Link", onClick: () => void copyLink(url) }
          : undefined,
      });
      return true;
    } catch (error) {
      toast.error(publishErrorMessage(error, update ? "update" : "publish"), {
        id: "publish-error",
      });
      return false;
    }
  };

  const remove = async (id: number) => {
    try {
      await unpublish.mutateAsync({ id });
      toast.success("Note unpublished. Its link no longer works.", {
        id: "note-unpublished",
      });
      return true;
    } catch (error) {
      toast.error(publishErrorMessage(error, "unpublish"), {
        id: "publish-error",
      });
      return false;
    }
  };

  return {
    publish: (id: number) => run(id, false),
    update: (id: number) => run(id, true),
    unpublish: remove,
    publishing: publish.isPending,
    unpublishing: unpublish.isPending,
    pendingId: publish.isPending
      ? publish.variables?.id
      : unpublish.isPending
        ? unpublish.variables?.id
        : undefined,
  };
}
