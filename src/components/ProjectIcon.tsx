import { Suspense, lazy } from "react";

import { cn } from "@/lib/utils";

const ProjectIconGlyph = lazy(() => import("@/components/ProjectIconGlyph"));

export function ProjectIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 [&>svg]:size-full", className)}
    >
      <Suspense fallback={null}>
        <ProjectIconGlyph name={name} />
      </Suspense>
    </span>
  );
}
