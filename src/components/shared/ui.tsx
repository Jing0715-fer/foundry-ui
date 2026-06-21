'use client';

import * as React from 'react';
import {
  Atom,
  Beaker,
  Boxes,
  Dna,
  FlaskConical,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModelType, JobStatus } from '@/lib/types';
import { Badge } from '@/components/ui/badge';

const ICONS: Record<string, LucideIcon> = {
  Atom,
  Beaker,
  Dna,
  Boxes,
  Workflow,
  FlaskConical,
};

export function ModelIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICONS[name] ?? Atom;
  return <Icon className={cn('h-4 w-4', className)} />;
}

const STATUS_META: Record<JobStatus, { label: string; cls: string; dot: string; glow?: boolean }> = {
  queued: {
    label: 'Queued',
    cls: 'bg-muted text-muted-foreground border-border',
    dot: 'bg-muted-foreground',
  },
  running: {
    label: 'Running',
    cls: 'bg-primary/10 text-primary border-primary/30',
    dot: 'bg-primary animate-pulse-soft animate-glow-ring',
    glow: true,
  },
  completed: {
    label: 'Completed',
    cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  failed: {
    label: 'Failed',
    cls: 'bg-destructive/10 text-destructive border-destructive/30',
    dot: 'bg-destructive',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-muted text-muted-foreground border-border',
    dot: 'bg-muted-foreground',
  },
};

export function StatusBadge({ status, progress }: { status: JobStatus; progress?: number }) {
  const meta = STATUS_META[status];
  return (
    <Badge variant="outline" className={cn('gap-1.5 border', meta.cls)}>
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          meta.dot,
          status === 'running' && 'status-dot-pulse-16e badge-pulse-15d',
        )}
      />
      {meta.label}
      {status === 'running' && typeof progress === 'number' && (
        <span className="font-mono text-[10px]">{progress}%</span>
      )}
    </Badge>
  );
}

const CATEGORY_META: Record<string, { label: string; cls: string }> = {
  design: { label: 'Design', cls: 'bg-primary/10 text-primary border-primary/30' },
  'nucleic-acid': { label: 'Nucleic Acid', cls: 'bg-chart-2/10 text-chart-2 border-chart-2/30' },
  folding: { label: 'Folding', cls: 'bg-chart-3/10 text-chart-3 border-chart-3/30' },
  'inverse-folding': { label: 'Inverse Folding', cls: 'bg-chart-4/10 text-chart-4 border-chart-4/30' },
};

export function CategoryBadge({ category }: { category: string }) {
  const meta = CATEGORY_META[category] ?? { label: category, cls: 'bg-muted text-muted-foreground' };
  return (
    <Badge variant="outline" className={cn('border', meta.cls)}>
      {meta.label}
    </Badge>
  );
}

export function ModelTypeBadge({ modelType }: { modelType: ModelType }) {
  const map: Record<ModelType, { label: string; cls: string; icon: string }> = {
    rfd3: { label: 'RFD3', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', icon: 'Atom' },
    rfd3na: { label: 'RFD3NA', cls: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/30', icon: 'Dna' },
    rf3: { label: 'RF3', cls: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30', icon: 'Boxes' },
    protein_mpnn: { label: 'ProteinMPNN', cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/30', icon: 'Workflow' },
    ligand_mpnn: { label: 'LigandMPNN', cls: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-500/30', icon: 'Beaker' },
    soluble_mpnn: { label: 'SolubleMPNN', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30', icon: 'FlaskConical' },
  };
  const meta = map[modelType];
  return (
    <Badge variant="outline" className={cn('gap-1 border', meta.cls)}>
      <ModelIcon name={meta.icon} className="h-3 w-3" />
      {meta.label}
    </Badge>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn(
      'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center',
      // Task 24-c — propagate the Round 23-c refined empty-state styling
      // (dashed 30% muted border + 4% muted bg + centered column) so every
      // EmptyState consumer (templates / analytics / jobs / models / lineage /
      // timeline / compare) picks it up automatically without per-call edits.
      'empty-state-card-23r',
    )}>
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
      <div>
        <div className="text-sm font-medium">{title}</div>
        <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">{description}</div>
      </div>
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  trend,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: LucideIcon;
  trend?: { value: string; positive: boolean };
  /** Optional extra classes merged onto the root stat card div
   *  (Task 19-d — used by overview.tsx for hover-lift + sheen polish). */
  className?: string;
}) {
  return (
    <div className={cn('depth-shadow-17r rounded-lg border bg-card p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="kpi-number-16e metric-value-glow-15d mt-1 text-2xl font-semibold tabular-nums">{value}</div>
          {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
        </div>
        {Icon && (
          <div className="icon-tile-17r flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      {trend && (
        <div
          className={cn(
            'mt-2 inline-flex items-center gap-1 text-[11px] font-medium',
            trend.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive',
          )}
        >
          {trend.positive ? '▲' : '▼'} {trend.value}
        </div>
      )}
    </div>
  );
}

export function SectionTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
