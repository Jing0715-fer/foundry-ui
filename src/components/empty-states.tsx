'use client';

/**
 * Rich empty-state components for Foundry UI.
 *
 * Each component ships with:
 *   - A custom 120×120 inline SVG illustration using `currentColor` for the
 *     line art (so it adapts to light/dark theme).
 *   - A subtle radial-gradient background "blob" in `--primary` at 8% opacity.
 *   - The shared `animate-fade-in-up` entrance animation (respects
 *     `prefers-reduced-motion`).
 *   - Optional CTA button(s).
 *
 * These complement the simpler `EmptyState` (in shared/ui.tsx) which only
 * renders an icon-in-a-circle. Use these wherever a more polished, branded
 * empty-state moment is wanted (Jobs list, Models grid, search no-results,
 * error boundaries, "coming soon" placeholders).
 */

import * as React from 'react';
import {
  Atom,
  Boxes,
  RefreshCw,
  Rocket,
  Search,
  TriangleAlert,
  Workflow,
  Package,
  Bookmark,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Layout shell shared by all illustrations                            */
/* ------------------------------------------------------------------ */

interface IllustrationShellProps {
  /** The line-art SVG (drawn at 120×120, using currentColor). */
  children: React.ReactNode;
  /** Optional accent hue class for the foreground line-art. */
  fgClassName?: string;
}

function IllustrationShell({ children, fgClassName }: IllustrationShellProps) {
  return (
    <div
      className="relative flex h-[120px] w-[120px] items-center justify-center"
      aria-hidden
    >
      {/* Background radial blob in primary at 8% */}
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, color-mix(in oklch, var(--primary) 12%, transparent) 0%, transparent 70%)',
        }}
      />
      <svg
        viewBox="0 0 120 120"
        className={cn('relative h-[120px] w-[120px]', fgClassName)}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </div>
  );
}

interface EmptyStateShellProps {
  illustration: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

function EmptyStateShell({
  illustration,
  title,
  description,
  actions,
  className,
}: EmptyStateShellProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed bg-card/40 px-6 py-12 text-center animate-fade-in-up',
        className,
      )}
    >
      {illustration}
      <div className="space-y-1">
        <div className="text-base font-semibold tracking-tight">{title}</div>
        <div className="mx-auto max-w-md text-sm text-muted-foreground">
          {description}
        </div>
      </div>
      {actions && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1) NoJobsEmptyState — empty clipboard                               */
/* ------------------------------------------------------------------ */

function ClipboardIllustration() {
  return (
    <IllustrationShell fgClassName="text-primary">
      {/* Clipboard board */}
      <rect x="32" y="22" width="56" height="80" rx="6" className="opacity-90" />
      {/* Clip */}
      <rect x="48" y="14" width="24" height="14" rx="3" className="opacity-90" />
      <line x1="52" y1="20" x2="68" y2="20" className="opacity-60" />
      {/* Lines */}
      <line x1="44" y1="46" x2="76" y2="46" className="opacity-50" />
      <line x1="44" y1="58" x2="76" y2="58" className="opacity-40" />
      <line x1="44" y1="70" x2="64" y2="70" className="opacity-30" />
      {/* Floating "+" hint */}
      <circle cx="86" cy="86" r="10" className="opacity-80" />
      <line x1="86" y1="82" x2="86" y2="90" className="opacity-90" />
      <line x1="82" y1="86" x2="90" y2="86" className="opacity-90" />
    </IllustrationShell>
  );
}

