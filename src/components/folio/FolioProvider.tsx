import { useMemo, useState, type ReactNode } from "react";
import { getRouteApi, useNavigate } from "@tanstack/react-router";

import {
  FolioContext,
  type FolioContextValue,
  type FolioDialog,
} from "@/hooks/use-folio";
import {
  allFolders,
  ancestorsOf,
  buildTree,
  folderKey,
} from "@/lib/folio/paths";
import { folderSearch, historySearch, noteSearch } from "@/lib/folio/search";
import type { NotesList } from "@/lib/folio/types";

const folioRoute = getRouteApi("/_app/folio");

export function FolioProvider({
  userId,
  list,
  children,
}: {
  userId: number;
  list: NotesList;
  children: ReactNode;
}) {
  const search = folioRoute.useSearch();
  const navigate = useNavigate();
  const selectedNoteId = search.note ?? null;
  const selectedFolder = search.folder ?? "";

  const tree = useMemo(() => buildTree(list.notes), [list.notes]);
  const folders = useMemo(() => allFolders(tree), [tree]);
  const notesById = useMemo(
    () => new Map(list.notes.map((note) => [note.id, note])),
    [list.notes],
  );

  const activeFolder =
    selectedNoteId !== null
      ? (notesById.get(selectedNoteId)?.folder ?? "")
      : selectedFolder;

  const [expandedState, setExpandedState] = useState<Set<string>>(
    () => new Set(ancestorsOf(activeFolder).map(folderKey)),
  );
  const [trackedFolder, setTrackedFolder] = useState(activeFolder);
  if (trackedFolder !== activeFolder) {
    setTrackedFolder(activeFolder);
    const missing = ancestorsOf(activeFolder)
      .map(folderKey)
      .filter((folder) => !expandedState.has(folder));
    if (missing.length > 0) {
      setExpandedState(new Set([...expandedState, ...missing]));
    }
  }

  const [dialog, setDialog] = useState<FolioDialog | null>(null);

  const value: FolioContextValue = {
    userId,
    list,
    tree,
    folders,
    notesById,
    selectedNoteId,
    selectedFolder,
    history: search.history === true,
    versionId: search.version,
    expanded: expandedState,
    dialog,
    openNote: (id) => {
      void navigate({ to: "/folio", search: noteSearch(id) });
    },
    openFolder: (folder) => {
      void navigate({ to: "/folio", search: folderSearch(folder) });
    },
    openHistory: (id) => {
      void navigate({ to: "/folio", search: historySearch(id) });
    },
    setExpanded: (folder, open) => {
      const key = folderKey(folder);
      setExpandedState((current) => {
        if (current.has(key) === open) return current;
        const next = new Set(current);
        if (open) next.add(key);
        else next.delete(key);
        return next;
      });
    },
    openDialog: setDialog,
    closeDialog: () => setDialog(null),
  };

  return <FolioContext value={value}>{children}</FolioContext>;
}
