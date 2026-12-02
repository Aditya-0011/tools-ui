import { useFolio } from "@/hooks/use-folio";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Writing",
    items: [
      "Select Edit to take the edit lock. Only one session edits a note at a time.",
      "Save with the button or Ctrl/Cmd+S. Unsaved text is kept as a local draft and offered back if the tab closes.",
      "Folders come from the path you type, such as work/meetings.",
    ],
  },
  {
    title: "Encrypted notes",
    items: [
      "Choose Encrypt This Note from a note's ⋯ menu. Its content is encrypted in this browser before it is saved, so the server only stores ciphertext. Titles and folders stay readable.",
      "One encryption password unlocks every encrypted note. Notes lock again when you select Lock Now, close the tab, or after 15 minutes without activity.",
      "Your recovery key is shown once at setup. It can set a new password if you forget the old one.",
      "Forget both the password and the recovery key and your encrypted notes are gone for good. Nobody, not even an admin, can open them.",
      "Search only matches titles, so it works the same for encrypted notes.",
    ],
  },
  {
    title: "Published notes",
    items: [
      "If publishing is turned on for your account, choose Publish from a note's ⋯ menu to get a public, read-only link. Anyone with the link can read it; search engines are asked not to index it.",
      "The public page is a copy of the saved note. After editing, choose Update Published Copy. Notes whose copy is older are marked Outdated.",
      "A globe marks published notes. Published Notes in the Folio ⋯ menu lists them all with their links.",
      "Unpublishing stops the link right away. Publishing again later brings back the same link. Deleting a note unpublishes it.",
      "Encrypted notes can't be published. Remove encryption to publish, or unpublish before encrypting.",
    ],
  },
];

export function FolioHelp() {
  const { closeDialog } = useFolio();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) closeDialog();
      }}
    >
      <SheetContent
        side="right"
        className="w-[min(26rem,92vw)] gap-0 overscroll-contain border-white/10 bg-neutral-950 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-white/10 px-4 py-3">
          <SheetTitle>Folio help</SheetTitle>
          <SheetDescription className="text-xs">
            Editing, drafts, encrypted and published notes.
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent flex-col gap-6 overflow-y-auto px-4 py-4">
          {SECTIONS.map((section) => (
            <section key={section.title} className="flex flex-col gap-2">
              <h3 className="text-[0.6875rem] font-semibold tracking-wider text-neutral-400 uppercase">
                {section.title}
              </h3>
              <ul className="flex flex-col gap-2 text-sm text-neutral-300">
                {section.items.map((item) => (
                  <li key={item} className="text-pretty">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