export function NoJobsEmptyState() {
  const setActiveView = useAppStore((s) => s.setActiveView);
  return (
    <EmptyStateShell
      illustration={<ClipboardIllustration />}
      title="No jobs yet"
      description="Kick off your first design run — pick a model below to open the composer."
      actions={
        <>
          <Button size="sm" className="btn-press" onClick={() => setActiveView('rfd3')}>
            <Atom className="mr-1.5 h-4 w-4" /> Design with RFD3
          </Button>
          <Button size="sm" variant="outline" className="btn-press" onClick={() => setActiveView('rf3')}>
            <Boxes className="mr-1.5 h-4 w-4" /> Fold with RF3
          </Button>
          <Button size="sm" variant="outline" className="btn-press" onClick={() => setActiveView('mpnn')}>
            <Workflow className="mr-1.5 h-4 w-4" /> Run MPNN
          </Button>
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* 2) NoCheckpointsEmptyState — empty box                              */
/* ------------------------------------------------------------------ */

function EmptyBoxIllustration() {
  return (
    <IllustrationShell fgClassName="text-primary">
      {/* Box lid (open) */}
      <path d="M24 44 L60 28 L96 44 L60 60 Z" className="opacity-90" />
      {/* Box body (front) */}
      <path d="M24 44 L24 84 L60 100 L60 60 Z" className="opacity-75" />
      {/* Box body (right) */}
      <path d="M96 44 L96 84 L60 100 L60 60 Z" className="opacity-60" />
      {/* Tape line on top */}
      <line x1="60" y1="28" x2="60" y2="60" className="opacity-50" />
      {/* Floating sparkles hinting "go install" */}
      <circle cx="92" cy="24" r="2" className="opacity-70" />
      <circle cx="30" cy="22" r="1.5" className="opacity-60" />
      <circle cx="100" cy="76" r="1.5" className="opacity-60" />
    </IllustrationShell>
  );
}

export function NoCheckpointsEmptyState() {
  const setActiveView = useAppStore((s) => s.setActiveView);
  return (
    <EmptyStateShell
      illustration={<EmptyBoxIllustration />}
      title="No checkpoints installed"
      description="Head to the Checkpoints view to install RFD3, RF3, and MPNN weights so you can launch runs."
      actions={
        <Button size="sm" className="btn-press" onClick={() => setActiveView('models')}>
          <Package className="mr-1.5 h-4 w-4" /> Browse checkpoints
        </Button>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* 3) NoPresetsEmptyState — empty bookmark                             */
/* ------------------------------------------------------------------ */

function BookmarkIllustration() {
  return (
    <IllustrationShell fgClassName="text-primary">
      {/* Bookmark outline */}
      <path d="M40 22 L80 22 L80 96 L60 80 L40 96 Z" className="opacity-90" />
      {/* Inner ribbon highlight */}
      <path d="M48 30 L72 30 L72 78 L60 68 L48 78 Z" className="opacity-40" />
      {/* "+" hint */}
      <circle cx="60" cy="50" r="9" className="opacity-70" />
      <line x1="60" y1="46" x2="60" y2="54" className="opacity-90" />
      <line x1="56" y1="50" x2="64" y2="50" className="opacity-90" />
    </IllustrationShell>
  );
}

export function NoPresetsEmptyState() {
  const setActiveView = useAppStore((s) => s.setActiveView);
  return (
    <EmptyStateShell
      illustration={<BookmarkIllustration />}
      title="No saved presets"
      description="Presets let you snapshot a configured input + overrides and reuse it across runs."
      actions={
        <Button size="sm" className="btn-press" onClick={() => setActiveView('rfd3')}>
          <Bookmark className="mr-1.5 h-4 w-4" /> Save your first preset
        </Button>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* 4) NoSearchResultsEmptyState — magnifying glass with X              */
/* ------------------------------------------------------------------ */

function MagnifierXIllustration() {
  return (
    <IllustrationShell fgClassName="text-primary">
      {/* Lens ring */}
      <circle cx="52" cy="52" r="24" className="opacity-90" />
      {/* Handle */}
      <line x1="70" y1="70" x2="92" y2="92" className="opacity-90" />
      {/* X inside lens */}
      <line x1="44" y1="44" x2="60" y2="60" className="opacity-70" />
      <line x1="60" y1="44" x2="44" y2="60" className="opacity-70" />
      {/* Small dots around to imply search context */}
      <circle cx="30" cy="30" r="1.5" className="opacity-60" />
      <circle cx="92" cy="40" r="1.5" className="opacity-60" />
      <circle cx="100" cy="68" r="1.5" className="opacity-50" />
    </IllustrationShell>
  );
}

export function NoSearchResultsEmptyState({
  query,
  onClear,
}: {
  query: string;
  onClear?: () => void;
}) {
  return (
    <EmptyStateShell
      illustration={<MagnifierXIllustration />}
      title={
        <>
          No results for <span className="font-mono text-primary">“{query}”</span>
        </>
      }
      description="Try a different keyword, or clear the search to see everything."
      actions={
        <Button size="sm" variant="outline" className="btn-press" onClick={onClear}>
          <Search className="mr-1.5 h-4 w-4" /> Clear search
        </Button>
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* 5) ErrorState — warning triangle                                    */
/* ------------------------------------------------------------------ */

function WarningTriangleIllustration() {
  return (
    <IllustrationShell fgClassName="text-destructive">
      {/* Triangle outline */}
      <path d="M60 22 L96 88 L24 88 Z" className="opacity-90" />
      {/* Inner glow triangle */}
      <path d="M60 36 L84 80 L36 80 Z" className="opacity-30" />
      {/* Exclamation */}
      <line x1="60" y1="52" x2="60" y2="68" className="opacity-95" />
      <circle cx="60" cy="76" r="1.6" fill="currentColor" className="opacity-95" />
      {/* Burst lines */}
      <line x1="60" y1="12" x2="60" y2="18" className="opacity-50" />
      <line x1="20" y1="64" x2="14" y2="64" className="opacity-40" />
      <line x1="100" y1="64" x2="106" y2="64" className="opacity-40" />
    </IllustrationShell>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <EmptyStateShell
      illustration={<WarningTriangleIllustration />}
      title={
        <span className="flex items-center justify-center gap-2">
          <TriangleAlert className="h-4 w-4 text-destructive" />
          {title}
        </span>
      }
      description={description}
      actions={
        onRetry && (
          <Button size="sm" variant="outline" className="btn-press" onClick={onRetry}>
            <RefreshCw className="mr-1.5 h-4 w-4" /> Try again
          </Button>
        )
      }
    />
  );
}

/* ------------------------------------------------------------------ */
/* 6) ComingSoonState — rocket                                         */
/* ------------------------------------------------------------------ */

function RocketIllustration() {
  return (
    <IllustrationShell fgClassName="text-primary">
      {/* Rocket body */}
      <path d="M60 22 C72 32 76 48 76 60 L44 60 C44 48 48 32 60 22 Z" className="opacity-90" />
      {/* Window */}
      <circle cx="60" cy="44" r="6" className="opacity-80" />
      <circle cx="60" cy="44" r="3" className="opacity-50" />
      {/* Fins */}
      <path d="M44 60 L34 76 L48 70 Z" className="opacity-80" />
      <path d="M76 60 L86 76 L72 70 Z" className="opacity-80" />
      {/* Flame */}
      <path d="M52 72 C50 84 56 92 60 96 C64 92 70 84 68 72 Z" className="opacity-70" />
      <path d="M56 78 C55 86 58 90 60 92 C62 90 65 86 64 78 Z" className="opacity-95" />
      {/* Stars/sparkles */}
      <line x1="22" y1="30" x2="26" y2="34" className="opacity-60" />
      <line x1="94" y1="28" x2="98" y2="24" className="opacity-60" />
      <circle cx="100" cy="60" r="1.4" className="opacity-70" />
      <circle cx="20" cy="64" r="1.4" className="opacity-60" />
    </IllustrationShell>
  );
}

export function ComingSoonState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <EmptyStateShell
      illustration={<RocketIllustration />}
      title={
        <span className="flex items-center justify-center gap-2">
          <Rocket className="h-4 w-4 text-primary" />
          {title}
        </span>
      }
      description={description}
    />
  );
}
