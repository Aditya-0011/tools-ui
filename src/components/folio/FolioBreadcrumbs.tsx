import { Fragment } from "react";
import { Link } from "@tanstack/react-router";

import { useFolio } from "@/hooks/use-folio";
import { ancestorsOf, canonicalFolder, folderName } from "@/lib/folio/paths";
import { folderSearch } from "@/lib/folio/search";
import { cn } from "@/lib/utils";

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

const pageClass = "min-w-0 truncate font-medium text-neutral-100";
const linkClass = "min-w-0 truncate hover:text-violet-300";

export function FolioBreadcrumbs({
  folder,
  current,
  className,
}: {
  folder: string;
  current?: string;
  className?: string;
}) {
  const { tree } = useFolio();
  const path = canonicalFolder(tree, folder);
  const segments = ancestorsOf(path);
  const crumbs = [
    { key: "", label: "All Notes" },
    ...segments.map((segment) => ({
      key: segment,
      label: folderName(segment),
    })),
  ];
  const pageLabel = current ?? crumbs.at(-1)?.label ?? "All Notes";
  const links = current === undefined ? crumbs.slice(0, -1) : crumbs;

  return (
    <Breadcrumb className={cn("min-w-0", className)}>
      <BreadcrumbList className="flex-nowrap gap-1 text-sm sm:gap-1.5">
        {links.map((crumb, index) => {
          const hidden =
            index > 0 && index < links.length - 1
              ? "max-2xl:hidden"
              : "max-lg:hidden";
          return (
            <Fragment key={crumb.key}>
              <BreadcrumbItem className={cn("min-w-0 shrink", hidden)}>
                <BreadcrumbLink
                  render={
                    <Link
                      to="/folio"
                      search={folderSearch(crumb.key)}
                      activeOptions={{ exact: true }}
                    />
                  }
                  className={linkClass}
                  title={crumb.label}
                >
                  {crumb.label}
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className={hidden} />
              {index === 0 && links.length > 2 && (
                <>
                  <BreadcrumbItem className="max-lg:hidden 2xl:hidden">
                    <BreadcrumbEllipsis className="size-4" />
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="max-lg:hidden 2xl:hidden" />
                </>
              )}
            </Fragment>
          );
        })}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className={pageClass} title={pageLabel}>
            {pageLabel}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
