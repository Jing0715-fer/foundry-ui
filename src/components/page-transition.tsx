'use client';

/**
 * PageTransition — wraps a view subtree and applies a directional slide
 * animation when the active view changes.
 *
 * Forward navigation (e.g. overview → rfd3) animates the new view sliding
 * in from the right (`.page-transition-slide-left-15d`). Backward
 * navigation (e.g. jobs → overview) animates the new view sliding in from
 * the left (`.page-transition-slide-right-15d`).
 *
 * The direction is determined by comparing the previous view's index
 * against the new view's index in NAV_ORDER (mirrors the sidebar order
 * defined in src/components/layout/sidebar.tsx). Unknown views default
 * to a forward slide.
 *
 * `key={viewKey}` is applied to the inner wrapper so React remounts the
 * children on every view switch — that's what re-triggers the CSS
 * animation each time.
 */

import * as React from 'react';
import { useAppStore, type AppView } from '@/lib/store';
import { cn } from '@/lib/utils';

/**
 * Canonical sidebar navigation order. Matches the groups + item order in
 * `src/components/layout/sidebar.tsx` (Workspace → Models → Manage).
 * Used to decide whether a navigation event is "forward" or "backward".
 */
export const NAV_ORDER: AppView[] = [
  'overview',
  'jobs',
  'compare',
  'timeline',
  'pipeline',
  'analytics',
  'lineage',
  'templates',
  'rfd3',
  'rf3',
  'mpnn',
  'models',
  'docs',
  'settings',
];

export interface PageTransitionProps {
  /** Unique key for the current view — typically the active view id. */
  viewKey: string;
  children: React.ReactNode;
  /** Optional className for the outer wrapper. */
  className?: string;
}

export function PageTransition({ viewKey, children, className }: PageTransitionProps) {
  const activeView = useAppStore((s) => s.activeView);

  // Track the previous view to compute navigation direction. We use a ref
  // so we can read the prior value synchronously during render of the new
  // view, then update it after commit via useEffect.
  const prevViewRef = React.useRef<AppView | null>(null);
  const [direction, setDirection] = React.useState<'forward' | 'backward'>('forward');

  React.useEffect(() => {
    const prev = prevViewRef.current;
    if (prev !== activeView) {
      const prevIdx = prev ? NAV_ORDER.indexOf(prev) : -1;
      const nextIdx = NAV_ORDER.indexOf(activeView);
      // Treat unknown views (indexOf === -1) as forward by default.
      if (prevIdx === -1 || nextIdx === -1) {
        setDirection('forward');
      } else if (nextIdx > prevIdx) {
        setDirection('forward');
      } else {
        setDirection('backward');
      }
      prevViewRef.current = activeView;
    }
  }, [activeView]);

  const slideClass =
    direction === 'forward'
      ? 'page-transition-slide-left-15d'
      : 'page-transition-slide-right-15d';

  return (
    <div
      key={viewKey}
      className={cn(slideClass, className)}
    >
      {children}
    </div>
  );
}
