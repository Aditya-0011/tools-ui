import { z } from "zod";

export const MAX_NOTE_BYTES = 1048576;
export const MAX_TITLE_LENGTH = 120;
export const MAX_FOLDER_LENGTH = 255;
export const MAX_FOLDER_DEPTH = 10;
export const MAX_SEGMENT_LENGTH = 64;

export const NoteSummarySchema = z.object({
  id: z.number(),
  folder: z.string().default(""),
  title: z.string().default(""),
  size: z.number().default(0),
  version: z.number().default(0),
  encrypted: z.boolean().default(false),
  public_id: z.string().default(""),
  published: z.boolean().default(false),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type NoteSummary = z.infer<typeof NoteSummarySchema>;

export const NoteQuotaSchema = z.object({
  max_notes: z.number().default(0),
  max_bytes: z.number().default(0),
  used_notes: z.number().default(0),
  used_bytes: z.number().default(0),
  max_published: z.number().default(0),
  used_published: z.number().default(0),
});
export type NoteQuota = z.infer<typeof NoteQuotaSchema>;

export const ListNotesResponseSchema = z.object({
  notes: z.array(NoteSummarySchema).default([]),
  quota: NoteQuotaSchema.default({
    max_notes: 0,
    max_bytes: 0,
    used_notes: 0,
    used_bytes: 0,
    max_published: 0,
    used_published: 0,
  }),
});
export type NotesList = z.infer<typeof ListNotesResponseSchema>;

export const PublishedNoteSchema = z.object({
  id: z.number(),
  public_id: z.string().default(""),
  url: z.string().default(""),
  title: z.string().default(""),
  folder: z.string().default(""),
  published_at: z.string().optional(),
  outdated: z.boolean().default(false),
});
export type PublishedNote = z.infer<typeof PublishedNoteSchema>;

export const ListPublishedResponseSchema = z.object({
  publishing_enabled: z.boolean().default(false),
  notes: z.array(PublishedNoteSchema).default([]),
});
export type PublishedList = z.infer<typeof ListPublishedResponseSchema>;

export const PublishNoteResponseSchema = z.object({
  public_id: z.string().default(""),
  url: z.string().default(""),
});
export type PublishNoteResponse = z.infer<typeof PublishNoteResponseSchema>;

export type PublishNoteRequest = { id: number };

export const SearchNotesResponseSchema = z.object({
  matches: z
    .array(
      z.object({ note: NoteSummarySchema, snippet: z.string().default("") }),
    )
    .default([]),
});
export type NoteMatch = z.infer<
  typeof SearchNotesResponseSchema
>["matches"][number];

export const NoteVersionSchema = z.object({
  id: z.number(),
  version: z.number().default(0),
  size: z.number().default(0),
  source: z.string().default(""),
  restore: z.boolean().default(false),
  created_at: z.string().optional(),
});
export type NoteVersion = z.infer<typeof NoteVersionSchema>;

export const ListNoteVersionsResponseSchema = z.object({
  versions: z.array(NoteVersionSchema).default([]),
});

export const GetNoteVersionResponseSchema = z.object({
  content: z.string().default(""),
});

export type RestoreVersionRequest = {
  id: number;
  version_id: number;
  version: number;
  content: string;
};

export const NoteLockSchema = z.object({
  editor_id: z.string().default(""),
  editor_label: z.string().default(""),
  locked_at: z.string().optional(),
  expires_at: z.string().optional(),
});
export type NoteLock = z.infer<typeof NoteLockSchema>;

export const NoteSchema = z.object({
  summary: NoteSummarySchema,
  content: z.string().default(""),
  encrypted: z.boolean().optional(),
  lock: NoteLockSchema.optional(),
});
export type Note = z.infer<typeof NoteSchema>;

export const LockNoteResponseSchema = z.object({
  acquired: z.boolean().default(false),
  lock: NoteLockSchema.optional(),
  version: z.number().default(0),
});
export type LockNoteResponse = z.infer<typeof LockNoteResponseSchema>;

export type CreateNoteRequest = {
  folder: string;
  title: string;
  content: string;
  encrypted?: boolean;
};

export type RenameNoteRequest = {
  id: number;
  folder: string;
  title: string;
  editor_id?: string;
};

export type DeleteNoteRequest = { id: number; editor_id?: string };

export type MoveFolderRequest = { from_folder: string; to_folder: string };

export type DeleteFolderRequest = { folder: string };

export type SaveNoteRequest = {
  id: number;
  editor_id: string;
  version: number;
  content: string;
  encrypted: boolean;
};

export type LockNoteRequest = {
  id: number;
  editor_id: string;
  editor_label: string;
  take_over: boolean;
};

export type ReleaseNoteRequest = { id: number; editor_id: string };

export type SimpleResponse = { message?: string };

export type NoteContent = {
  id: number;
  version: number;
  content: string;
};

export const NoteVaultSchema = z.object({
  kdf_salt: z.string(),
  kdf_iterations: z.number(),
  wrapped_key: z.string(),
  recovery_salt: z.string(),
  recovery_iterations: z.number(),
  recovery_wrapped_key: z.string(),
  version: z.number(),
});
export type NoteVault = z.infer<typeof NoteVaultSchema>;

export const GetNoteVaultResponseSchema = z.object({
  vault: NoteVaultSchema.optional(),
});

export type SetupNoteVaultRequest = Omit<NoteVault, "version">;

export type UpdateNoteVaultRequest = {
  version: number;
  kdf_salt: string;
  kdf_iterations: number;
  wrapped_key: string;
  recovery_salt?: string;
  recovery_iterations?: number;
  recovery_wrapped_key?: string;
};
