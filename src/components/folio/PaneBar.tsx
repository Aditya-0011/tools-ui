import type { ReactNode } from "react";
import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";

import { ChevronLeft } from "lucide-react";

import type { FolioSearch } from "@/lib/folio/search";
import { quietActionClass } from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/IconTooltip";

export function BackButton({ fallback }: { fallback: FolioSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <IconTooltip label="Back">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Back"
        className={cn(quietActionClass, "-ml-2 shrink-0 md:hidden")}
        onClick={() => {
          if (canGoBack) router.history.back();
          else void navigate({ to: "/folio", search: fallback });
        }}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
    </IconTooltip>
  );
}

export function PaneBar({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-white/10 px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      {actions && (
        <div className="flex shrink-0 items-center gap-1 pointer-coarse:gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
