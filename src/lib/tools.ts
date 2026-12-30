import { FileDiff, NotebookText, Stamp, type LucideIcon } from "lucide-react";

import { hasPermission, type AuthSnapshot } from "@/lib/auth";

export type Tool = {
  slug: string;
  title: string;
  description: string;
  url: "/folio" | "/stencil" | "/collate";
  permission: string | null;
  icon: LucideIcon;
};

export const TOOLS: Tool[] = [
  {
    slug: "folio",
    title: "Folio",
    description: "Markdown notes with search, encryption and history",
    url: "/folio",
    permission: "tools.folio",
    icon: NotebookText,
  },
  {
    slug: "stencil",
    title: "Stencil",
    description: "Turn rows of data into any text",
    url: "/stencil",
    permission: "tools.stencil",
    icon: Stamp,
  },
  {
    slug: "collate",
    title: "Collate",
    description: "Compare two texts or files",
    url: "/collate",
    permission: null,
    icon: FileDiff,
  },
];

type Session = Pick<AuthSnapshot, "identity" | "access">;

export function canUse({ identity, access }: Session, tool: Tool): boolean {
  if (tool.permission === null) return true;
  return access === "granted" && hasPermission(identity, tool.permission);
}

export function toolsFor(session: Session): Tool[] {
  return TOOLS.filter((tool) => canUse(session, tool));
}

export function toolBySlug(slug: string): Tool {
  const tool = TOOLS.find((entry) => entry.slug === slug);
  if (!tool) throw new Error(`Unknown tool ${slug}`);
  return tool;
}
