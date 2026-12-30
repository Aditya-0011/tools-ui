import { Link } from "@tanstack/react-router";

import { useAuth } from "@/contexts/AuthContext";
import { canUse, TOOLS } from "@/lib/tools";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loading } from "@/components/Loading";

export default function Home() {
  const { identity, access, isAuthenticated, isVerifying } = useAuth();
  if (isAuthenticated && isVerifying && !identity) {
    return <Loading content="tools" />;
  }

  const visitor = !isAuthenticated || access === "password-change";
  const tools = TOOLS.map((tool) => ({
    ...tool,
    usable: canUse({ identity, access }, tool),
  })).filter((tool) => visitor || tool.usable);

  return (
    <div className="mx-auto flex w-full flex-col gap-6 text-white">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">Tools</h1>
        <p className="text-muted-foreground mt-1 text-xs">
          {visitor
            ? "Collate is open to everyone. The others need an account."
            : "Tools you have access to"}
        </p>
      </div>
      <ul className="columns-1 gap-4 pb-4 sm:columns-2 lg:columns-4">
        {tools.map((tool) => (
          <li key={tool.slug} className="mb-4 break-inside-avoid">
            <Card className="group bg-muted/5 hover:bg-muted/50 ring ring-white/10 backdrop-blur transition-[scale,background-color,box-shadow] contain-content hover:scale-[1.01] hover:ring-white motion-reduce:hover:scale-100">
              <Link
                to={tool.url}
                className="flex h-full flex-col focus-visible:outline-2 focus-visible:outline-violet-500"
              >
                <CardHeader className="p-4">
                  <CardTitle className="flex items-center gap-2 text-lg/tight font-semibold tracking-tight">
                    <tool.icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-violet-500"
                    />
                    <span className="min-w-0 truncate">{tool.title}</span>
                  </CardTitle>
                  <CardDescription className="text-muted-foreground text-sm/tight">
                    {tool.description}
                  </CardDescription>
                  {!tool.usable && (
                    <span className="text-xs text-violet-300">
                      Sign in to use
                    </span>
                  )}
                </CardHeader>
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
