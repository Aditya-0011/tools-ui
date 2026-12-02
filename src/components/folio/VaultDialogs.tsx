import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  ArrowRight,
  Copy,
  Download,
  LockKeyholeOpen,
  Save,
  ShieldAlert,
  X,
} from "lucide-react";

import { describeError } from "@/api/handler";
import {
  refetchVault,
  withLatestVault,
  useResetVault,
  useSetupVault,
  useUpdateVault,
  useVault,
} from "@/api/vault";
import { useFolio } from "@/hooks/use-folio";
import { FetchError } from "@/lib/errors";
import {
  MIN_PASSWORD_LENGTH,
  VaultError,
  changePassword,
  createVault,
  passwordStrength,
  recoverWithKey,
  unlockWithPassword,
  type VaultParams,
} from "@/lib/folio/vault";
import { unlockVault } from "@/lib/folio/vault-session";
import type { NoteVault, UpdateNoteVaultRequest } from "@/lib/folio/types";
import {
  destructiveButtonClass,
  destructiveDialogClass,
  dialogClass,
  inputClass,
  cancelButtonClass,
  submitButtonClass,
} from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PasswordInput } from "@/components/PasswordInput";

const toErrors = (message: string | null | undefined) =>
  message ? [{ message }] : [];

const CHANGED_ELSEWHERE =
  "Your encryption settings changed in another session. Try again.";

const RESET_ELSEWHERE = "Encryption was reset in another session.";

const meterTone = [
  "bg-white/10",
  "bg-red-500",
  "bg-amber-400",
  "bg-violet-400",
  "bg-emerald-400",
];

function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  const short = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  return (
    <div className="flex items-center gap-3">
      <div aria-hidden="true" className="grid flex-1 grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1 rounded-full transition-colors duration-150",
              step <= score ? meterTone[score] : "bg-white/10",
            )}
          />
        ))}
      </div>
      <p
        aria-live="polite"
        className="text-muted-foreground w-36 shrink-0 text-right text-xs tabular-nums"
      >
        {short
          ? `${MIN_PASSWORD_LENGTH - password.length} more characters`
          : label
            ? `Strength: ${label}`
            : `At least ${MIN_PASSWORD_LENGTH} characters`}
      </p>
    </div>
  );
}

function validateNewPassword(password: string, confirm: string) {
  const errors: { password?: string; confirm?: string } = {};
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  } else if (password !== confirm) {
    errors.confirm = "Passwords don't match";
  }
  return errors;
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  autoComplete,
  disabled,
  description,
  inputRef,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
  description?: ReactNode;
  inputRef?: React.Ref<HTMLInputElement>;
  children?: ReactNode;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <PasswordInput
        ref={inputRef}
        id={id}
        name={id}
        value={value}
        autoComplete={autoComplete}
        spellCheck={false}
        autoCapitalize="none"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!!error}
        aria-describedby={description ? `${id}-hint` : undefined}
        disabled={disabled}
      />
      {children}
      {description && (
        <FieldDescription id={`${id}-hint`}>{description}</FieldDescription>
      )}
      <FieldError errors={toErrors(error)} />
    </Field>
  );
}

