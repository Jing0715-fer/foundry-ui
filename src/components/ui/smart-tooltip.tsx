'use client';

/**
 * SmartTooltip (Task 15-e)
 *
 * A drop-in wrapper around the shadcn Tooltip that respects the
 * `showTooltips` UserPreferences flag:
 *   - When `showTooltips` is `true`  → behaves exactly like the base Tooltip
 *     (renders TooltipProvider > Tooltip > Trigger + Content).
 *   - When `showTooltips` is `false` → renders only the trigger (children),
 *     so consumers don't need to fork their JSX per-tooltip.
 *
 * Also exports a `SmartTooltipProvider` for consumers that want a single
 * provider at the app root (currently a passthrough — kept for forward
 * compat in case we later want to share a single TooltipProvider instance).
 */

import * as React from 'react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { usePreferences } from '@/hooks/use-preferences';

export interface SmartTooltipProps {
  children: React.ReactNode;
  content: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** Optional className forwarded to TooltipContent (matches base Tooltip). */
  contentClassName?: string;
  /** Pass-through for the rare case the caller needs to control open state. */
  open?: boolean;
  /** When true (default), wraps the trigger in `asChild`. */
  asChild?: boolean;
}

export function SmartTooltip({
  children,
  content,
  side,
  align,
  contentClassName,
  open,
  asChild = true,
}: SmartTooltipProps) {
  const showTooltips = usePreferences().showTooltips;
  if (!showTooltips) return <>{children}</>;
  return (
    <TooltipProvider>
      <Tooltip open={open}>
        <TooltipTrigger asChild={asChild}>{children}</TooltipTrigger>
        <TooltipContent side={side} align={align} className={contentClassName}>
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * App-root provider. Currently a passthrough because SmartTooltip already
 * wraps each instance in its own TooltipProvider (matching the behaviour of
 * the base shadcn Tooltip). Kept here so consumers can wrap the app for
 * forward-compatibility (e.g. if we later centralise the provider).
 */
export function SmartTooltipProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
