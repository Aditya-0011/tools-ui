export const ENVELOPE_PREFIX = "fv1.";
export const PASSWORD_ITERATIONS = 600000;
export const RECOVERY_ITERATIONS = 100000;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_ENCRYPTED_BYTES = 1048576;
export const RECOVERY_KEY_BYTES = 32;

const IV_BYTES = 12;
const SALT_BYTES = 16;
const PASSWORD_AAD = "folio-vault:v1:password";
const RECOVERY_AAD = "folio-vault:v1:recovery";
const NOTE_AAD = "folio-note:v1:";
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const RECOVERY_KEY_CHARS = Math.ceil((RECOVERY_KEY_BYTES * 8) / 5);

export type VaultParams = {
  kdf_salt: string;
  kdf_iterations: number;
  wrapped_key: string;
  recovery_salt: string;
  recovery_iterations: number;
  recovery_wrapped_key: string;
};

export type StoredVault = VaultParams & { version: number };

export type PasswordWrap = Pick<
  VaultParams,
  "kdf_salt" | "kdf_iterations" | "wrapped_key"
>;

export type RecoveryWrap = Pick<
  VaultParams,
  "recovery_salt" | "recovery_iterations" | "recovery_wrapped_key"
>;

export class VaultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultError";
  }
}

export class WrongPasswordError extends VaultError {
  constructor() {
    super("Wrong password.");
    this.name = "WrongPasswordError";
  }
}

export class WrongRecoveryKeyError extends VaultError {
  constructor() {
    super("This recovery key doesn't match your encryption.");
    this.name = "WrongRecoveryKeyError";
  }
}

export class InvalidRecoveryKeyError extends VaultError {
  constructor() {
    super(
      `That isn't a valid recovery key. It has ${RECOVERY_KEY_CHARS} letters and digits.`,
    );
    this.name = "InvalidRecoveryKeyError";
  }
}

export class TamperedContentError extends VaultError {
  constructor() {
    super(
      "This note couldn't be decrypted. It was changed outside Folio or belongs to a different key.",
    );
    this.name = "TamperedContentError";
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) {
    throw new VaultError("Invalid base64url value");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  if (bytes.length !== RECOVERY_KEY_BYTES) throw new InvalidRecoveryKeyError();
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += CROCKFORD[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)?.join("-") ?? out;
}

export function parseRecoveryKey(input: string): Uint8Array<ArrayBuffer> {
  const cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
  if (cleaned.length !== RECOVERY_KEY_CHARS)
    throw new InvalidRecoveryKeyError();
  const bytes = new Uint8Array(RECOVERY_KEY_BYTES);
  let bits = 0;
  let value = 0;
  let index = 0;
  for (const char of cleaned) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) throw new InvalidRecoveryKeyError();
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      if (index < RECOVERY_KEY_BYTES) {
        bytes[index] = (value >>> (bits - 8)) & 0xff;
      }
      index += 1;
      bits -= 8;
    }
    value &= (1 << bits) - 1;
  }
  if (index !== RECOVERY_KEY_BYTES || value !== 0) {
    throw new InvalidRecoveryKeyError();
  }
  return bytes;
}

async function deriveKek(
  secret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    secret,
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function passwordBytes(password: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(password.normalize("NFC"));
}

async function seal(
  key: CryptoKey,
  plaintext: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = randomBytes(IV_BYTES);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(aad) },
      key,
      plaintext,
    ),
  );
  const out = new Uint8Array(IV_BYTES + sealed.length);
  out.set(iv);
  out.set(sealed, IV_BYTES);
  return out;
}

async function open(
  key: CryptoKey,
  blob: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (blob.length < IV_BYTES + 16) throw new VaultError("Blob too short");
  const iv = blob.slice(0, IV_BYTES);
  const sealed = blob.slice(IV_BYTES);
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(aad) },
      key,
      sealed,
    ),
  );
}

function importVaultKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

async function wrapWithPassword(
  raw: Uint8Array<ArrayBuffer>,
  password: string,
  iterations = PASSWORD_ITERATIONS,
): Promise<PasswordWrap> {
  const salt = randomBytes(SALT_BYTES);
  const kek = await deriveKek(passwordBytes(password), salt, iterations);
  return {
    kdf_salt: toBase64Url(salt),
    kdf_iterations: iterations,
    wrapped_key: toBase64Url(await seal(kek, raw, PASSWORD_AAD)),
  };
}

async function wrapWithRecovery(
  raw: Uint8Array<ArrayBuffer>,
  recovery: Uint8Array<ArrayBuffer>,
  iterations = RECOVERY_ITERATIONS,
): Promise<RecoveryWrap> {
  const salt = randomBytes(SALT_BYTES);
  const kek = await deriveKek(recovery, salt, iterations);
  return {
    recovery_salt: toBase64Url(salt),
    recovery_iterations: iterations,
    recovery_wrapped_key: toBase64Url(await seal(kek, raw, RECOVERY_AAD)),
  };
}

