import { searchText } from "@/lib/search";

export type FolioSearch = {
  note?: number;
  folder?: string;
  history?: boolean;
  version?: number;
};

function parseNoteId(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

export function validateFolioSearch(
  search: Record<string, unknown>,
): FolioSearch {
  return {
    note: parseNoteId(searchText(search.note)),
    folder: searchText(search.folder),
    history: searchText(search.history) === "true" ? true : undefined,
    version: parseNoteId(searchText(search.version)),
  };
}

export function noteSearch(id: number): FolioSearch {
  return { note: id };
}

export function historySearch(id: number, version?: number): FolioSearch {
  return { note: id, history: true, version };
}

export function folderSearch(folder: string): FolioSearch {
  return folder ? { folder } : {};
}