function downloadRecoveryKey(recoveryKey: string) {
  const text = `Folio recovery key\n\n${recoveryKey}\n\nKeep this somewhere safe. It is the only way to reset your encryption password.\n`;
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "folio-recovery-key.txt";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function RecoveryKeyPanel({
  recoveryKey,
  saved,
  onSavedChange,
  disabled,
}: {
  recoveryKey: string;
  saved: boolean;
  onSavedChange: (saved: boolean) => void;
  disabled: boolean;
}) {
  const ids = useId();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      toast.success("Recovery key copied");
    } catch {
      toast.error("Couldn't copy. Select the key and copy it manually.");
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 border-y border-white/10 py-3">
        <p id={`${ids}-label`} className="text-xs font-medium text-neutral-400">
          Recovery key
        </p>
        <p
          aria-labelledby={`${ids}-label`}
          translate="no"
          className="font-mono text-sm leading-relaxed tracking-wide wrap-break-word text-violet-200 select-all"
        >
          {recoveryKey}
        </p>
        <div className="-ml-2 flex flex-wrap gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-md text-neutral-300 hover:bg-white/5 hover:text-violet-300"
            onClick={() => void copy()}
          >
            <Copy data-icon="inline-start" aria-hidden="true" />
            Copy
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-md text-neutral-300 hover:bg-white/5 hover:text-violet-300"
            onClick={() => downloadRecoveryKey(recoveryKey)}
          >
            <Download data-icon="inline-start" aria-hidden="true" />
            Download .txt
          </Button>
        </div>
      </div>
      <Field orientation="horizontal">
        <Checkbox
          id={`${ids}-saved`}
          name="recovery-saved"
          checked={saved}
          disabled={disabled}
          onCheckedChange={(checked) => onSavedChange(checked === true)}
          className="data-checked:border-violet-500 data-checked:bg-violet-500 data-checked:text-white"
        />
        <FieldLabel htmlFor={`${ids}-saved`} className="font-normal">
          I&apos;ve saved my recovery key somewhere safe
        </FieldLabel>
      </Field>
    </div>
  );
}