async function unwrapWithPassword(
  vault: PasswordWrap,
  password: string,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const kek = await deriveKek(
      passwordBytes(password),
      fromBase64Url(vault.kdf_salt),
      vault.kdf_iterations,
    );
    return await open(kek, fromBase64Url(vault.wrapped_key), PASSWORD_AAD);
  } catch {
    throw new WrongPasswordError();
  }
}

async function unwrapWithRecovery(
  vault: RecoveryWrap,
  recovery: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const kek = await deriveKek(
      recovery,
      fromBase64Url(vault.recovery_salt),
      vault.recovery_iterations,
    );
    return await open(
      kek,
      fromBase64Url(vault.recovery_wrapped_key),
      RECOVERY_AAD,
    );
  } catch {
    throw new WrongRecoveryKeyError();
  }
}

function newRecoverySecret() {
  const bytes = randomBytes(RECOVERY_KEY_BYTES);
  return { bytes, formatted: formatRecoveryKey(bytes) };
}

export async function createVault(
  password: string,
  iterations: { password?: number; recovery?: number } = {},
): Promise<{ params: VaultParams; recoveryKey: string; key: CryptoKey }> {
  const generated = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", generated));
  const recovery = newRecoverySecret();
  try {
    const [passwordWrap, recoveryWrap, key] = await Promise.all([
      wrapWithPassword(raw, password, iterations.password),
      wrapWithRecovery(raw, recovery.bytes, iterations.recovery),
      importVaultKey(raw),
    ]);
    return {
      params: { ...passwordWrap, ...recoveryWrap },
      recoveryKey: recovery.formatted,
      key,
    };
  } finally {
    raw.fill(0);
    recovery.bytes.fill(0);
  }
}

export async function unlockWithPassword(
  vault: PasswordWrap,
  password: string,
): Promise<CryptoKey> {
  const raw = await unwrapWithPassword(vault, password);
  try {
    return await importVaultKey(raw);
  } finally {
    raw.fill(0);
  }
}

export async function recoverWithKey(
  vault: RecoveryWrap,
  recoveryKey: string,
  newPassword: string,
): Promise<{ key: CryptoKey; wrap: PasswordWrap }> {
  const recovery = parseRecoveryKey(recoveryKey);
  const raw = await unwrapWithRecovery(vault, recovery).finally(() =>
    recovery.fill(0),
  );
  try {
    const [wrap, key] = await Promise.all([
      wrapWithPassword(raw, newPassword),
      importVaultKey(raw),
    ]);
    return { key, wrap };
  } finally {
    raw.fill(0);
  }
}

export async function changePassword(
  vault: PasswordWrap,
  currentPassword: string,
  newPassword: string,
  { newRecoveryKey = false }: { newRecoveryKey?: boolean } = {},
): Promise<{
  key: CryptoKey;
  wrap: PasswordWrap & Partial<RecoveryWrap>;
  recoveryKey?: string;
}> {
  const raw = await unwrapWithPassword(vault, currentPassword);
  const recovery = newRecoveryKey ? newRecoverySecret() : null;
  try {
    const [passwordWrap, recoveryWrap, key] = await Promise.all([
      wrapWithPassword(raw, newPassword),
      recovery ? wrapWithRecovery(raw, recovery.bytes) : null,
      importVaultKey(raw),
    ]);
    return {
      key,
      wrap: { ...passwordWrap, ...recoveryWrap },
      recoveryKey: recovery?.formatted,
    };
  } finally {
    raw.fill(0);
    recovery?.bytes.fill(0);
  }
}

export function isEncryptedEnvelope(content: string): boolean {
  return content.startsWith(ENVELOPE_PREFIX);
}

export async function encryptContent(
  key: CryptoKey,
  noteId: number,
  plaintext: string,
): Promise<string> {
  const sealed = await seal(key, encoder.encode(plaintext), NOTE_AAD + noteId);
  return ENVELOPE_PREFIX + toBase64Url(sealed);
}

export async function decryptContent(
  key: CryptoKey,
  noteId: number,
  content: string,
): Promise<string> {
  if (!isEncryptedEnvelope(content)) throw new TamperedContentError();
  try {
    const blob = fromBase64Url(content.slice(ENVELOPE_PREFIX.length));
    return decoder.decode(await open(key, blob, NOTE_AAD + noteId));
  } catch {
    throw new TamperedContentError();
  }
}

export function exceedsEncryptedLimit(envelope: string): boolean {
  return envelope.length > MAX_ENCRYPTED_BYTES;
}

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
};

export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "" };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) =>
    re.test(password),
  ).length;
  const unique = new Set(password).size;
  let points = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) points += 1;
  if (password.length >= 16) points += 1;
  if (password.length >= 20) points += 1;
  if (classes >= 3) points += 1;
  if (unique < Math.min(6, password.length / 2)) points = Math.min(points, 1);
  if (password.length < MIN_PASSWORD_LENGTH) points = 0;
  const score = Math.min(4, Math.max(1, points)) as PasswordStrength["score"];
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  return { score, label: labels[score] };
}
