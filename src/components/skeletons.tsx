'use client';

/**
 * Reusable skeleton loaders for Foundry UI.
 *
 * All skeletons use the global `.skeleton` class (shimmer animation) defined in
 * `src/app/globals.css` and respect `prefers-reduced-motion` (animation is
 * disabled by the global media query).
 *
 * Dimensions are tuned to match the real content shapes so layout doesn't shift
 * when data arrives.
 */

import * as React from 'react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Primitive                                                           */
/* ------------------------------------------------------------------ */

function Block({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div className={cn('skeleton', className)} style={style} />;
}

/** A single skeleton line (height 0.875rem, full width by default). */
function Line({ width = '100%', className }: { width?: string; className?: string }) {
  return <div className={cn('skeleton-text', className)} style={{ width }} />;
}

/* ------------------------------------------------------------------ */
/* Card skeleton — matches the shadcn Card shape                        */
/* ------------------------------------------------------------------ */

export function CardSkeleton() {
  return (
    <div className="rounded-lg border bg-card shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b p-6 pb-4">
        <div className="space-y-2">
          <Block className="h-4 w-32" />
          <Block className="h-3 w-48" />
        </div>
        <Block className="h-9 w-9 rounded-lg" />
      </div>
      {/* Body — 3 content lines */}
      <div className="space-y-2.5 p-6">
        <Line width="100%" />
        <Line width="92%" />
        <Line width="68%" />
      </div>
      {/* Footer */}
      <div className="flex items-center justify-between border-t bg-muted/30 px-6 py-3">
        <Block className="h-5 w-24 rounded-full" />
        <Block className="h-7 w-16 rounded-md" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stats grid skeleton — 4 stat cards                                  */
/* ------------------------------------------------------------------ */

export function StatsGridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="rounded-lg border bg-card p-4 shadow-sm"
          aria-hidden
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 space-y-2">
              <Block className="h-3 w-24" />
              <Block className="h-7 w-12" />
              <Block className="h-3 w-16" />
            </div>
            <Block className="h-9 w-9 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Job list skeleton — 5 job rows                                      */
/* ------------------------------------------------------------------ */

export function JobListSkeleton() {
  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="divide-y">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 px-3 py-2.5" aria-hidden>
            <Block className="h-5 w-20 rounded-full" />
            <div className="flex-1 space-y-2">
              <Block className="h-4 w-2/3" />
              <Block className="h-3 w-32" />
            </div>
            <Block className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Models grid skeleton — 6 model cards                                */
/* ------------------------------------------------------------------ */

export function ModelsGridSkeleton() {
  return (
    <div className="space-y-6">
      {Array.from({ length: 2 }).map((_, groupIdx) => (
        <div key={groupIdx}>
          <div className="mb-2 flex items-center gap-2">
            <Block className="h-4 w-4 rounded" />
            <Block className="h-4 w-32" />
            <Block className="h-4 w-16 rounded-full" />
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col rounded-lg border bg-card shadow-sm"
                aria-hidden
              >
                <div className="flex items-start justify-between gap-2 border-b p-6 pb-3">
                  <div className="space-y-2">
                    <Block className="h-4 w-28" />
                    <Block className="h-3 w-20" />
                  </div>
                  <Block className="h-6 w-16 rounded-full" />
                </div>
                <div className="flex-1 space-y-2 p-6">
                  <Line width="100%" />
                  <Line width="80%" />
                </div>
                <div className="flex items-center justify-between border-t bg-muted/30 px-6 py-2">
                  <Block className="h-5 w-24 rounded-full" />
                  <Block className="h-7 w-16 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline skeleton — horizontal bar with 4 stage placeholders        */
/* ------------------------------------------------------------------ */

export function TimelineSkeleton() {
  return (
    <div className="rounded-lg border bg-card p-6 shadow-sm" aria-hidden>
      <div className="mb-4 flex items-center justify-between">
        <Block className="h-4 w-40" />
        <Block className="h-6 w-24 rounded-full" />
      </div>
      <div className="flex items-center gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <React.Fragment key={i}>
            <div className="flex flex-1 flex-col items-center gap-2">
              <Block className="h-10 w-10 rounded-full" />
              <Block className="h-3 w-20" />
              <Block className="h-2 w-24" />
            </div>
            {i < 3 && <Block className="h-1 flex-1" />}
          </React.Fragment>
        ))}
      </div>
      <div className="mt-6 space-y-2">
        <Line width="100%" />
        <Line width="70%" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Logs skeleton — 5 lines of varying width, terminal-style            */
/* ------------------------------------------------------------------ */

export function LogsSkeleton() {
  const widths = ['88%', '62%', '94%', '50%', '76%'];
  return (
    <div className="rounded-lg border bg-card shadow-sm" aria-hidden>
      <div className="flex items-center justify-between border-b px-4 py-2">
        <div className="flex items-center gap-2">
          <Block className="h-3 w-40" />
          <Block className="h-5 w-20 rounded-full" />
        </div>
        <Block className="h-7 w-16 rounded-md" />
      </div>
      <div className="space-y-2.5 p-4 font-mono">
        {widths.map((w, i) => (
          <div key={i} className="flex items-center gap-3">
            <Block className="h-3 w-10" />
            <Line width={w} className="font-mono" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Table skeleton — 4 rows                                             */
/* ------------------------------------------------------------------ */

export function TableSkeleton({ columns = 4 }: { columns?: number }) {
  return (
    <div className="rounded-lg border bg-card shadow-sm" aria-hidden>
      {/* Header row */}
      <div
        className="grid items-center gap-3 border-b bg-muted/30 px-4 py-2.5"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }).map((_, i) => (
          <Block key={i} className="h-3" style={{ width: `${60 + ((i * 7) % 30)}%` }} />
        ))}
      </div>
      {/* Body rows */}
      <div className="divide-y">
        {Array.from({ length: 4 }).map((_, r) => (
          <div
            key={r}
            className="grid items-center gap-3 px-4 py-3"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, c) => (
              <Line
                key={c}
                width={`${50 + ((r * 11 + c * 17) % 45)}%`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Generic page-level loading skeleton — used by Suspense fallback      */
/* ------------------------------------------------------------------ */

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Block className="h-24 w-full rounded-lg" />
      <StatsGridSkeleton />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </div>
  );
}
