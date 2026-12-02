import { checkEnv } from "../../env.config";

const { values, errors } = checkEnv(import.meta.env);

export const APP_NAME = "Tools";

export const API_URLS = {
  auth: values.VITE_AUTH_API_URL,
  tools: values.VITE_TOOLS_API_URL,
} as const;

export type ServiceList = keyof typeof API_URLS;

export const PROJECT_SLUG = "tools";

const CONSOLE_URL = values.VITE_CONSOLE_URL;

export function loginUrl(next: string): string {
  const url = new URL("/login", CONSOLE_URL || window.location.origin);
  url.searchParams.set("redirect", PROJECT_SLUG);
  if (next.startsWith("/") && !next.startsWith("//")) {
    url.searchParams.set("next", next);
  }
  return url.toString();
}

export const CONSOLE_HOME_URL = CONSOLE_URL || null;

export const ENV_ERRORS: readonly string[] = errors;
