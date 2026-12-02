import { authStore } from "@/lib/auth";
import { broadcastVaultLock, onVaultLockBroadcast } from "@/lib/folio/presence";

export const AUTO_LOCK_MS = 15 * 60 * 1000;
const CHECK_INTERVAL_MS = 10_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];

export type VaultSession = { userId: number; key: CryptoKey; epoch: number };

export type LockOptions = { broadcast?: boolean; keepDrafts?: boolean };

type LockHandler = (
  session: VaultSession,
  options: { keepDrafts: boolean },
) => Promise<void> | void;

let session: VaultSession | null = null;
let epoch = 0;
let lastActivity = 0;
let timer: number | null = null;
let locking: Promise<void> | null = null;
const listeners = new Set<() => void>();
const lockHandlers = new Set<LockHandler>();

function emit() {
  for (const listener of listeners) listener();
}

function expired() {
  return Date.now() - lastActivity >= AUTO_LOCK_MS;
}

function onActivity() {
  if (!session) return;
  if (expired()) {
    void lockVault();
    return;
  }
  lastActivity = Date.now();
}

function onVisibility() {
  if (document.visibilityState === "visible") onActivity();
}

function startTracking() {
  lastActivity = Date.now();
  if (timer !== null) return;
  for (const name of ACTIVITY_EVENTS) {
    window.addEventListener(name, onActivity, { capture: true, passive: true });
  }
  document.addEventListener("visibilitychange", onVisibility);
  timer = window.setInterval(() => {
    if (session && expired()) void lockVault();
  }, CHECK_INTERVAL_MS);
}

function stopTracking() {
  if (timer === null) return;
  for (const name of ACTIVITY_EVENTS) {
    window.removeEventListener(name, onActivity, { capture: true });
  }
  document.removeEventListener("visibilitychange", onVisibility);
  window.clearInterval(timer);
  timer = null;
}

export function unlockVault(userId: number, key: CryptoKey) {
  epoch += 1;
  session = { userId, key, epoch };
  startTracking();
  emit();
}

export function lockVault({
  broadcast = true,
  keepDrafts = true,
}: LockOptions = {}) {
  const current = session;
  if (!current) return locking ?? Promise.resolve();
  locking ??= (async () => {
    await Promise.allSettled(
      [...lockHandlers].map(async (handler) =>
        handler(current, { keepDrafts }),
      ),
    );
    if (session === current) {
      session = null;
      stopTracking();
      emit();
    }
    if (broadcast) broadcastVaultLock(current.userId);
  })().finally(() => {
    locking = null;
  });
  return locking;
}

export function getVaultKey(userId: number): CryptoKey | null {
  return session && session.userId === userId ? session.key : null;
}

export function onBeforeVaultLock(handler: LockHandler) {
  lockHandlers.add(handler);
  return () => {
    lockHandlers.delete(handler);
  };
}

export const vaultSessionStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => session,
};

onVaultLockBroadcast((userId) => {
  if (session?.userId === userId) void lockVault({ broadcast: false });
});

authStore.subscribe(() => {
  if (!session) return;
  const { identity } = authStore.getSnapshot();
  if (!identity || identity.user_id !== session.userId) {
    void lockVault({ broadcast: false, keepDrafts: false });
  }
});
