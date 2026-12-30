import { Suspense, useEffect } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useMatches,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";

import { LogIn } from "lucide-react";

import { useAuth } from "@/contexts/AuthContext";
import { loginUrl } from "@/lib/env";
import { primaryButtonClass } from "@/lib/styles";
import { cn } from "@/lib/utils";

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
import { buttonVariants } from "@/components/ui/button-variants";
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
  const isOpen = useMatches({
    select: (matches) => matches.some((match) => match.staticData.open),
  });
  const hasSession = isAuthenticated && access !== "password-change";
  const mustLeave = !isOpen && !isVerifying && !hasSession;
  const signInUrl = loginUrl(pathname);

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

  if (!isOpen && access === "denied") {
    return <NoAccess email={identity?.email ?? null} />;
  }

  if (!isOpen && !hasSession) {
    return <SessionLoading />;
  }

  return (
    <TooltipProvider>
      <SidebarProvider className="bg-neutral-950" defaultOpen={false}>
        {hasSession && <Navigation />}
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between bg-neutral-950/50 px-4 backdrop-blur-sm">
            {hasSession ? (
              <IconTooltip label="Toggle Navigation">
                <SidebarTrigger
                  aria-label="Toggle navigation"
                  className="size-10 text-white hover:bg-neutral-800"
                />
              </IconTooltip>
            ) : (
              <>
                <Link
                  to="/"
                  className="rounded-md font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  Tools
                </Link>
                <a
                  href={signInUrl}
                  className={cn(buttonVariants(), primaryButtonClass)}
                >
                  <LogIn data-icon="inline-start" aria-hidden="true" />
                  Sign In
                </a>
              </>
            )}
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
