import { searchText } from "@/lib/search";

export type FolioSearch = {
  note?: number;
  folder?: string;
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
  };
}

export function noteSearch(id: number): FolioSearch {
  return { note: id };
}

export function folderSearch(folder: string): FolioSearch {
  return folder ? { folder } : {};
}
