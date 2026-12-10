import { useQuery } from "@tanstack/react-query";
import { LayoutGrid } from "lucide-react";

import { apiFetch, type RequestMeta } from "@/api/handler";
import { useAuth } from "@/contexts/AuthContext";
import { isAdmin } from "@/lib/auth";
import { CONSOLE_HOME_URL, PROJECT_SLUG } from "@/lib/env";
import { cn } from "@/lib/utils";

import { ProjectIcon } from "@/components/ProjectIcon";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const STATUS_ACTIVE = 1;

type AppProject = {
  id: number;
  slug: string;
  name: string;
  url: string;
  icon: string;
  status: number;
};

type AppLink = { key: string; name: string; href: string; icon: string | null };

const meta: RequestMeta = { silent: true, skipAuthErrorHandling: true };

function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function useAppLinks(): AppLink[] {
  const { identity } = useAuth();
  const admin = isAdmin(identity);
  const { data } = useQuery({
    queryKey: ["app-links"],
    queryFn: ({ signal }) =>
      apiFetch<{ projects?: AppProject[] }>("auth", "/projects", { signal }),
    enabled: identity !== null,
    staleTime: 30 * 60 * 1000,
    meta,
  });

  const links: AppLink[] = [];
  const consoleHref = CONSOLE_HOME_URL ? safeHref(CONSOLE_HOME_URL) : null;
  if (consoleHref) {
    links.push({
      key: "console",
      name: "Console",
      href: consoleHref,
      icon: null,
    });
  }
  for (const project of data?.projects ?? []) {
    if (project.slug === PROJECT_SLUG) continue;
    if (!admin && project.status !== STATUS_ACTIVE) continue;
    const href = safeHref(project.url);
    if (!href) continue;
    links.push({
      key: project.slug,
      name: project.name,
      href,
      icon: project.icon,
    });
  }
  return links;
}

export function AppLinks({ accent }: { accent: string }) {
  const links = useAppLinks();
  const { setOpenMobile } = useSidebar();

  if (links.length === 0) return null;

  return (
    <SidebarGroup className="p-0">
      <SidebarGroupLabel className="text-sm text-neutral-400">
        Apps
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {links.map((link) => (
            <SidebarMenuItem key={link.key}>
              <SidebarMenuButton
                tooltip={link.name}
                className="gap-4 text-base hover:bg-neutral-800"
                render={
                  <a href={link.href} onClick={() => setOpenMobile(false)} />
                }
              >
                {link.icon === null ? (
                  <LayoutGrid aria-hidden="true" className={accent} />
                ) : (
                  <ProjectIcon
                    name={link.icon}
                    className={cn("size-4", accent)}
                  />
                )}
                <span>{link.name}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