function VaultDialog({
  pending,
  onClose,
  destructive,
  children,
}: {
  pending: boolean;
  onClose: () => void;
  destructive?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        className={cn(
          destructive ? destructiveDialogClass : dialogClass,
          "sm:max-w-md",
        )}
        showCloseButton={false}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

function CancelButton({ disabled }: { disabled: boolean }) {
  return (
    <DialogClose
      render={
        <Button
          type="button"
          variant="outline"
          className={cancelButtonClass}
          disabled={disabled}
        />
      }
    >
      <X className="size-4" aria-hidden="true" />
      Cancel
    </DialogClose>
  );
}

function submitForm(handler: () => Promise<void>) {
  return (event: FormEvent) => {
    event.preventDefault();
    void handler();
  };
}

export function SetupVaultDialog({
  after,
}: {
  after?: (key: CryptoKey) => void;
}) {
  const { userId, closeDialog, openDialog } = useFolio();
  const queryClient = useQueryClient();
  const setup = useSetupVault(userId);
  const ids = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{
    password?: string;
    confirm?: string;
  }>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{
    params: VaultParams;
    recoveryKey: string;
    key: CryptoKey;
  } | null>(null);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const pending = busy || setup.isPending;

  const generate = async () => {
    const found = validateNewPassword(password, confirm);
    setErrors(found);
    if (found.password) return passwordRef.current?.focus();
    if (found.confirm) return confirmRef.current?.focus();
    setBusy(true);
    try {
      setCreated(await createVault(password));
      setPassword("");
      setConfirm("");
    } catch (error) {
      setFailure(describeError(error));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!created || !saved) return;
    setFailure(null);
    try {
      await setup.mutateAsync(created.params);
      unlockVault(userId, created.key);
      toast.success("Encryption is on");
      closeDialog();
      after?.(created.key);
    } catch (error) {
      if (error instanceof FetchError && error.status === 409) {
        void refetchVault(queryClient, userId);
        toast.error(
          "Encryption was already set up in another session. Unlock with that password.",
        );
        openDialog({ type: "vault-unlock", after });
        return;
      }
      setFailure(describeError(error));
    }
  };

  if (created) {
    return (
      <VaultDialog pending={pending} onClose={closeDialog}>
        <form
          noValidate
          className="grid gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void finish();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              Save your <span className="text-violet-400">recovery key</span>
            </DialogTitle>
            <DialogDescription>
              If you forget your password, this key is the only way back in.
              It&apos;s shown once and can&apos;t be recovered later.
            </DialogDescription>
          </DialogHeader>
          <RecoveryKeyPanel
            recoveryKey={created.recoveryKey}
            saved={saved}
            onSavedChange={setSaved}
            disabled={pending}
          />
          {failure && (
            <p role="alert" className="text-sm text-red-400">
              {failure}
            </p>
          )}
          <DialogFooter>
            <CancelButton disabled={pending} />
            <Button
              type="submit"
              disabled={pending || !saved}
              className={submitButtonClass}
            >
              <Save className="size-4" aria-hidden="true" />
              {setup.isPending ? "Turning On…" : "Turn On Encryption"}
            </Button>
          </DialogFooter>
        </form>
      </VaultDialog>
    );
  }

  return (
    <VaultDialog pending={pending} onClose={closeDialog}>
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void generate();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            Set up <span className="text-violet-400">encrypted notes</span>
          </DialogTitle>
          <DialogDescription>
            Encrypted notes are locked in this browser with a password only you
            know. The server never sees it, so nobody can reset it for you.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <PasswordField
            id={`${ids}-password`}
            label="Encryption password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
            autoComplete="new-password"
            disabled={pending}
            inputRef={passwordRef}
          >
            <StrengthMeter password={password} />
          </PasswordField>
          <PasswordField
            id={`${ids}-confirm`}
            label="Confirm password"
            value={confirm}
            onChange={(value) => {
              setConfirm(value);
              setErrors((prev) => ({ ...prev, confirm: undefined }));
            }}
            error={errors.confirm}
            autoComplete="new-password"
            disabled={pending}
            inputRef={confirmRef}
          />
        </FieldGroup>
        {failure && (
          <p role="alert" className="text-sm text-red-400">
            {failure}
          </p>
        )}
        <DialogFooter>
          <CancelButton disabled={pending} />
          <Button
            type="submit"
            disabled={pending}
            className={submitButtonClass}
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            {busy ? "Creating Keys…" : "Continue"}
          </Button>
        </DialogFooter>
      </form>
    </VaultDialog>
  );
}

function updateFailure(
  error: unknown,
  queryClient: ReturnType<typeof useQueryClient>,
  userId: number,
): string {
  if (error instanceof FetchError) {
    if (error.status === 409) {
      void refetchVault(queryClient, userId);
      return CHANGED_ELSEWHERE;
    }
    if (error.status === 404) {
      void refetchVault(queryClient, userId);
      return RESET_ELSEWHERE;
    }
  }
  return describeError(error);
}

export function UnlockVaultDialog({
  after,
}: {
  after?: (key: CryptoKey) => void;
}) {
  const { userId, closeDialog } = useFolio();
  const queryClient = useQueryClient();
  const { vault } = useVault(userId);
  const update = useUpdateVault(userId);
  const ids = useId();
  const [useRecovery, setUseRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{
    password?: string;
    recovery?: string;
    newPassword?: string;
    confirm?: string;
  }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const recoveryRef = useRef<HTMLInputElement>(null);
  const newPasswordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const pending = busy || update.isPending;

  const done = (key: CryptoKey, message: string) => {
    unlockVault(userId, key);
    toast.success(message);
    closeDialog();
    after?.(key);
  };

  const unlock = async (current: NoteVault) => {
    if (!password) {
      setErrors({ password: "Enter your encryption password" });
      passwordRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const { result: key } = await withLatestVault(
        queryClient,
        userId,
        current,
        (latest) => unlockWithPassword(latest, password),
      );
      done(key, "Encrypted notes unlocked");
    } catch (error) {
      setPassword("");
      setErrors({
        password:
          error instanceof VaultError ? error.message : describeError(error),
      });
      passwordRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const recover = async (current: NoteVault) => {
    if (!recoveryKey.trim()) {
      setErrors({ recovery: "Enter your recovery key" });
      recoveryRef.current?.focus();
      return;
    }
    const found = validateNewPassword(newPassword, confirm);
    setErrors({ newPassword: found.password, confirm: found.confirm });
    if (found.password) return newPasswordRef.current?.focus();
    if (found.confirm) return confirmRef.current?.focus();
    setBusy(true);
    try {
      let result: Awaited<ReturnType<typeof recoverWithKey>>;
      let used = current;
      try {
        const attempt = await withLatestVault(
          queryClient,
          userId,
          current,
          (latest) => recoverWithKey(latest, recoveryKey, newPassword),
        );
        result = attempt.result;
        used = attempt.vault;
      } catch (error) {
        setErrors({
          recovery:
            error instanceof VaultError ? error.message : describeError(error),
        });
        recoveryRef.current?.focus();
        return;
      }
      const request: UpdateNoteVaultRequest = {
        version: used.version,
        ...result.wrap,
      };
      await update.mutateAsync(request);
      done(result.key, "Password reset. Encrypted notes unlocked");
    } catch (error) {
      setFailure(updateFailure(error, queryClient, userId));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setFailure(null);
    if (!vault) {
      setFailure(RESET_ELSEWHERE);
      return;
    }
    if (useRecovery) await recover(vault);
    else await unlock(vault);
  };

  return (
    <VaultDialog pending={pending} onClose={closeDialog}>
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            Unlock <span className="text-violet-400">encrypted notes</span>
          </DialogTitle>
          <DialogDescription>
            {useRecovery
              ? "Enter your recovery key and choose a new password. Your recovery key keeps working afterwards."
              : "Notes stay unlocked in this tab until you lock them, close the tab, or after 15 minutes without activity."}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {useRecovery ? (
            <>
              <Field data-invalid={!!errors.recovery}>
                <FieldLabel htmlFor={`${ids}-recovery`}>
                  Recovery key
                </FieldLabel>
                <Input
                  ref={recoveryRef}
                  id={`${ids}-recovery`}
                  name="recovery-key"
                  value={recoveryKey}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="XXXX-XXXX-XXXX-…"
                  onChange={(event) => {
                    setRecoveryKey(event.target.value);
                    setErrors((prev) => ({ ...prev, recovery: undefined }));
                  }}
                  aria-invalid={!!errors.recovery}
                  disabled={pending}
                  className={cn(inputClass, "font-mono")}
                />
                <FieldError errors={toErrors(errors.recovery)} />
              </Field>
              <PasswordField
                id={`${ids}-new`}
                label="New password"
                value={newPassword}
                onChange={(value) => {
                  setNewPassword(value);
                  setErrors((prev) => ({ ...prev, newPassword: undefined }));
                }}
                error={errors.newPassword}
                autoComplete="new-password"
                disabled={pending}
                inputRef={newPasswordRef}
              >
                <StrengthMeter password={newPassword} />
              </PasswordField>
              <PasswordField
                id={`${ids}-confirm`}
                label="Confirm new password"
                value={confirm}
                onChange={(value) => {
                  setConfirm(value);
                  setErrors((prev) => ({ ...prev, confirm: undefined }));
                }}
                error={errors.confirm}
                autoComplete="new-password"
                disabled={pending}
                inputRef={confirmRef}
              />
            </>
          ) : (
            <PasswordField
              id={`${ids}-password`}
              label="Encryption password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
              autoComplete="current-password"
              disabled={pending}
              inputRef={passwordRef}
            />
          )}
          <Field orientation="horizontal">
            <Switch
              id={`${ids}-use-recovery`}
              checked={useRecovery}
              disabled={pending}
              onCheckedChange={(checked) => {
                setUseRecovery(checked);
                setErrors({});
                setFailure(null);
              }}
              className="data-checked:border-violet-500 data-checked:bg-violet-500"
            />
            <FieldLabel
              htmlFor={`${ids}-use-recovery`}
              className="font-normal text-neutral-300"
            >
              Forgot it? Use recovery key
            </FieldLabel>
          </Field>
        </FieldGroup>
        {failure && (
          <p role="alert" className="text-sm text-red-400">
            {failure}
          </p>
        )}
        <DialogFooter>
          <CancelButton disabled={pending} />
          <Button
            type="submit"
            disabled={pending}
            className={submitButtonClass}
          >
            <LockKeyholeOpen className="size-4" aria-hidden="true" />
            {pending
              ? "Unlocking…"
              : useRecovery
                ? "Reset Password & Unlock"
                : "Unlock"}
          </Button>
        </DialogFooter>
      </form>
    </VaultDialog>
  );
}

export function ChangePasswordDialog() {
  const { userId, closeDialog } = useFolio();
  const queryClient = useQueryClient();
  const { vault } = useVault(userId);
  const update = useUpdateVault(userId);
  const ids = useId();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [rotate, setRotate] = useState(false);
  const [errors, setErrors] = useState<{
    current?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingSave, setPendingSave] = useState<{
    request: UpdateNoteVaultRequest;
    key: CryptoKey;
    recoveryKey: string;
  } | null>(null);
  const [saved, setSaved] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const pending = busy || update.isPending;

  const commit = async (request: UpdateNoteVaultRequest, key: CryptoKey) => {
    try {
      await update.mutateAsync(request);
      unlockVault(userId, key);
      toast.success(
        request.recovery_wrapped_key
          ? "Password and recovery key changed"
          : "Password changed",
      );
      closeDialog();
    } catch (error) {
      setFailure(updateFailure(error, queryClient, userId));
    }
  };

  const submit = async () => {
    setFailure(null);
    if (!vault) {
      setFailure(RESET_ELSEWHERE);
      return;
    }
    const found = validateNewPassword(password, confirm);
    const next = {
      current: current ? undefined : "Enter your current password",
      ...found,
    };
    setErrors(next);
    if (next.current) return currentRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();
    if (next.confirm) return confirmRef.current?.focus();
    setBusy(true);
    try {
      let result: Awaited<ReturnType<typeof changePassword>>;
      let used = vault;
      try {
        const attempt = await withLatestVault(
          queryClient,
          userId,
          vault,
          (latest) =>
            changePassword(latest, current, password, {
              newRecoveryKey: rotate,
            }),
        );
        result = attempt.result;
        used = attempt.vault;
      } catch (error) {
        setCurrent("");
        setErrors({
          current:
            error instanceof VaultError ? error.message : describeError(error),
        });
        currentRef.current?.focus();
        return;
      }
      const request: UpdateNoteVaultRequest = {
        version: used.version,
        ...result.wrap,
      };
      if (result.recoveryKey) {
        setPendingSave({
          request,
          key: result.key,
          recoveryKey: result.recoveryKey,
        });
        return;
      }
      await commit(request, result.key);
    } finally {
      setBusy(false);
    }
  };

  if (pendingSave) {
    return (
      <VaultDialog pending={pending} onClose={closeDialog}>
        <form
          noValidate
          className="grid gap-6"
          onSubmit={submitForm(async () => {
            setFailure(null);
            if (saved) await commit(pendingSave.request, pendingSave.key);
          })}
        >
          <DialogHeader>
            <DialogTitle>
              Save your new{" "}
              <span className="text-violet-400">recovery key</span>
            </DialogTitle>
            <DialogDescription>
              Your old recovery key stops working once you save. This new key is
              shown once.
            </DialogDescription>
          </DialogHeader>
          <RecoveryKeyPanel
            recoveryKey={pendingSave.recoveryKey}
            saved={saved}
            onSavedChange={setSaved}
            disabled={pending}
          />
          {failure && (
            <p role="alert" className="text-sm text-red-400">
              {failure}
            </p>
          )}
          <DialogFooter>
            <CancelButton disabled={pending} />
            <Button
              type="submit"
              disabled={pending || !saved}
              className={submitButtonClass}
            >
              <Save className="size-4" aria-hidden="true" />
              {pending ? "Saving…" : "Save New Password"}
            </Button>
          </DialogFooter>
        </form>
      </VaultDialog>
    );
  }

  return (
    <VaultDialog pending={pending} onClose={closeDialog}>
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            Change <span className="text-violet-400">encryption password</span>
          </DialogTitle>
          <DialogDescription>
            Your notes stay as they are. Only the password that unlocks them
            changes.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <PasswordField
            id={`${ids}-current`}
            label="Current password"
            value={current}
            onChange={(value) => {
              setCurrent(value);
              setErrors((prev) => ({ ...prev, current: undefined }));
            }}
            error={errors.current}
            autoComplete="current-password"
            disabled={pending}
            inputRef={currentRef}
          />
          <PasswordField
            id={`${ids}-new`}
            label="New password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
            autoComplete="new-password"
            disabled={pending}
            inputRef={passwordRef}
          >
            <StrengthMeter password={password} />
          </PasswordField>
          <PasswordField
            id={`${ids}-confirm`}
            label="Confirm new password"
            value={confirm}
            onChange={(value) => {
              setConfirm(value);
              setErrors((prev) => ({ ...prev, confirm: undefined }));
            }}
            error={errors.confirm}
            autoComplete="new-password"
            disabled={pending}
            inputRef={confirmRef}
          />
          <Field orientation="horizontal">
            <Checkbox
              id={`${ids}-rotate`}
              name="rotate-recovery"
              checked={rotate}
              disabled={pending}
              onCheckedChange={(checked) => setRotate(checked === true)}
              className="data-checked:border-violet-500 data-checked:bg-violet-500 data-checked:text-white"
            />
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor={`${ids}-rotate`} className="font-normal">
                Also generate a new recovery key
              </FieldLabel>
              <FieldDescription className="text-xs">
                The old recovery key stops working.
              </FieldDescription>
            </div>
          </Field>
        </FieldGroup>
        {failure && (
          <p role="alert" className="text-sm text-red-400">
            {failure}
          </p>
        )}
        <DialogFooter>
          <CancelButton disabled={pending} />
          <Button
            type="submit"
            disabled={pending}
            className={submitButtonClass}
          >
            <Save className="size-4" aria-hidden="true" />
            {pending ? "Saving…" : rotate ? "Continue" : "Change Password"}
          </Button>
        </DialogFooter>
      </form>
    </VaultDialog>
  );
}

const CONFIRM_WORD = "delete";

export function ResetVaultDialog() {
  const { userId, list, closeDialog, selectedNoteId, notesById, openFolder } =
    useFolio();
  const queryClient = useQueryClient();
  const reset = useResetVault(userId);
  const ids = useId();
  const [word, setWord] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const count = list.notes.filter((note) => note.encrypted).length;
  const label = count === 1 ? "1 encrypted note" : `${count} encrypted notes`;
  const confirmed = word.trim().toLowerCase() === CONFIRM_WORD;

  const submit = async () => {
    if (!confirmed) return;
    setFailure(null);
    const selected =
      selectedNoteId !== null ? notesById.get(selectedNoteId) : undefined;
    try {
      await reset.mutateAsync();
      toast.success(
        count > 0 ? `Encryption reset. Deleted ${label}.` : "Encryption reset",
      );
      closeDialog();
      if (selected?.encrypted) openFolder(selected.folder);
    } catch (error) {
      if (error instanceof FetchError && error.status === 412) {
        setFailure(
          "An encrypted note is being edited in another session. Close it there, or wait a few minutes for its edit lock to expire, then try again.",
        );
        return;
      }
      if (error instanceof FetchError && error.status === 404) {
        void refetchVault(queryClient, userId);
        toast.success("Encryption was already reset");
        closeDialog();
        return;
      }
      setFailure(describeError(error));
    }
  };

  return (
    <VaultDialog pending={reset.isPending} onClose={closeDialog} destructive>
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogHeader>
          <DialogTitle>Reset encryption?</DialogTitle>
          <DialogDescription>
            This permanently deletes{" "}
            <span className="font-medium text-red-400">{label}</span> and
            removes your encryption password and recovery key. Notes that
            aren&apos;t encrypted stay as they are. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor={`${ids}-word`}>
            Type <span className="font-mono text-red-400">{CONFIRM_WORD}</span>{" "}
            to confirm
          </FieldLabel>
          <Input
            id={`${ids}-word`}
            name="confirm-reset"
            value={word}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => setWord(event.target.value)}
            disabled={reset.isPending}
            className={cn(
              inputClass,
              "focus-visible:border-red-500 focus-visible:ring-red-500",
            )}
          />
        </Field>
        {failure && (
          <p role="alert" className="text-sm text-red-400">
            {failure}
          </p>
        )}
        <DialogFooter>
          <CancelButton disabled={reset.isPending} />
          <Button
            type="submit"
            disabled={reset.isPending || !confirmed}
            className={destructiveButtonClass}
          >
            <ShieldAlert className="size-4" aria-hidden="true" />
            {reset.isPending ? "Resetting…" : "Reset Encryption"}
          </Button>
        </DialogFooter>
      </form>
    </VaultDialog>
  );
}
