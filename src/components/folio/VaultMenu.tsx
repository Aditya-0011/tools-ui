import {
  CircleHelp,
  KeyRound,
  LockKeyhole,
  LockKeyholeOpen,
  ShieldAlert,
} from "lucide-react";

import { useVault } from "@/api/vault";
import { useFolio } from "@/hooks/use-folio";
import { lockVault } from "@/lib/folio/vault-session";
import { quietActionClass } from "@/lib/styles";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/IconTooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const STATUS_LABEL = {
  loading: "Checking encryption…",
  error: "Encryption status unavailable",
  none: "Encryption not set up",
  locked: "Encrypted notes locked",
  unlocked: "Encrypted notes unlocked",
} as const;

export function VaultMenu() {
  const { userId, openDialog } = useFolio();
  const { status } = useVault(userId);
  const unlocked = status === "unlocked";
  const Icon = unlocked ? LockKeyholeOpen : LockKeyhole;

  return (
    <DropdownMenu>
      <IconTooltip label={STATUS_LABEL[status]}>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Encryption: ${STATUS_LABEL[status]}`}
              className={cn(quietActionClass, unlocked && "text-violet-300")}
            />
          }
        >
          <Icon aria-hidden="true" />
        </DropdownMenuTrigger>
      </IconTooltip>
      <DropdownMenuContent align="end" className="w-56 rounded-md">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
            {STATUS_LABEL[status]}
          </DropdownMenuLabel>
          {status === "none" && (
            <DropdownMenuItem
              className="rounded-md"
              onClick={() => openDialog({ type: "vault-setup" })}
            >
              <KeyRound aria-hidden="true" />
              Set Up Encryption
            </DropdownMenuItem>
          )}
          {status === "locked" && (
            <DropdownMenuItem
              className="rounded-md"
              onClick={() => openDialog({ type: "vault-unlock" })}
            >
              <LockKeyholeOpen aria-hidden="true" />
              Unlock
            </DropdownMenuItem>
          )}
          {unlocked && (
            <>
              <DropdownMenuItem
                className="rounded-md"
                onClick={() => void lockVault()}
              >
                <LockKeyhole aria-hidden="true" />
                Lock Now
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-md"
                onClick={() => openDialog({ type: "vault-change-password" })}
              >
                <KeyRound aria-hidden="true" />
                Change Password
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem
            className="rounded-md"
            onClick={() => openDialog({ type: "help" })}
          >
            <CircleHelp aria-hidden="true" />
            About Encrypted Notes
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {(status === "locked" || unlocked) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                variant="destructive"
                className="rounded-md"
                onClick={() => openDialog({ type: "vault-reset" })}
              >
                <ShieldAlert aria-hidden="true" />
                Reset Encryption
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
