import { Suspense, useEffect } from "react";
import {
  Outlet,
  useLocation,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";

import { useAuth } from "@/contexts/AuthContext";
import { loginUrl } from "@/lib/env";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { IconTooltip } from "@/components/IconTooltip";
import { Loading } from "@/components/Loading";
import { SessionLoading } from "@/components/SessionLoading";
import { Navigation } from "@/components/Navigation";
import { NoAccess } from "@/components/NoAccess";

import {
  SidebarProvider,
  SidebarTrigger,
  SidebarInset,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export function RootLayout() {
  const { isAuthenticated, isVerifying, identity, access } = useAuth();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const search = useLocation({ select: (location) => location.searchStr });
  const hasAuthParam = useSearch({
    strict: false,
    select: (current) => current.auth !== undefined,
  });
  const mustLeave =
    !isVerifying && (!isAuthenticated || access === "password-change");

  useEffect(() => {
    if (isVerifying || !hasAuthParam) return;
    void navigate({
      to: ".",
      search: (prev) => ({ ...prev, auth: undefined }),
      replace: true,
    });
  }, [isVerifying, hasAuthParam, navigate]);

  useEffect(() => {
    if (!mustLeave) return;
    const params = new URLSearchParams(search);
    params.delete("auth");
    const query = params.toString();
    window.location.assign(loginUrl(pathname + (query ? `?${query}` : "")));
  }, [mustLeave, pathname, search]);

  if (access === "denied") {
    return <NoAccess email={identity?.email ?? null} />;
  }

  if (!isAuthenticated || access === "password-change") {
    return <SessionLoading />;
  }

  return (
    <TooltipProvider>
      <SidebarProvider className="bg-neutral-950" defaultOpen={false}>
        <Navigation />
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center bg-neutral-950/50 px-4 backdrop-blur-sm">
            <IconTooltip label="Toggle Navigation">
              <SidebarTrigger
                aria-label="Toggle navigation"
                className="h-10 w-10 text-white hover:bg-neutral-800"
              />
            </IconTooltip>
          </header>

          <main className="flex flex-1 flex-col p-4">
            <ErrorBoundary key={pathname}>
              <Suspense fallback={<Loading />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
