import { createFileRoute } from "@tanstack/react-router";

import { validateFolioSearch } from "@/lib/folio/search";

import { RequireTool } from "@/components/RequirePermission";
import Folio from "@/pages/Folio";

export const Route = createFileRoute("/_app/folio")({
  validateSearch: validateFolioSearch,
  component: () => (
    <RequireTool slug="folio">
      <Folio />
    </RequireTool>
  ),
});
