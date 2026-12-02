export const REQUIRED_ENV = [
  "VITE_AUTH_API_URL",
  "VITE_TOOLS_API_URL",
  "VITE_CONSOLE_URL",
] as const;

export type RequiredEnvName = (typeof REQUIRED_ENV)[number];

export type EnvCheck = {
  values: Record<RequiredEnvName, string>;
  errors: string[];
};

function checkUrl(
  name: string,
  raw: unknown,
): { url: string } | { error: string } {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { error: `${name} is not set` };
  }
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("unsupported protocol");
    }
    return { url: url.toString().replace(/\/+$/, "") };
  } catch {
    return { error: `${name} must be an absolute http(s) URL` };
  }
}

export function checkEnv(source: Record<string, unknown>): EnvCheck {
  const values = {} as Record<RequiredEnvName, string>;
  const errors: string[] = [];
  for (const name of REQUIRED_ENV) {
    const result = checkUrl(name, source[name]);
    if ("error" in result) {
      errors.push(result.error);
      values[name] = "";
    } else {
      values[name] = result.url;
    }
  }
  return { values, errors };
}
