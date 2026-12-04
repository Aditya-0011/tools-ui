import { lazy, Suspense } from "react";

const Devtools = import.meta.env.DEV
  ? lazy(() =>
      import("@tanstack/react-router-devtools").then((module) => ({
        default: module.TanStackRouterDevtools,
      })),
    )
  : null;

export function RouterDevtools() {
  if (!Devtools) return null;
  return (
    <Suspense fallback={null}>
      <Devtools />
    </Suspense>
  );
}
