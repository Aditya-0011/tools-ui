import { createRootRoute } from "@tanstack/react-router";

import { searchText } from "@/lib/search";

import { AppShell } from "@/layouts/App";
import NotFound from "@/pages/NotFound";

export const Route = createRootRoute({
  validateSearch: (search: Record<string, unknown>): { auth?: string } => ({
    auth:
      search.auth === undefined ? undefined : (searchText(search.auth) ?? ""),
  }),
  component: AppShell,
  notFoundComponent: NotFound,
});
