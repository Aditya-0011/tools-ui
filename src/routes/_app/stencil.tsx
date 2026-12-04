import { createFileRoute } from "@tanstack/react-router";

import { RequireTool } from "@/components/RequirePermission";
import Stencil from "@/pages/Stencil";

export const Route = createFileRoute("/_app/stencil")({
  component: () => (
    <RequireTool slug="stencil">
      <Stencil />
    </RequireTool>
  ),
});
