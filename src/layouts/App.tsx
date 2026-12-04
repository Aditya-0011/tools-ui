import { Outlet } from "@tanstack/react-router";

import { RouterDevtools } from "@/components/RouterDevtools";

export function AppShell() {
  return (
    <>
      <Outlet />
      <RouterDevtools />
    </>
  );
}
