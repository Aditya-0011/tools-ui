import { describe, expect, test } from "bun:test";

import {
  ENVELOPE_PREFIX,
  InvalidRecoveryKeyError,
  PASSWORD_ITERATIONS,
  RECOVERY_ITERATIONS,
  TamperedContentError,
  WrongPasswordError,
  WrongRecoveryKeyError,
  changePassword,
  createVault,
  decryptContent,
  encryptContent,
  exceedsEncryptedLimit,
  formatRecoveryKey,
  fromBase64Url,
  parseRecoveryKey,
  passwordStrength,
  recoverWithKey,
  toBase64Url,
  unlockWithPassword,
} from "@/lib/folio/vault";

const FAST = { password: 100000, recovery: 10000 };
const PASSWORD = "correct horse battery staple";

describe("base64url", () => {
  test("round-trips without padding", () => {
    for (let length = 0; length < 40; length++) {
      const bytes = crypto.getRandomValues(new Uint8Array(length));
      const encoded = toBase64Url(bytes);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(fromBase64Url(encoded)).toEqual(bytes);
    }
  });
});

describe("vault keys", () => {
  test("setup params match the contract", async () => {
    const { params, recoveryKey } = await createVault(PASSWORD);
    expect(params.kdf_iterations).toBe(PASSWORD_ITERATIONS);
    expect(params.recovery_iterations).toBe(RECOVERY_ITERATIONS);
    expect(params.kdf_salt).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(params.recovery_salt).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(params.wrapped_key).toMatch(/^[A-Za-z0-9_-]{40,128}$/);
    expect(params.recovery_wrapped_key).toMatch(/^[A-Za-z0-9_-]{40,128}$/);
    expect(recoveryKey).toMatch(
      /^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/,
    );
  });

  test("password wrap round-trips and the key is non-extractable", async () => {
    const vault = await createVault(PASSWORD, FAST);
    const key = await unlockWithPassword(vault.params, PASSWORD);
    expect(key.extractable).toBe(false);
    expect(vault.key.extractable).toBe(false);
    const envelope = await encryptContent(vault.key, 7, "hello");
    expect(await decryptContent(key, 7, envelope)).toBe("hello");
  });

  test("wrong password is reported as such", async () => {
    const vault = await createVault(PASSWORD, FAST);
    await expect(
      unlockWithPassword(vault.params, "wrong password!!"),
    ).rejects.toBeInstanceOf(WrongPasswordError);
  });

  test("recovery key round-trips and sets a new password", async () => {
    const vault = await createVault(PASSWORD, FAST);
    const envelope = await encryptContent(vault.key, 1, "secret");
    const recovered = await recoverWithKey(
      vault.params,
      vault.recoveryKey,
      "a brand new password",
    );
    expect(await decryptContent(recovered.key, 1, envelope)).toBe("secret");
    const relocked = await unlockWithPassword(
      { ...vault.params, ...recovered.wrap },
      "a brand new password",
    );
    expect(await decryptContent(relocked, 1, envelope)).toBe("secret");
    await expect(
      unlockWithPassword({ ...vault.params, ...recovered.wrap }, PASSWORD),
    ).rejects.toBeInstanceOf(WrongPasswordError);
  });

  test("wrong recovery key is reported as such", async () => {
    const vault = await createVault(PASSWORD, FAST);
    const other = formatRecoveryKey(crypto.getRandomValues(new Uint8Array(32)));
    await expect(
      recoverWithKey(vault.params, other, "a brand new password"),
    ).rejects.toBeInstanceOf(WrongRecoveryKeyError);
  });

  test("change password can rotate the recovery key", async () => {
    const vault = await createVault(PASSWORD, FAST);
    const envelope = await encryptContent(vault.key, 3, "rotate");
    await expect(
      changePassword(vault.params, "not the password", "next password 123"),
    ).rejects.toBeInstanceOf(WrongPasswordError);
    const changed = await changePassword(
      vault.params,
      PASSWORD,
      "next password 123",
      { newRecoveryKey: true },
    );
    expect(changed.recoveryKey).toBeDefined();
    const next = { ...vault.params, ...changed.wrap };
    const key = await unlockWithPassword(next, "next password 123");
    expect(await decryptContent(key, 3, envelope)).toBe("rotate");
    await expect(
      recoverWithKey(next, vault.recoveryKey, "whatever password"),
    ).rejects.toBeInstanceOf(WrongRecoveryKeyError);
    const recovered = await recoverWithKey(
      next,
      changed.recoveryKey ?? "",
      "whatever password",
    );
    expect(await decryptContent(recovered.key, 3, envelope)).toBe("rotate");
  });

  test("change password without rotation keeps the recovery wrap", async () => {
    const vault = await createVault(PASSWORD, FAST);
    const changed = await changePassword(
      vault.params,
      PASSWORD,
      "next password 123",
    );
    expect(changed.recoveryKey).toBeUndefined();
    expect(changed.wrap).not.toHaveProperty("recovery_wrapped_key");
  });
});

