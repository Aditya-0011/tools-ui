import { beforeAll, describe, expect, test } from "bun:test";

import { FetchError } from "@/lib/errors";

type PublishModule = typeof import("@/lib/folio/publish");

let publish: PublishModule;

beforeAll(async () => {
  const target = globalThis as unknown as { window?: unknown };
  target.window ??= { addEventListener: () => undefined };
  publish = await import("@/lib/folio/publish");
});

const ID = "3f2b8c1e-9a4d-4e7f-8b21-6c5d0e9f1a2b";

function identity(role: number, permissions: string[]) {
  return {
    user_id: 7,
    email: "user@example.com",
    role,
    must_change_password: false,
    projects: ["tools"],
    permissions,
  };
}

describe("publicNoteUrl", () => {
  test("uses the server url", () => {
    expect(publish.publicNoteUrl(`https://example.test/${ID}`)).toBe(
      `https://example.test/${ID}`,
    );
  });

  test("has no link without a server url", () => {
    expect(publish.publicNoteUrl()).toBeNull();
    expect(publish.publicNoteUrl("")).toBeNull();
  });

  test("rejects unusable urls", () => {
    expect(publish.publicNoteUrl("javascript:alert(1)")).toBeNull();
    expect(publish.publicNoteUrl("not a url")).toBeNull();
    expect(publish.publicNoteUrl(ID)).toBeNull();
  });

  test("displayUrl drops the scheme", () => {
    expect(publish.displayUrl(`https://example.test/${ID}`)).toBe(
      `example.test/${ID}`,
    );
  });
});

describe("canPublish", () => {
  test("needs the publish permission", () => {
    expect(publish.canPublish(null)).toBe(false);
    expect(publish.canPublish(identity(2, ["tools.folio"]))).toBe(false);
    expect(
      publish.canPublish(identity(2, ["tools.folio", "tools.folio-publish"])),
    ).toBe(true);
  });

  test("admins can always publish", () => {
    expect(publish.canPublish(identity(1, []))).toBe(true);
  });
});

describe("publishErrorMessage", () => {
  const message = (
    status: number,
    text = "",
    retryAfter: number | null = null,
  ) =>
    publish.publishErrorMessage(
      new FetchError(text, status, retryAfter),
      "publish",
    );

  test("rate limit uses Retry-After", () => {
    expect(message(429, "Too many publish requests, try again later", 42)).toBe(
      "Too many publish actions. Try again in 42 seconds.",
    );
    expect(message(429, "Too many requests", 600)).toBe(
      "Too many publish actions. Try again in 10 minutes.",
    );
    expect(message(429, "Too many requests", 60)).toBe(
      "Too many publish actions. Try again in 1 minute.",
    );
  });

  test("publish limit without Retry-After", () => {
    expect(message(429, "Publish limit reached")).toBe(
      "Publish limit reached. Unpublish a note to publish another.",
    );
  });

  test("encrypted notes", () => {
    expect(message(412, "Remove encryption before publishing")).toBe(
      "Remove encryption to publish.",
    );
  });

  test("unavailable is generic", () => {
    expect(message(503, "Service unavailable")).toBe(
      "Couldn't publish right now, try again.",
    );
    expect(
      publish.publishErrorMessage(
        new FetchError("Service unavailable", 503),
        "unpublish",
      ),
    ).toBe("Couldn't unpublish right now, try again.");
  });

  test("limiter without Retry-After", () => {
    expect(message(429, "Too many publish requests, try again later")).toBe(
      "Too many publish actions. Try again later.",
    );
  });

  test("conflict, not found, offline", () => {
    expect(message(409, "Note changed")).toBe("Note changed");
    expect(message(404, "Note not found")).toBe("This note no longer exists.");
    expect(
      publish.publishErrorMessage(new FetchError("", 404), "unpublish"),
    ).toBe("This note isn't published anymore.");
    expect(message(0)).toContain("offline");
  });
});
