'use client';

/**
 * useConfirmDestructive (Task 15-e)
 *
 * Wires the `confirmDestructive` UserPreferences flag into actual UI behavior.
 *
 * Returns a `confirm` function and a `dialog` element. Callers wrap their
 * destructive action with `confirm(action, { title, description, … })`:
 *
 *   - If the user's `confirmDestructive` preference is `true`  → an AlertDialog
 *     opens with the provided title/description; the action only runs on
 *     "confirm".
 *   - If the user's `confirmDestructive` preference is `false` → the action
 *     runs immediately (no dialog).
 *
 * The caller MUST render `{dialog}` somewhere in their JSX (typically at the
 * end of the component return, near other portals/overlays). The dialog is a
 * single AlertDialog instance reused across all calls in the same component,
 * so only one dialog is needed even if multiple destructive actions exist.
 */

import * as React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { usePreferences } from '@/hooks/use-preferences';

export interface ConfirmDestructiveOptions {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
}

export interface UseConfirmDestructiveResult {
  confirm: (action: () => void, options: ConfirmDestructiveOptions) => void;
  dialog: React.ReactElement;
}

export function useConfirmDestructive(): UseConfirmDestructiveResult {
  const confirmDestructive = usePreferences().confirmDestructive;

  const [open, setOpen] = React.useState(false);
  const [options, setOptions] = React.useState<ConfirmDestructiveOptions | null>(null);
  // We keep the pending action in a ref so it survives re-renders without
  // causing the AlertDialog to re-mount.
  const pendingActionRef = React.useRef<(() => void) | null>(null);

  const confirm = React.useCallback(
    (action: () => void, opts: ConfirmDestructiveOptions) => {
      pendingActionRef.current = action;
      if (!confirmDestructive) {
        // User opted out of confirmations — fire immediately.
        try {
          action();
        } finally {
          pendingActionRef.current = null;
        }
        return;
      }
      setOptions(opts);
      setOpen(true);
    },
    [confirmDestructive],
  );

  const handleConfirm = React.useCallback(() => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setOpen(false);
    if (action) {
      // Defer one tick so the dialog can close before the (potentially heavy)
      // destructive action runs.
      window.setTimeout(() => action(), 0);
    }
  }, []);

  const handleCancel = React.useCallback(() => {
    pendingActionRef.current = null;
    setOpen(false);
  }, []);

  const dialog = (
    <AlertDialog open={open} onOpenChange={(o) => (o ? setOpen(true) : handleCancel())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{options?.title ?? 'Are you sure?'}</AlertDialogTitle>
          <AlertDialogDescription>{options?.description ?? ''}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleCancel}>
            {options?.cancelText ?? 'Cancel'}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className="bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-600/40"
          >
            {options?.confirmText ?? 'Confirm'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { confirm, dialog };
}