describe("note envelopes", () => {
  test("uses the fv1. prefix and a fresh IV each time", async () => {
    const { key } = await createVault(PASSWORD, FAST);
    const first = await encryptContent(key, 5, "same text");
    const second = await encryptContent(key, 5, "same text");
    expect(first.startsWith(ENVELOPE_PREFIX)).toBe(true);
    expect(first).not.toBe(second);
    const iv = (value: string) =>
      toBase64Url(fromBase64Url(value.slice(4)).slice(0, 12));
    expect(iv(first)).not.toBe(iv(second));
    expect(first).not.toContain("same text");
  });

  test("round-trips unicode", async () => {
    const { key } = await createVault(PASSWORD, FAST);
    const text = "# Notes\n\nnaïve café 😀 — 日本語";
    expect(
      await decryptContent(key, 9, await encryptContent(key, 9, text)),
    ).toBe(text);
  });

  test("tampered ciphertext fails", async () => {
    const { key } = await createVault(PASSWORD, FAST);
    const envelope = await encryptContent(key, 2, "do not touch");
    const bytes = fromBase64Url(envelope.slice(4));
    bytes[bytes.length - 1] ^= 1;
    const tampered = ENVELOPE_PREFIX + toBase64Url(bytes);
    await expect(decryptContent(key, 2, tampered)).rejects.toBeInstanceOf(
      TamperedContentError,
    );
    await expect(decryptContent(key, 2, "plain text")).rejects.toBeInstanceOf(
      TamperedContentError,
    );
    await expect(decryptContent(key, 2, "fv1.!!!")).rejects.toBeInstanceOf(
      TamperedContentError,
    );
  });

  test("ciphertext swapped between notes fails", async () => {
    const { key } = await createVault(PASSWORD, FAST);
    const envelope = await encryptContent(key, 10, "note ten");
    await expect(decryptContent(key, 11, envelope)).rejects.toBeInstanceOf(
      TamperedContentError,
    );
  });

  test("another vault key cannot decrypt", async () => {
    const a = await createVault(PASSWORD, FAST);
    const b = await createVault(PASSWORD, FAST);
    const envelope = await encryptContent(a.key, 1, "mine");
    await expect(decryptContent(b.key, 1, envelope)).rejects.toBeInstanceOf(
      TamperedContentError,
    );
  });

  test("size limit applies to the ciphertext string", async () => {
    const { key } = await createVault(PASSWORD, FAST);
    const ok = await encryptContent(key, 1, "a".repeat(700_000));
    const big = await encryptContent(key, 1, "a".repeat(800_000));
    expect(exceedsEncryptedLimit(ok)).toBe(false);
    expect(exceedsEncryptedLimit(big)).toBe(true);
  });
});

describe("recovery key format", () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const formatted = formatRecoveryKey(bytes);

  test("formats as 13 groups of 4", () => {
    expect(formatted.split("-")).toHaveLength(13);
    expect(parseRecoveryKey(formatted)).toEqual(bytes);
  });

  test("tolerates lowercase, spaces and missing dashes", () => {
    expect(parseRecoveryKey(formatted.toLowerCase())).toEqual(bytes);
    expect(parseRecoveryKey(formatted.replace(/-/g, " "))).toEqual(bytes);
    expect(parseRecoveryKey(formatted.replace(/-/g, ""))).toEqual(bytes);
    expect(parseRecoveryKey(`  ${formatted.replace(/-/g, " - ")}  `)).toEqual(
      bytes,
    );
  });

  test("maps ambiguous letters", () => {
    const zeros = formatRecoveryKey(new Uint8Array(32));
    expect(parseRecoveryKey(zeros.replace(/0/g, "o"))).toEqual(
      new Uint8Array(32),
    );
    const sample = formatRecoveryKey(bytes);
    const confusable = sample.replace(/1/g, "l").replace(/0/g, "O");
    expect(parseRecoveryKey(confusable)).toEqual(bytes);
  });

  test("rejects wrong length or characters", () => {
    expect(() => parseRecoveryKey(formatted.slice(0, -1))).toThrow(
      InvalidRecoveryKeyError,
    );
    expect(() => parseRecoveryKey(`${formatted}0`)).toThrow(
      InvalidRecoveryKeyError,
    );
    expect(() => parseRecoveryKey(formatted.replace(/.$/, "U"))).toThrow(
      InvalidRecoveryKeyError,
    );
  });
});

describe("password strength", () => {
  test("short passwords are weak", () => {
    expect(passwordStrength("Ab1!").score).toBe(1);
  });

  test("long varied passwords are strong", () => {
    expect(passwordStrength("Tr0ub4dor&3-horse-staple").score).toBe(4);
  });
});
