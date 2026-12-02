import { hasPermission, type Identity } from "@/lib/auth";
import { FetchError } from "@/lib/errors";

export const PUBLISH_PERMISSION = "tools.folio-publish";

export function publicNoteUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

export function canPublish(identity: Identity | null): boolean {
  return hasPermission(identity, PUBLISH_PERMISSION);
}

export type PublishAction = "publish" | "update" | "unpublish";

function formatWait(seconds: number): string {
  if (seconds < 60) {
    const whole = Math.max(1, Math.ceil(seconds));
    return whole === 1 ? "1 second" : `${whole} seconds`;
  }
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

export function publishErrorMessage(
  error: unknown,
  action: PublishAction,
): string {
  if (!(error instanceof FetchError)) {
    return error instanceof Error && error.message
      ? error.message
      : "Something went wrong";
  }
  const message = error.message;
  switch (error.status) {
    case 0:
      return "You appear to be offline. Check your connection and try again.";
    case 403:
      return "You don't have permission to publish notes.";
    case 404:
      return action === "unpublish"
        ? "This note isn't published anymore."
        : "This note no longer exists.";
    case 409:
      return message || "This note changed in the meantime. Try again.";
    case 412:
      if (/encrypt/i.test(message)) return "Remove encryption to publish.";
      return message || "This note can't be published right now.";
    case 413:
      return "This note is too large to publish. Notes can be up to 1 MB.";
    case 429:
      if (error.retryAfter !== null) {
        return `Too many publish actions. Try again in ${formatWait(error.retryAfter)}.`;
      }
      if (/limit/i.test(message)) {
        return "Publish limit reached. Unpublish a note to publish another.";
      }
      return "Too many publish actions. Try again later.";
    case 502:
    case 503:
    case 504:
      return action === "unpublish"
        ? "Couldn't unpublish right now, try again."
        : "Couldn't publish right now, try again.";
  }
  return message || `Request failed (${error.status})`;
}
