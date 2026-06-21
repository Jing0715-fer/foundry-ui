'use client';

import * as React from 'react';
import {
  GitCompare,
  ArrowLeftRight,
  Plus,
  Minus,
  RefreshCw,
  FileJson,
  Terminal,
  Check,
  X,
  FileBox,
  ListOrdered,
  Dna,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react';
import { useJobs } from '@/components/shared/hooks';
import type { Job } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ModelTypeBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';
import { formatBytes } from '@/lib/export-utils';
import {
  diffJsonPayloads,
  diffCliArgs,
  summarizeDiff,
  diffMetrics,
  diffOutputFiles,
  diffSequences,
  type DiffEntry,
  type DiffStatus,
  type DiffSummary,
  type MetricDiff,
  type OutputFileDiff,
  type SequenceDiff,
} from '@/lib/job-diff';

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

/** Per-status styling: border-left color, badge bg/text, row label. */
const STATUS_META: Record<
  DiffStatus,
  { label: string; border: string; chip: string; Icon: LucideIcon }
> = {
  added: {
    label: 'Added',
    border: 'border-l-emerald-500',
    chip: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    Icon: Plus,
  },
  removed: {
    label: 'Removed',
    border: 'border-l-rose-500',
    chip: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30',
    Icon: Minus,
  },
  changed: {
    label: 'Changed',
    border: 'border-l-amber-500',
    chip: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    Icon: ArrowLeftRight,
  },
  'type-changed': {
    label: 'Type changed',
    border: 'border-l-cyan-500',
    chip: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30',
    Icon: GitCompare,
  },
  equal: {
    label: 'Equal',
    border: 'border-l-border',
    chip: 'bg-muted text-muted-foreground border-border',
    Icon: Check,
  },
};

/**
 * Task 22-c — `-22r` row-polish class per payload-diff status. Augments
 * STATUS_META.border (the `border-l-*` Tailwind utility) with a matching
 * `-22r` class that supplies both the left-border color (via OKLCH
 * color-mix on the theme tokens) and a faint background tint. The
 * `type-changed` status has no `-22r` counterpart (the cyan accent is
 * unique to that status), so its entry is the empty string and the
 * existing `border-l-cyan-500` Tailwind utility remains the only border
 * style. Applied additively in the DiffRow component below.
 */
const PAYLOAD_ROW_22R: Record<DiffStatus, string> = {
  added: 'diff-row-added-22r',
  removed: 'diff-row-removed-22r',
  changed: 'diff-row-changed-22r',
  'type-changed': '',
  equal: 'diff-row-equal-22r',
};

/** Render a value as a string suitable for the diff cell. */
function renderValue(value: unknown, type: string): React.ReactNode {
  if (type === 'undefined') {
    return <span className="text-muted-foreground italic">—</span>;
  }
  if (type === 'parse-error') {
    return (
      <pre className="overflow-x-auto rounded bg-rose-500/5 p-2 font-mono text-[11px] text-rose-700 dark:text-rose-300">
        {String(value)}
      </pre>
    );
  }
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return (
      <code className="font-mono text-[11px] text-foreground">
        {value === null ? 'null' : typeof value === 'string' ? `"${value}"` : String(value)}
      </code>
    );
  }
  // Object/array -> pretty-printed JSON.
  try {
    return (
      <pre className="overflow-x-auto rounded bg-muted/40 p-2 font-mono text-[11px] text-foreground">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  } catch {
    return (
      <code className="font-mono text-[11px] text-muted-foreground">
        {String(value)}
      </code>
    );
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** Job-select dropdown with model + status context. */
function JobSelect({
  value,
  onChange,
  jobs,
  placeholder,
  label,
  accent,
}: {
  value: string | null;
  onChange: (id: string) => void;
  jobs: Job[];
  placeholder: string;
  label: string;
  accent: 'a' | 'b';
}) {
  const accentRing = accent === 'a' ? 'ring-primary/30' : 'ring-chart-3/30';
  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={cn(
          'text-[11px] font-semibold uppercase tracking-wider text-muted-foreground',
        )}
      >
        {label}
      </label>
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger
          className={cn(
            'focus-visible:ring-2 w-full ring-offset-0',
            accentRing,
          )}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          {jobs.length === 0 ? (
            <div className="px-2 py-3 text-xs text-muted-foreground">
              No jobs available
            </div>
          ) : (
            jobs.map((job) => (
              <SelectItem key={job.id} value={job.id} className="flex items-center gap-2">
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {job.id.slice(0, 8)}
                </span>
                <span className="truncate">{job.title}</span>
                <ModelTypeBadge modelType={job.modelType} />
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Single summary stat card. */
function SummaryStat({
  label,
  count,
  Icon,
  className,
}: {
  label: string;
  count: number;
  Icon: LucideIcon;
  className: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-3 transition-colors',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
          {label}
        </span>
        <Icon className="h-3.5 w-3.5 opacity-70" />
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{count}</div>
    </div>
  );
}

/** Per-status counts for the result-metrics summary card row. */
interface MetricSummary {
  equal: number;
  changed: number;
  onlyLeft: number;
  onlyRight: number;
}

/** Tally MetricDiff rows by status. Kept inline — only used here. */
function summarizeMetricDiff(rows: MetricDiff[]): MetricSummary {
  const out: MetricSummary = { equal: 0, changed: 0, onlyLeft: 0, onlyRight: 0 };
  for (const r of rows) {
    if (r.status === 'equal') out.equal += 1;
    else if (r.status === 'changed') out.changed += 1;
    else if (r.status === 'only-left') out.onlyLeft += 1;
    else if (r.status === 'only-right') out.onlyRight += 1;
  }
  return out;
}

/** Summary card row — top row of 5 cards for input payload diff, optional bottom row of 4 cards for result metrics. */
function SummaryRow({
  summary,
  metricSummary,
}: {
  summary: DiffSummary;
  metricSummary: MetricSummary | null;
}) {
  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <FileJson className="h-3 w-3" />
          Input payload
        </div>
        <div className="stat-grid-22r grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <SummaryStat
            label="Added"
            count={summary.added}
            Icon={Plus}
            className="border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
          />
          <SummaryStat
            label="Removed"
            count={summary.removed}
            Icon={Minus}
            className="border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400"
          />
          <SummaryStat
            label="Changed"
            count={summary.changed}
            Icon={ArrowLeftRight}
            className="border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400"
          />
          <SummaryStat
            label="Type-changed"
            count={summary.typeChanged}
            Icon={GitCompare}
            className="border-cyan-500/30 bg-cyan-500/5 text-cyan-700 dark:text-cyan-400"
          />
          <SummaryStat
            label="Equal"
            count={summary.equal}
            Icon={Check}
            className="col-span-2 border-border bg-muted/30 text-muted-foreground sm:col-span-1"
          />
        </div>
      </div>
      {metricSummary && (
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <ListOrdered className="h-3 w-3" />
            Result metrics
          </div>
          <div className="stat-grid-22r grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat
              label="Equal"
              count={metricSummary.equal}
              Icon={Check}
              className="border-border bg-muted/30 text-muted-foreground"
            />
            <SummaryStat
              label="Changed"
              count={metricSummary.changed}
              Icon={ArrowLeftRight}
              className="border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400"
            />
            <SummaryStat
              label="Only-A"
              count={metricSummary.onlyLeft}
              Icon={Minus}
              className="border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400"
            />
            <SummaryStat
              label="Only-B"
              count={metricSummary.onlyRight}
              Icon={Plus}
              className="border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Single diff row — left value | right value with status-colored border. */
function DiffRow({ entry }: { entry: DiffEntry }) {
  const meta = STATUS_META[entry.status];
  const StatusIcon = meta.Icon;
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-2 border-l-2 border-b px-3 py-2.5 sm:grid-cols-2 sm:gap-3',
        meta.border,
        PAYLOAD_ROW_22R[entry.status],
      )}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <StatusIcon className="h-3 w-3 shrink-0 opacity-70" />
          <code className="truncate font-mono text-[11px] font-medium text-foreground">
            {entry.key || '(root)'}
          </code>
          <Badge variant="outline" className={cn('h-4 px-1 text-[9px]', meta.chip)}>
            {meta.label}
          </Badge>
        </div>
        {renderValue(entry.left, entry.leftType)}
      </div>
      <div className="flex flex-col gap-1 sm:border-l sm:pl-3">
        <div className="flex items-center gap-2 sm:opacity-0">
          {/* Spacer on mobile so the right column visually aligns — invisible on sm+. */}
          <span className="text-[9px] text-muted-foreground">Job B</span>
        </div>
        {renderValue(entry.right, entry.rightType)}
      </div>
    </div>
  );
}

/** Input payload diff section — 2-column grid of DiffRow entries. */
function PayloadDiffSection({ entries }: { entries: DiffEntry[] }) {
  return (
    <Card className="focus-ring-21r">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileJson className="h-4 w-4 text-primary" />
          Input payload diff
          <Badge variant="secondary" className="text-[10px]">
            {entries.length} {entries.length === 1 ? 'field' : 'fields'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Deep recursive diff of the parsed JSON inputPayload for each job.
          Field paths are shown in dotted notation.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-2 grid grid-cols-1 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid-cols-2 sm:gap-3">
          <div>Job A</div>
          <div className="sm:border-l sm:pl-3">Job B</div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
          {entries.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              Input payloads are identical.
            </div>
          ) : (
            entries.map((entry, i) => <DiffRow key={`${entry.key}-${i}`} entry={entry} />)
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** CLI args chip column. */
function CliColumn({
  title,
  tokens,
  Icon,
  emptyText,
  className,
}: {
  title: string;
  tokens: string[];
  Icon: LucideIcon;
  emptyText: string;
  className?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Icon className="h-3 w-3" />
          {title}
        </span>
        <Badge variant="secondary" className="text-[10px]">
          {tokens.length}
        </Badge>
      </div>
      <div className="max-h-64 overflow-y-auto rounded-md border bg-card/30 p-2">
        {tokens.length === 0 ? (
          <div className="flex items-center justify-center gap-1.5 py-4 text-[11px] italic text-muted-foreground">
            <X className="h-3 w-3" />
            {emptyText}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {tokens.map((tok, i) => (
              <code
                key={`${tok}-${i}`}
                className={cn(
                  'rounded border px-1.5 py-0.5 font-mono text-[11px]',
                  className,
                )}
              >
                {tok}
              </code>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** CLI args diff section — 3-column layout. */
function CliArgsDiffSection({
  cliDiff,
}: {
  cliDiff: ReturnType<typeof diffCliArgs>;
}) {
  const total = cliDiff.left.length + cliDiff.right.length;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Terminal className="h-4 w-4 text-primary" />
          CLI args diff
          <Badge variant="secondary" className="text-[10px]">
            {total} {total === 1 ? 'token' : 'tokens'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Set operations over whitespace-split CLI arg tokens. Tokens are
          compared by exact string equality (key=value is not parsed).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <CliColumn
            title="Common args"
            tokens={cliDiff.common}
            Icon={Check}
            emptyText="No shared args"
            className="border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
          />
          <CliColumn
            title="Only in A"
            tokens={cliDiff.leftOnly}
            Icon={Minus}
            emptyText="A has no unique args"
            className="border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400"
          />
          <CliColumn
            title="Only in B"
            tokens={cliDiff.rightOnly}
            Icon={Plus}
            emptyText="B has no unique args"
            className="border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
          />
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Result-surface diff sections (metrics / output files / sequences)
// ---------------------------------------------------------------------------

/** Per-status row background + border classes for result-surface diff rows. */
const RESULT_ROW_META: Record<
  MetricDiff['status'],
  { border: string; rowBg: string; leftCellBg: string; rightCellBg: string; label: string }
> = {
  equal: {
    border: 'border-l-border',
    rowBg: '',
    leftCellBg: '',
    rightCellBg: '',
    label: 'Equal',
  },
  changed: {
    border: 'border-l-amber-500',
    rowBg: 'bg-amber-500/5',
    leftCellBg: '',
    rightCellBg: '',
    label: 'Changed',
  },
  'only-left': {
    border: 'border-l-rose-500',
    rowBg: '',
    leftCellBg: 'bg-rose-500/10',
    rightCellBg: '',
    label: 'Only-A',
  },
  'only-right': {
    border: 'border-l-emerald-500',
    rowBg: '',
    leftCellBg: '',
    rightCellBg: 'bg-emerald-500/10',
    label: 'Only-B',
  },
};

/**
 * Task 22-c — `-22r` row-polish class per result-surface diff status.
 * Same idea as PAYLOAD_ROW_22R but for the MetricDiff/OutputFileDiff/
 * SequenceDiff status enum (which uses `only-left`/`only-right` instead
 * of `removed`/`added`). `only-left` (Only-A) maps to diff-row-removed-22r
 * (destructive tint — the value is "missing" from Job B), and
 * `only-right` (Only-B) maps to diff-row-added-22r (green tint — the
 * value is "extra" in Job B). Applied additively in the three
 * result-surface diff sections below.
 */
const RESULT_ROW_22R: Record<MetricDiff['status'], string> = {
  equal: 'diff-row-equal-22r',
  changed: 'diff-row-changed-22r',
  'only-left': 'diff-row-removed-22r',
  'only-right': 'diff-row-added-22r',
};

/** Result metrics diff section — only renders if both jobs have a result. */
function ResultMetricsDiffSection({
  rows,
  bothHaveResult,
}: {
  rows: MetricDiff[];
  bothHaveResult: boolean;
}) {
  if (!bothHaveResult) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ListOrdered className="h-4 w-4 text-primary" />
            Result metrics diff
          </CardTitle>
          <CardDescription className="text-xs">
            Compare metrics from each job&apos;s result.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <X className="h-4 w-4" />
            Both jobs must be completed to diff result metrics.
          </div>
        </CardContent>
      </Card>
    );
  }

  const summary = summarizeMetricDiff(rows);
  const total = rows.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ListOrdered className="h-4 w-4 text-primary" />
          Result metrics diff
          <Badge variant="secondary" className="text-[10px]">
            {total} {total === 1 ? 'metric' : 'metrics'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Compare metrics from each job&apos;s result. Metrics are matched by
          label (case-insensitive).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">{total}</span>
          <span>{total === 1 ? 'metric' : 'metrics'}</span>
          <span className="text-border">—</span>
          <span><span className="font-semibold text-foreground">{summary.equal}</span> equal</span>
          <span><span className="font-semibold text-amber-700 dark:text-amber-400">{summary.changed}</span> changed</span>
          <span><span className="font-semibold text-rose-700 dark:text-rose-400">{summary.onlyLeft}</span> only-A</span>
          <span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{summary.onlyRight}</span> only-B</span>
        </div>
        <div className="grid grid-cols-3 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div>Label</div>
          <div className="border-l pl-2">Job A value</div>
          <div className="border-l pl-2">Job B value</div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
          {total === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              No metrics in either job&apos;s result.
            </div>
          ) : (
            rows.map((row, i) => {
              const meta = RESULT_ROW_META[row.status];
              return (
                <div
                  key={`${row.label}-${i}`}
                  className={cn(
                    'grid grid-cols-3 gap-2 border-l-2 border-b px-3 py-2.5',
                    meta.border,
                    meta.rowBg,
                    RESULT_ROW_22R[row.status],
                  )}
                >
                  <div className="flex flex-col gap-1">
                    <code className="truncate font-mono text-[11px] font-medium text-foreground">
                      {row.label}
                    </code>
                    <Badge variant="outline" className="h-4 w-fit px-1 text-[9px] text-muted-foreground">
                      {meta.label}
                    </Badge>
                  </div>
                  <div className={cn('border-l pl-2', meta.leftCellBg)}>
                    {row.leftValue === null ? (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <code className="font-mono text-[11px] text-foreground">
                          {row.leftValue}
                        </code>
                        {row.leftHint && (
                          <span className="text-[10px] text-muted-foreground">{row.leftHint}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={cn('border-l pl-2', meta.rightCellBg)}>
                    {row.rightValue === null ? (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <code className="font-mono text-[11px] text-foreground">
                          {row.rightValue}
                        </code>
                        {row.rightHint && (
                          <span className="text-[10px] text-muted-foreground">{row.rightHint}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Output files diff section — only renders if both jobs have a result. */
function OutputFilesDiffSection({
  rows,
  bothHaveResult,
}: {
  rows: OutputFileDiff[];
  bothHaveResult: boolean;
}) {
  if (!bothHaveResult) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileBox className="h-4 w-4 text-primary" />
            Output files diff
          </CardTitle>
          <CardDescription className="text-xs">
            Compare output file names, kinds, and sizes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <X className="h-4 w-4" />
            Both jobs must be completed to diff output files.
          </div>
        </CardContent>
      </Card>
    );
  }

  const total = rows.length;
  const equal = rows.filter((r) => r.status === 'equal').length;
  const changed = rows.filter((r) => r.status === 'changed').length;
  const onlyLeft = rows.filter((r) => r.status === 'only-left').length;
  const onlyRight = rows.filter((r) => r.status === 'only-right').length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileBox className="h-4 w-4 text-primary" />
          Output files diff
          <Badge variant="secondary" className="text-[10px]">
            {total} {total === 1 ? 'file' : 'files'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Compare output file names, kinds, and sizes. Files are matched by
          name (exact match).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">{total}</span>
          <span>{total === 1 ? 'file' : 'files'}</span>
          <span className="text-border">—</span>
          <span><span className="font-semibold text-foreground">{equal}</span> equal</span>
          <span><span className="font-semibold text-amber-700 dark:text-amber-400">{changed}</span> changed</span>
          <span><span className="font-semibold text-rose-700 dark:text-rose-400">{onlyLeft}</span> only-A</span>
          <span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{onlyRight}</span> only-B</span>
        </div>
        <div className="grid grid-cols-5 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div className="col-span-2 sm:col-span-1">Name</div>
          <div className="border-l pl-2">A kind</div>
          <div className="border-l pl-2">A size</div>
          <div className="border-l pl-2">B kind</div>
          <div className="border-l pl-2">B size</div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
          {total === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              No output files in either job&apos;s result.
            </div>
          ) : (
            rows.map((row, i) => {
              const meta = RESULT_ROW_META[row.status];
              return (
                <div
                  key={`${row.name}-${i}`}
                  className={cn(
                    'grid grid-cols-5 gap-2 border-l-2 border-b px-3 py-2.5',
                    meta.border,
                    meta.rowBg,
                    RESULT_ROW_22R[row.status],
                  )}
                >
                  <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                    <code className="truncate font-mono text-[11px] font-medium text-foreground">
                      {row.name}
                    </code>
                    <Badge variant="outline" className="h-4 w-fit px-1 text-[9px] text-muted-foreground">
                      {meta.label}
                    </Badge>
                  </div>
                  <div className={cn('border-l pl-2', meta.leftCellBg)}>
                    {row.leftKind ? (
                      <code className="font-mono text-[11px] text-foreground">{row.leftKind}</code>
                    ) : (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    )}
                  </div>
                  <div className={cn('border-l pl-2', meta.leftCellBg)}>
                    {row.leftSize !== undefined ? (
                      <span className="font-mono text-[11px] text-foreground">
                        {formatBytes(row.leftSize)}
                      </span>
                    ) : (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    )}
                  </div>
                  <div className={cn('border-l pl-2', meta.rightCellBg)}>
                    {row.rightKind ? (
                      <code className="font-mono text-[11px] text-foreground">{row.rightKind}</code>
                    ) : (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    )}
                  </div>
                  <div className={cn('border-l pl-2', meta.rightCellBg)}>
                    {row.rightSize !== undefined ? (
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-[11px] text-foreground">
                          {formatBytes(row.rightSize)}
                        </span>
                        {row.status === 'changed' && row.sizeDelta !== undefined && row.sizeDelta !== 0 && (
                          <TooltipProvider delayDuration={150}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-0.5 rounded px-1 text-[9px] font-semibold',
                                    row.sizeDelta > 0
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                                  )}
                                >
                                  <ArrowRight className="h-2.5 w-2.5" />
                                  {row.sizeDelta > 0 ? '+' : ''}
                                  {formatBytes(Math.abs(row.sizeDelta))}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                <span>
                                  Size delta (B − A): {row.sizeDelta > 0 ? '+' : ''}
                                  {row.sizeDelta} bytes
                                </span>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Sequences diff section — only renders if both jobs have a result AND at least one has sequences. */
function SequencesDiffSection({
  rows,
  bothHaveResult,
  anyHasSequences,
}: {
  rows: SequenceDiff[];
  bothHaveResult: boolean;
  anyHasSequences: boolean;
}) {
  // Hide entirely if neither job has sequences.
  if (!bothHaveResult || !anyHasSequences) return null;

  const total = rows.length;
  const equal = rows.filter((r) => r.status === 'equal').length;
  const changed = rows.filter((r) => r.status === 'changed').length;
  const onlyLeft = rows.filter((r) => r.status === 'only-left').length;
  const onlyRight = rows.filter((r) => r.status === 'only-right').length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Dna className="h-4 w-4 text-primary" />
          Sequences diff
          <Badge variant="secondary" className="text-[10px]">
            {total} {total === 1 ? 'sequence' : 'sequences'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Compare sample sequences from MPNN-family results. Sequences are
          matched by label (exact match). Hamming distance is computed when
          lengths are equal.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">{total}</span>
          <span>{total === 1 ? 'sequence' : 'sequences'}</span>
          <span className="text-border">—</span>
          <span><span className="font-semibold text-foreground">{equal}</span> equal</span>
          <span><span className="font-semibold text-amber-700 dark:text-amber-400">{changed}</span> changed</span>
          <span><span className="font-semibold text-rose-700 dark:text-rose-400">{onlyLeft}</span> only-A</span>
          <span><span className="font-semibold text-emerald-700 dark:text-emerald-400">{onlyRight}</span> only-B</span>
        </div>
        <div className="grid grid-cols-3 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div>Label</div>
          <div className="border-l pl-2">Job A sequence</div>
          <div className="border-l pl-2">Job B sequence</div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
          {total === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              No sequences in either job&apos;s result.
            </div>
          ) : (
            rows.map((row, i) => {
              const meta = RESULT_ROW_META[row.status];
              return (
                <div
                  key={`${row.label}-${i}`}
                  className={cn(
                    'grid grid-cols-3 gap-2 border-l-2 border-b px-3 py-2.5',
                    meta.border,
                    meta.rowBg,
                    RESULT_ROW_22R[row.status],
                  )}
                >
                  <div className="flex flex-col gap-1.5">
                    <code className="break-all font-mono text-[11px] font-medium text-foreground">
                      {row.label}
                    </code>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant="outline" className="h-4 px-1 text-[9px] text-muted-foreground">
                        {meta.label}
                      </Badge>
                      {row.status === 'changed' && row.hammingDistance !== undefined && (
                        <Badge
                          variant="outline"
                          className="h-4 px-1 text-[9px] border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        >
                          hamming {row.hammingDistance}
                        </Badge>
                      )}
                      {row.status === 'changed' && row.hammingDistance === undefined && (
                        <Badge
                          variant="outline"
                          className="h-4 px-1 text-[9px] border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                        >
                          length differs
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className={cn('border-l pl-2', meta.leftCellBg)}>
                    {row.leftSequence === null ? (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <pre className="max-h-32 overflow-y-auto break-all whitespace-pre-wrap rounded bg-muted/30 p-1.5 font-mono text-[10px] leading-relaxed text-foreground">
                          {row.leftSequence}
                        </pre>
                        {row.leftDescription && (
                          <span className="text-[10px] text-muted-foreground">{row.leftDescription}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={cn('border-l pl-2', meta.rightCellBg)}>
                    {row.rightSequence === null ? (
                      <span className="text-[11px] italic text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <pre className="max-h-32 overflow-y-auto break-all whitespace-pre-wrap rounded bg-muted/30 p-1.5 font-mono text-[10px] leading-relaxed text-foreground">
                          {row.rightSequence}
                        </pre>
                        {row.rightDescription && (
                          <span className="text-[10px] text-muted-foreground">{row.rightDescription}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function JobDiffView() {
  const { data: jobs, isLoading } = useJobs();

  const [jobAId, setJobAId] = React.useState<string | null>(null);
  const [jobBId, setJobBId] = React.useState<string | null>(null);

  // Default to the two most recently COMPLETED jobs (or just the two most
  // recent jobs if fewer than two are completed). Runs once when the jobs
  // list first becomes available.
  const defaultsApplied = React.useRef(false);
  React.useEffect(() => {
    if (defaultsApplied.current) return;
    if (!jobs || jobs.length === 0) return;
    defaultsApplied.current = true;

    const completed = jobs.filter((j) => j.status === 'completed');
    const pool = completed.length >= 2 ? completed : jobs;
    if (pool.length >= 1) setJobAId(pool[0].id);
    if (pool.length >= 2) setJobBId(pool[1].id);
  }, [jobs]);

  const jobA = React.useMemo(
    () => jobs?.find((j) => j.id === jobAId) ?? null,
    [jobs, jobAId],
  );
  const jobB = React.useMemo(
    () => jobs?.find((j) => j.id === jobBId) ?? null,
    [jobs, jobBId],
  );

  const handleSwap = React.useCallback(() => {
    setJobAId(jobBId);
    setJobBId(jobAId);
  }, [jobAId, jobBId]);

  // Memoize the diff computations — pure helpers, only depend on the two
  // selected jobs' inputPayload + cliArgs.
  const payloadDiff = React.useMemo<DiffEntry[]>(() => {
    if (!jobA || !jobB) return [];
    return diffJsonPayloads(jobA.inputPayload, jobB.inputPayload);
  }, [jobA, jobB]);

  const summary = React.useMemo(
    () => summarizeDiff(payloadDiff),
    [payloadDiff],
  );

  const cliDiff = React.useMemo(() => {
    if (!jobA || !jobB) return { left: [], right: [], common: [], leftOnly: [], rightOnly: [] };
    return diffCliArgs(jobA.cliArgs, jobB.cliArgs);
  }, [jobA, jobB]);

  // Result-surface diffs — only meaningful when both jobs have a result.
  const bothHaveResult = !!(jobA?.result && jobB?.result);
  const anyHasSequences = !!(
    (jobA?.result?.sequences && jobA.result.sequences.length > 0) ||
    (jobB?.result?.sequences && jobB.result.sequences.length > 0)
  );

  const metricDiff = React.useMemo<MetricDiff[]>(() => {
    if (!bothHaveResult) return [];
    return diffMetrics(jobA!.result!.metrics, jobB!.result!.metrics);
  }, [jobA, jobB, bothHaveResult]);

  const metricSummary = React.useMemo<MetricSummary | null>(() => {
    if (!bothHaveResult) return null;
    return summarizeMetricDiff(metricDiff);
  }, [metricDiff, bothHaveResult]);

  const outputFileDiff = React.useMemo<OutputFileDiff[]>(() => {
    if (!bothHaveResult) return [];
    return diffOutputFiles(jobA!.result!.outputFiles, jobB!.result!.outputFiles);
  }, [jobA, jobB, bothHaveResult]);

  const sequenceDiff = React.useMemo<SequenceDiff[]>(() => {
    if (!bothHaveResult) return [];
    return diffSequences(jobA!.result?.sequences, jobB!.result?.sequences);
  }, [jobA, jobB, bothHaveResult]);

  // ----- Render -----
  if (isLoading) {
    return (
      <div className="animate-fade-in-up space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Job Diff</h1>
          <p className="text-sm text-muted-foreground">
            Compare two jobs&apos; input payloads and CLI args field-by-field.
          </p>
        </div>
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          Loading jobs…
        </div>
      </div>
    );
  }

  const jobsForSelect = jobs ?? [];
  const hasJobs = jobsForSelect.length > 0;
  const bothSelected = !!jobA && !!jobB;

  return (
    <div className="animate-fade-in-up space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Job Diff</h1>
        <p className="text-sm text-muted-foreground">
          Compare two jobs&apos; input payloads and CLI args field-by-field.
        </p>
      </div>

      {/* Job selectors + swap */}
      <Card>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <JobSelect
              value={jobAId}
              onChange={setJobAId}
              jobs={jobsForSelect}
              placeholder="Select Job A"
              label="Job A"
              accent="a"
            />
            <JobSelect
              value={jobBId}
              onChange={setJobBId}
              jobs={jobsForSelect}
              placeholder="Select Job B"
              label="Job B"
              accent="b"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {jobA && (
                <span className="flex items-center gap-1">
                  A:
                  <ModelTypeBadge modelType={jobA.modelType} />
                  <span className="truncate font-medium text-foreground">{jobA.title}</span>
                </span>
              )}
              {jobA && jobB && <span className="text-border">·</span>}
              {jobB && (
                <span className="flex items-center gap-1">
                  B:
                  <ModelTypeBadge modelType={jobB.modelType} />
                  <span className="truncate font-medium text-foreground">{jobB.title}</span>
                </span>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSwap}
              disabled={!bothSelected}
              className="gap-1.5"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Swap A ↔ B
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Empty state */}
      {!hasJobs && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <GitCompare className="h-6 w-6 text-muted-foreground" />
          </div>
          <div>
            <div className="text-sm font-medium">No jobs to diff yet</div>
            <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Run a job from any of the model designers (RFD3, RF3, MPNN) to
              populate the diff selector.
            </div>
          </div>
        </div>
      )}

      {hasJobs && !bothSelected && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <GitCompare className="h-6 w-6 text-muted-foreground" />
          </div>
          <div>
            <div className="text-sm font-medium">Select two jobs above to see their diff</div>
            <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Pick a Job A and Job B from the dropdowns. The diff will compute
              automatically as soon as both are selected.
            </div>
          </div>
        </div>
      )}

      {/* Diff results */}
      {bothSelected && (
        <div className="space-y-4">
          <SummaryRow summary={summary} metricSummary={metricSummary} />
          <PayloadDiffSection entries={payloadDiff} />
          <CliArgsDiffSection cliDiff={cliDiff} />
          <ResultMetricsDiffSection rows={metricDiff} bothHaveResult={bothHaveResult} />
          <OutputFilesDiffSection rows={outputFileDiff} bothHaveResult={bothHaveResult} />
          <SequencesDiffSection
            rows={sequenceDiff}
            bothHaveResult={bothHaveResult}
            anyHasSequences={anyHasSequences}
          />
        </div>
      )}
    </div>
  );
}
