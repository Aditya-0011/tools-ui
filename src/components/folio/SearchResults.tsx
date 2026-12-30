import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { FileText, LockKeyhole } from "lucide-react";

import type { useNoteSearch } from "@/api/folio";
import { useFolio } from "@/hooks/use-folio";
import { canonicalFolder, compareText } from "@/lib/folio/paths";
import { noteSearch } from "@/lib/folio/search";
import type { NoteSummary } from "@/lib/folio/types";
import { cn } from "@/lib/utils";

import { Highlight, Snippet } from "@/components/folio/Highlight";
import { PublishedMark } from "@/components/folio/Published";

function ResultRow({
  note,
  title,
  snippet,
}: {
  note: NoteSummary;
  title: ReactNode;
  snippet?: string;
}) {
  const { tree, selectedNoteId } = useFolio();
  const isActive = note.id === selectedNoteId;
  const folder = canonicalFolder(tree, note.folder) || "Top level";
  return (
    <li>
      <Link
        to="/folio"
        search={noteSearch(note.id)}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-neutral-300 outline-none hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-500",
          isActive && "bg-violet-500/15 text-violet-100 hover:bg-violet-500/20",
        )}
      >
        <FileText
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-neutral-500"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate" title={note.title}>
            {title}
          </span>
          <span
            className="text-muted-foreground truncate text-xs"
            title={folder}
          >
            {folder}
          </span>
          {snippet && (
            <span className="mt-0.5 line-clamp-2 text-xs wrap-anywhere text-neutral-400">
              <Snippet text={snippet} />
            </span>
          )}
        </span>
        <PublishedMark note={note} className="mt-0.5" />
        {note.encrypted && (
          <LockKeyhole
            aria-label="Encrypted"
            role="img"
            className="mt-0.5 size-3.5 shrink-0 text-violet-400/80"
          />
        )}
      </Link>
    </li>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h2
        aria-live="polite"
        className="text-muted-foreground px-2 text-xs font-normal tabular-nums"
      >
        {title}
        {count !== undefined && ` · ${count}`}
      </h2>
      {children}
    </section>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground px-2 text-xs text-pretty">{children}</p>
  );
}

export function SearchResults({
  query,
  contentQuery,
  content,
}: {
  query: string;
  contentQuery: string;
  content: ReturnType<typeof useNoteSearch>;
}) {
  const { list, notesById } = useFolio();
  const needle = query.trim().toLowerCase();
  const titles = list.notes
    .filter((note) => note.title.toLowerCase().includes(needle))
    .sort((a, b) => compareText(a.title, b.title));
  const inTitles = new Set(titles.map((note) => note.id));
  const matches = (content.data ?? []).flatMap((match) => {
    const note = notesById.get(match.note.id);
    return note && !note.encrypted && !inTitles.has(note.id)
      ? [{ note, snippet: match.snippet }]
      : [];
  });

  return (
    <div className="flex flex-col gap-4">
      <Section title="Titles" count={titles.length}>
        {titles.length === 0 ? (
          <Hint>No titles match.</Hint>
        ) : (
          <ul className="flex flex-col gap-px">
            {titles.map((note) => (
              <ResultRow
                key={note.id}
                note={note}
                title={<Highlight text={note.title} query={query} />}
              />
            ))}
          </ul>
        )}
      </Section>
      <Section
        title="In Notes"
        count={contentQuery && content.data ? matches.length : undefined}
      >
        {!contentQuery ? (
          <Hint>Type 3 letters, or press Enter, to search inside notes.</Hint>
        ) : content.isPending ? (
          <Hint>Searching inside notes…</Hint>
        ) : content.isError ? (
          <Hint>Couldn’t search inside notes. Press Enter to try again.</Hint>
        ) : matches.length === 0 ? (
          <Hint>No other notes contain “{contentQuery}”.</Hint>
        ) : (
          <ul className="flex flex-col gap-px">
            {matches.map(({ note, snippet }) => (
              <ResultRow
                key={note.id}
                note={note}
                title={note.title}
                snippet={snippet}
              />
            ))}
          </ul>
        )}
      </Section>
      {list.notes.some((note) => note.encrypted) && (
        <Hint>Encrypted notes are searched by title only.</Hint>
      )}
    </div>
  );
}
