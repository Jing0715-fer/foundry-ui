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
import { ModelTypeBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';
import {
  diffJsonPayloads,
  diffCliArgs,
  summarizeDiff,
  type DiffEntry,
  type DiffStatus,
  type DiffSummary,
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

/** Summary card row — 5 mini stat cards. */
function SummaryRow({ summary }: { summary: DiffSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
    <Card>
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
          <SummaryRow summary={summary} />
          <PayloadDiffSection entries={payloadDiff} />
          <CliArgsDiffSection cliDiff={cliDiff} />
        </div>
      )}
    </div>
  );
}
