import { createFileRoute } from "@tanstack/react-router";

import Collate from "@/pages/Collate";

export const Route = createFileRoute("/_app/collate")({
  staticData: { open: true },
  component: Collate,
});
