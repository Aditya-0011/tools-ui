import { useDeferredValue, useRef, useState } from "react";

import {
  CircleHelp,
  Ellipsis,
  FilePlus,
  Globe,
  LoaderCircle,
  Search,
  Upload,
} from "lucide-react";

import { useNoteSearch } from "@/api/folio";
import { useContentQuery } from "@/hooks/use-content-query";
import { useCurrentFolder, useFolio } from "@/hooks/use-folio";
import { usePublishing } from "@/hooks/use-publishing";
import { formatCount } from "@/lib/folio/paths";
import { paneLabelClass, quietActionClass } from "@/lib/styles";

import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/IconTooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FolderTree } from "@/components/folio/FolderTree";
import { QuotaMeter } from "@/components/folio/QuotaMeter";
import { SearchResults } from "@/components/folio/SearchResults";
import { VaultMenu } from "@/components/folio/VaultMenu";

export function ImportButton({ folder }: { folder: string }) {
  const { openDialog } = useFolio();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <IconTooltip label="Import .md Files">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={
            folder ? `Import .md files into ${folder}` : "Import .md files"
          }
          className={quietActionClass}
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden="true" />
        </Button>
      </IconTooltip>
      <input
        ref={input}
        type="file"
        accept=".md,.markdown,text/markdown"
        multiple
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length > 0) openDialog({ type: "import", folder, files });
        }}
      />
    </>
  );
}

function ExplorerMenu() {
  const { openDialog } = useFolio();
  const publishing = usePublishing();
  if (!publishing.available) return null;
  return (
    <DropdownMenu>
      <IconTooltip label="More">
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="More Folio actions"
              className={quietActionClass}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent align="end" className="w-56 rounded-md">
        <DropdownMenuGroup>
          <DropdownMenuItem
            className="rounded-md"
            onClick={() => openDialog({ type: "published" })}
          >
            <Globe aria-hidden="true" />
            Published Notes
            <span className="text-muted-foreground ml-auto text-xs tabular-nums">
              {formatCount(publishing.notes.length)}
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            className="rounded-md"
            onClick={() => openDialog({ type: "help" })}
          >
            <CircleHelp aria-hidden="true" />
            Folio Help
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FolioExplorer() {
  const { userId, list, openDialog } = useFolio();
  const folder = useCurrentFolder();
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search);
  const searching = query.trim() !== "";
  const { contentQuery, searchNow } = useContentQuery(search);
  const content = useNoteSearch(userId, contentQuery);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/10 pr-2 pl-4">
        <h1 className={paneLabelClass}>Folio</h1>
        <div className="flex items-center gap-0.5 pointer-coarse:gap-2">
          <IconTooltip label="New Note">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="New note"
              className={quietActionClass}
              onClick={() => openDialog({ type: "create", folder })}
            >
              <FilePlus aria-hidden="true" />
            </Button>
          </IconTooltip>
          <ImportButton folder={folder} />
          <VaultMenu />
          <ExplorerMenu />
        </div>
      </div>
      <div className="relative shrink-0 border-b border-white/10 focus-within:border-violet-500/60">
        <Search
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
        />
        <input
          type="search"
          name="search"
          aria-label="Search notes"
          placeholder="Search notes…"
          autoComplete="off"
          spellCheck={false}
          value={search}
          maxLength={200}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            searchNow();
            if (content.isError) void content.refetch();
          }}
          className="placeholder:text-muted-foreground h-10 w-full bg-transparent px-10 text-sm text-neutral-100 outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {content.isFetching && (
          <LoaderCircle
            aria-hidden="true"
            className="absolute top-3 right-4 size-4 animate-spin text-violet-400 motion-reduce:animate-none"
          />
        )}
      </div>
      <div className="min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent overflow-y-auto overscroll-contain p-2">
        {list.notes.length === 0 ? (
          <p className="text-muted-foreground px-2 py-1 text-sm text-pretty">
            No notes yet. Create one or import .md files.
          </p>
        ) : searching ? (
          <SearchResults
            query={query}
            contentQuery={contentQuery}
            content={content}
          />
        ) : (
          <FolderTree />
        )}
      </div>
      <QuotaMeter quota={list.quota} />
    </div>
  );
}
