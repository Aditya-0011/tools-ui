import { deepEqual, useBlocker } from "@tanstack/react-router";

import { PencilLine, Trash2 } from "lucide-react";

import {
  cancelButtonClass,
  destructiveButtonClass,
  destructiveDialogClass,
} from "@/lib/styles";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function LeaveGuard({
  when,
  onDiscard,
}: {
  when: boolean;
  onDiscard: () => void;
}) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) =>
      when &&
      (current.pathname !== next.pathname ||
        !deepEqual(current.search, next.search)),
    enableBeforeUnload: when,
    disabled: !when,
    withResolver: true,
  });
  const open = blocker.status === "blocked";

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && blocker.status === "blocked") blocker.reset();
      }}
    >
      <AlertDialogContent className={destructiveDialogClass}>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>
            You have unsaved changes in this note. Leaving discards them and
            releases the edit lock.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={cancelButtonClass}>
            <PencilLine className="size-4" aria-hidden="true" />
            Keep Editing
          </AlertDialogCancel>
          <AlertDialogAction
            className={destructiveButtonClass}
            onClick={() => {
              onDiscard();
              if (blocker.status === "blocked") blocker.proceed();
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Discard Changes
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
