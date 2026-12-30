import type { ReactNode } from "react";

import { useAuth } from "@/contexts/AuthContext";
import { canUse, toolBySlug } from "@/lib/tools";

import { ToolAccessDenied } from "@/components/ToolAccessDenied";

export function RequireTool({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const { identity, access } = useAuth();
  const tool = toolBySlug(slug);
  if (!canUse({ identity, access }, tool)) {
    return <ToolAccessDenied title={tool.title} />;
  }
  return children;
}
