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
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  File,
  Workflow,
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
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { ModelTypeBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';
import { formatBytes } from '@/lib/export-utils';
import { useAppStore } from '@/lib/store';
import type { PipelineSpec } from '@/components/views/pipeline-builder';
import {
  diffJsonPayloads,
  diffCliArgs,
  summarizeDiff,
  diffMetrics,
  diffOutputFiles,
  diffSequences,
  buildDiffTree,
  diffPipelines,
  type DiffEntry,
  type DiffStatus,
  type DiffSummary,
  type DiffTreeNode,
  type MetricDiff,
  type OutputFileDiff,
  type PipelineDiffResult,
  type PipelineStageDiff,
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

/**
 * Task 24-b Feature 2 — Strip `createdAt` and `updatedAt` keys (top-level AND
 * nested, recursively) from a parsed pipeline spec. Returns a new object; does
 * not mutate the input. Used by the "Exclude timestamps" toggle in
 * PipelinesDiffMode so the full-spec JSON diff isn't drowned out by
 * near-always-changed timestamp fields.
 *
 * Kept inline (not in `@/lib/job-diff`) so the lib stays pure of view-layer
 * concerns — the decision to strip timestamps is a UX preference, not a
 * semantic property of the diff.
 */
function stripTimestamps(spec: unknown): unknown {
  if (Array.isArray(spec)) {
    return spec.map(stripTimestamps);
  }
  if (spec && typeof spec === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(spec as Record<string, unknown>)) {
      if (k === 'createdAt' || k === 'updatedAt') continue;
      out[k] = stripTimestamps(v);
    }
    return out;
  }
  return spec;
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
        'stat-card-23r rounded-lg border p-3 transition-colors',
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

/** Input payload diff section — 2-column grid of DiffRow entries, with a Flat/Tree toggle. */
function PayloadDiffSection({
  entries,
  title = 'Input payload diff',
  description = 'Deep recursive diff of the parsed JSON inputPayload for each job. Field paths are shown in dotted notation.',
  leftLabel = 'Job A',
  rightLabel = 'Job B',
  emptyText = 'Input payloads are identical.',
  cardClassName,
  headerExtra,
}: {
  entries: DiffEntry[];
  title?: string;
  description?: string;
  leftLabel?: string;
  rightLabel?: string;
  emptyText?: string;
  cardClassName?: string;
  /**
   * Optional extra content rendered in the CardTitle row (after the Flat/Tree
   * toggle). Used by PipelinesDiffMode to mount the "Exclude timestamps"
   * Switch (Task 24-b Feature 2).
   */
  headerExtra?: React.ReactNode;
}) {
  const [diffMode, setDiffMode] = React.useState<'flat' | 'tree'>('flat');
  // Task 24-b Feature 3 — expanded-paths Set is OWNED here (lifted up from
  // DiffTreeRenderer) so it survives Flat→Tree→Flat toggles. DiffTreeRenderer
  // unmounts on toggle and previously lost all expansion state.
  const [expandedPaths, setExpandedPaths] = React.useState<Set<string>>(new Set());
  const togglePath = React.useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);
  return (
    <Card className={cn('focus-ring-21r', cardClassName)}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <FileJson className="h-4 w-4 text-primary" />
          {title}
          <Badge variant="secondary" className="text-[10px]">
            {entries.length} {entries.length === 1 ? 'field' : 'fields'}
          </Badge>
          <div
            className="segmented-toggle-23r ml-auto flex shrink-0 items-center gap-0.5 rounded-md border bg-muted/30 p-0.5"
            role="group"
            aria-label="Diff display mode"
          >
            <button
              type="button"
              onClick={() => setDiffMode('flat')}
              aria-pressed={diffMode === 'flat'}
              className={cn(
                'segmented-btn-23r rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                diffMode === 'flat' && 'is-active',
                diffMode !== 'flat' &&
                  'text-muted-foreground hover:text-foreground',
                diffMode === 'flat' && 'bg-primary/10 text-primary',
              )}
            >
              Flat
            </button>
            <button
              type="button"
              onClick={() => setDiffMode('tree')}
              aria-pressed={diffMode === 'tree'}
              className={cn(
                'segmented-btn-23r rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                diffMode === 'tree' && 'is-active',
                diffMode !== 'tree' &&
                  'text-muted-foreground hover:text-foreground',
                diffMode === 'tree' && 'bg-primary/10 text-primary',
              )}
            >
              Tree
            </button>
          </div>
          {headerExtra}
        </CardTitle>
        <CardDescription className="text-xs">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-2 grid grid-cols-1 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid-cols-2 sm:gap-3">
          <div>{leftLabel}</div>
          <div className="sm:border-l sm:pl-3">{rightLabel}</div>
        </div>
        {diffMode === 'flat' ? (
          <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
            {entries.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Check className="h-4 w-4 text-emerald-500" />
                {emptyText}
              </div>
            ) : (
              entries.map((entry, i) => <DiffRow key={`${entry.key}-${i}`} entry={entry} />)
            )}
          </div>
        ) : (
          <DiffTreeRenderer
            entries={entries}
            emptyText={emptyText}
            expanded={expandedPaths}
            onTogglePath={togglePath}
          />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Tree-view renderer for a flat DiffEntry list. Builds the tree once via
 * `buildDiffTree` (memoized) and renders each top-level node recursively.
 * Internal nodes are collapsible (chevron toggles expanded state, tracked in
 * a Set<string> of expanded paths). Leaf nodes render like the flat DiffRow.
 *
 * Depth is capped at 6 levels — deeper nodes render as flat leaf rows using
 * their full dotted path (no further indentation) to avoid runaway nesting.
 */
function DiffTreeRenderer({
  entries,
  emptyText,
  expanded,
  onTogglePath,
}: {
  entries: DiffEntry[];
  emptyText: string;
  /**
   * Task 24-b Feature 3 — expanded-paths Set is now OWNED by the parent
   * PayloadDiffSection (lifted up from here) so it survives Flat→Tree→Flat
   * toggles. DiffTreeRenderer is a controlled component (no internal state
   * for expanded paths).
   */
  expanded: Set<string>;
  onTogglePath: (path: string) => void;
}) {
  const tree = React.useMemo(() => buildDiffTree(entries), [entries]);
  return (
    <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
      {tree.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Check className="h-4 w-4 text-emerald-500" />
          {emptyText}
        </div>
      ) : (
        tree.map((node, i) => (
          <DiffTreeRow
            key={`${node.path || '(root)'}-${i}`}
            node={node}
            depth={0}
            expanded={expanded}
            onToggle={onTogglePath}
          />
        ))
      )}
    </div>
  );
}

/** Indentation helper — 1.5rem per depth level, anchored at 0.75rem. */
function treeIndentStyle(depth: number): React.CSSProperties {
  return { paddingLeft: `${0.75 + depth * 1.5}rem` };
}

/**
 * Recursive tree row. Three rendering branches:
 *  1. depth >= 6: flat leaf row (full path) + descendants flat (no further indent).
 *  2. isLeaf: leaf row with local key + values (like the flat DiffRow).
 *  3. internal: collapsible summary row (folder icon + status badge + child count).
 */
function DiffTreeRow({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: DiffTreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  // Depth cap: render this node and all descendants as flat leaf rows.
  if (depth >= 6) {
    return (
      <>
        <FlatLeafRow node={node} />
        {node.children.map((child, i) => (
          <DiffTreeRow
            key={`${child.path || '(root)'}-${i}`}
            node={child}
            depth={depth}
            expanded={expanded}
            onToggle={onToggle}
          />
        ))}
      </>
    );
  }

  if (node.isLeaf) {
    return <LeafTreeRow node={node} depth={depth} />;
  }

  return (
    <InternalTreeRow
      node={node}
      depth={depth}
      expanded={expanded}
      onToggle={onToggle}
    />
  );
}

/** Leaf row in tree mode — renders like the flat DiffRow, indented by depth. */
function LeafTreeRow({ node, depth }: { node: DiffTreeNode; depth: number }) {
  const meta = STATUS_META[node.status];
  const StatusIcon = meta.Icon;
  return (
    <div
      className={cn(
        'tree-node-23r grid grid-cols-1 gap-2 border-l-2 border-b px-3 py-2.5 sm:grid-cols-2 sm:gap-3',
        meta.border,
        PAYLOAD_ROW_22R[node.status],
      )}
      style={treeIndentStyle(depth)}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <File className="tree-leaf-icon-23r h-3 w-3" aria-hidden />
          <StatusIcon className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
          <code
            className="truncate font-mono text-[11px] font-medium text-foreground"
            title={node.path}
          >
            {node.key || '(root)'}
          </code>
          <Badge variant="outline" className={cn('h-4 px-1 text-[9px]', meta.chip)}>
            {meta.label}
          </Badge>
        </div>
        {renderValue(node.leftValue, node.leftType)}
      </div>
      <div className="flex flex-col gap-1 sm:border-l sm:pl-3">
        <div className="flex items-center gap-2 sm:opacity-0">
          <span className="text-[9px] text-muted-foreground">B</span>
        </div>
        {renderValue(node.rightValue, node.rightType)}
      </div>
    </div>
  );
}

/**
 * Internal (collapsible) row in tree mode. Shows a folder icon + key + status
 * badge + child count. When expanded, children render recursively.
 */
function InternalTreeRow({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: DiffTreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  const isExpanded = expanded.has(node.path);
  const meta = STATUS_META[node.status];
  const childCount = node.children.length;
  return (
    <>
      <button
        type="button"
        onClick={() => onToggle(node.path)}
        aria-expanded={isExpanded}
        className={cn(
          'tree-node-23r',
          isExpanded && 'is-expanded',
          'flex w-full items-center gap-2 border-l-2 border-b px-3 py-2 text-left transition-colors hover:bg-muted/40',
          meta.border,
          PAYLOAD_ROW_22R[node.status],
        )}
        style={treeIndentStyle(depth)}
      >
        {isExpanded ? (
          <ChevronDown className="tree-expand-icon-23r h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
        ) : (
          <ChevronRight className="tree-expand-icon-23r h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
        )}
        {isExpanded ? (
          <FolderOpen className="tree-folder-icon-23r h-3.5 w-3.5" aria-hidden />
        ) : (
          <Folder className="tree-folder-icon-23r h-3.5 w-3.5" aria-hidden />
        )}
        <code
          className="truncate font-mono text-[11px] font-medium text-foreground"
          title={node.path}
        >
          {node.key || '(root)'}
        </code>
        <Badge variant="outline" className={cn('h-4 px-1 text-[9px]', meta.chip)}>
          {meta.label}
        </Badge>
        <Badge variant="secondary" className="h-4 px-1 text-[9px]">
          {childCount} {childCount === 1 ? 'child' : 'children'}
        </Badge>
      </button>
      {isExpanded &&
        node.children.map((child, i) => (
          <DiffTreeRow
            key={`${child.path || '(root)'}-${i}`}
            node={child}
            depth={depth + 1}
            expanded={expanded}
            onToggle={onToggle}
          />
        ))}
    </>
  );
}

/**
 * Flat leaf row used at depth >= 6 to avoid runaway indentation. Shows the
 * full dotted path (since there's no indentation context). For internal
 * nodes (rare at this depth), only the path + status badge are shown.
 */
function FlatLeafRow({ node }: { node: DiffTreeNode }) {
  const meta = STATUS_META[node.status];
  const StatusIcon = meta.Icon;
  return (
    <div
      className={cn(
        'tree-node-23r grid grid-cols-1 gap-2 border-l-2 border-b px-3 py-2.5 sm:grid-cols-2 sm:gap-3',
        meta.border,
        PAYLOAD_ROW_22R[node.status],
      )}
      style={treeIndentStyle(6)}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <File className="tree-leaf-icon-23r h-3 w-3" aria-hidden />
          <StatusIcon className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
          <code
            className="truncate font-mono text-[11px] font-medium text-foreground"
            title={node.path}
          >
            {node.path || '(root)'}
          </code>
          <Badge variant="outline" className={cn('h-4 px-1 text-[9px]', meta.chip)}>
            {meta.label}
          </Badge>
        </div>
        {node.isLeaf ? renderValue(node.leftValue, node.leftType) : null}
      </div>
      <div className="flex flex-col gap-1 sm:border-l sm:pl-3">
        <div className="flex items-center gap-2 sm:opacity-0">
          <span className="text-[9px] text-muted-foreground">B</span>
        </div>
        {node.isLeaf ? renderValue(node.rightValue, node.rightType) : null}
      </div>
    </div>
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
// Pipeline-diff mode (Task 23-b Feature 2)
// ---------------------------------------------------------------------------

/**
 * localStorage keys — mirrored from `pipeline-builder.tsx` (which 23-a owns).
 * Defined here so we can READ saved pipelines without modifying the Pipeline
 * Builder view. If the Pipeline Builder ever changes its keys, this constant
 * must be updated to match.
 */
const PIPELINE_SAVED_PREFIX = 'foundry:pipeline:';
const PIPELINE_SAVED_INDEX_KEY = 'foundry:pipelines:index';

/** Read the list of saved pipeline names from localStorage. SSR-safe. */
function listSavedPipelines(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PIPELINE_SAVED_INDEX_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Read a single saved pipeline spec by name. SSR-safe. */
function loadSavedPipeline(name: string): PipelineSpec | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PIPELINE_SAVED_PREFIX + name);
    if (!raw) return null;
    return JSON.parse(raw) as PipelineSpec;
  } catch {
    return null;
  }
}

/** Per-status styling for pipeline stage diff rows. */
const PIPELINE_STAGE_STATUS_META: Record<
  PipelineStageDiff['status'],
  { border: string; rowBg: string; label: string }
> = {
  'only-left': {
    border: 'border-l-rose-500',
    rowBg: '',
    label: 'Only-A',
  },
  'only-right': {
    border: 'border-l-emerald-500',
    rowBg: '',
    label: 'Only-B',
  },
  'model-changed': {
    border: 'border-l-amber-500',
    rowBg: 'bg-amber-500/5',
    label: 'Model changed',
  },
  'cli-changed': {
    border: 'border-l-cyan-500',
    rowBg: 'bg-cyan-500/5',
    label: 'CLI changed',
  },
  identical: {
    border: 'border-l-border',
    rowBg: '',
    label: 'Identical',
  },
};

/** Task 22-c row-polish class per pipeline stage diff status. */
const PIPELINE_STAGE_ROW_22R: Record<PipelineStageDiff['status'], string> = {
  'only-left': 'diff-row-removed-22r',
  'only-right': 'diff-row-added-22r',
  'model-changed': 'diff-row-changed-22r',
  'cli-changed': 'diff-row-changed-22r',
  identical: 'diff-row-equal-22r',
};

/** Truncate a CLI args string for display, with an ellipsis. */
function truncateCliArgs(s: string | undefined, max = 60): string {
  if (!s) return '';
  return s.length > max ? s.slice(0, max) + '\u2026' : s;
}

/** Saved-pipeline-name dropdown — mirrors JobSelect's shape. */
function PipelineSelect({
  value,
  onChange,
  names,
  placeholder,
  label,
  accent,
}: {
  value: string | null;
  onChange: (name: string) => void;
  names: string[];
  placeholder: string;
  label: string;
  accent: 'a' | 'b';
}) {
  const accentRing = accent === 'a' ? 'ring-primary/30' : 'ring-chart-3/30';
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </label>
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger
          className={cn('focus-visible:ring-2 w-full ring-offset-0', accentRing)}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-80">
          {names.length === 0 ? (
            <div className="px-2 py-3 text-xs text-muted-foreground">
              No saved pipelines
            </div>
          ) : (
            names.map((name) => (
              <SelectItem key={name} value={name} className="flex items-center gap-2">
                <Workflow className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{name}</span>
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Summary card row for the pipeline stage diff — 4 cards. */
function PipelineSummaryRow({
  summary,
}: {
  summary: PipelineDiffResult['summary'];
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Workflow className="h-3 w-3" />
        Pipeline stages
      </div>
      <div className="stat-grid-22r grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryStat
          label="Stages added"
          count={summary.added}
          Icon={Plus}
          className="border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
        />
        <SummaryStat
          label="Stages removed"
          count={summary.removed}
          Icon={Minus}
          className="border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400"
        />
        <SummaryStat
          label="Stages changed"
          count={summary.changed}
          Icon={ArrowLeftRight}
          className="border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-400"
        />
        <SummaryStat
          label="Stages identical"
          count={summary.identical}
          Icon={Check}
          className="border-border bg-muted/30 text-muted-foreground"
        />
      </div>
    </div>
  );
}

/**
 * Task 24-b Feature 1 — Compact inline diff of a single pipeline stage's
 * inputPayload JSON, rendered in the expanded row beneath a stage. Shows
 * only differences (equal entries are filtered out for compactness).
 *
 *  - Both payloads undefined          → muted "Input payloads identical" message.
 *  - Only one side defined             → "Only in A" / "Only in B" badge + the
 *                                        defined side's raw JSON in a <pre>.
 *  - Both defined, entries all equal   → muted "Input payloads identical" message.
 *  - Both defined, some entries differ → 4-column grid (path | A | B | status).
 *
 * Deliberately does NOT reuse PayloadDiffSection (too heavy for an inline
 * expandable — no Flat/Tree toggle, no summary cards, no scroll container).
 */
function StageInputPayloadDiff({
  leftPayload,
  rightPayload,
}: {
  leftPayload?: string;
  rightPayload?: string;
}) {
  // Both undefined → nothing to show. (Caller should not render the chevron
  // in this case, but we defend against it anyway.)
  if (leftPayload === undefined && rightPayload === undefined) {
    return (
      <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
        <Check className="h-4 w-4 text-emerald-500" />
        Input payloads identical.
      </div>
    );
  }

  // Only one side defined → show a one-sided badge + the raw JSON.
  if (leftPayload !== undefined && rightPayload === undefined) {
    return (
      <div className="flex flex-col gap-2 py-2">
        <Badge variant="outline" className="w-fit border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400">
          Only in A
        </Badge>
        <pre className="overflow-x-auto rounded bg-muted/30 p-2 font-mono text-[11px] text-foreground">
          {leftPayload || '(empty)'}
        </pre>
      </div>
    );
  }
  if (leftPayload === undefined && rightPayload !== undefined) {
    return (
      <div className="flex flex-col gap-2 py-2">
        <Badge variant="outline" className="w-fit border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          Only in B
        </Badge>
        <pre className="overflow-x-auto rounded bg-muted/30 p-2 font-mono text-[11px] text-foreground">
          {rightPayload || '(empty)'}
        </pre>
      </div>
    );
  }

  // Both defined → compute diff, filter to non-equal entries for compactness.
  const entries = diffJsonPayloads(leftPayload!, rightPayload!);
  const diffEntries = entries.filter((e) => e.status !== 'equal');

  if (diffEntries.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
        <Check className="h-4 w-4 text-emerald-500" />
        Input payloads identical.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-1 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid-cols-4 sm:gap-3">
        <div>Path</div>
        <div className="sm:border-l sm:pl-2">A value</div>
        <div className="sm:border-l sm:pl-2">B value</div>
        <div className="sm:border-l sm:pl-2">Status</div>
      </div>
      <div className="max-h-64 overflow-y-auto rounded-md border bg-card/30">
        {diffEntries.map((entry, i) => {
          const meta = STATUS_META[entry.status];
          const StatusIcon = meta.Icon;
          return (
            <div
              key={`${entry.key}-${i}`}
              className={cn(
                'grid grid-cols-1 gap-2 border-l-2 border-b px-3 py-2 sm:grid-cols-4 sm:gap-3',
                meta.border,
                PAYLOAD_ROW_22R[entry.status],
              )}
            >
              <div className="flex items-center gap-1.5">
                <StatusIcon className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                <code
                  className="truncate font-mono text-[11px] font-medium text-foreground"
                  title={entry.key}
                >
                  {entry.key || '(root)'}
                </code>
              </div>
              <div className="sm:border-l sm:pl-2">
                {renderValue(entry.left, entry.leftType)}
              </div>
              <div className="sm:border-l sm:pl-2">
                {renderValue(entry.right, entry.rightType)}
              </div>
              <div className="sm:border-l sm:pl-2">
                <Badge variant="outline" className={cn('h-4 px-1 text-[9px]', meta.chip)}>
                  {meta.label}
                </Badge>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Pipeline stages diff section — 5-column grid (title, A model, A cli, B
 * model, B cli). Task 24-b Feature 1: each stage row present in BOTH
 * pipelines has a chevron button that expands an inline inputPayload JSON
 * diff beneath the row.
 */
function PipelineStagesDiffSection({
  stages,
}: {
  stages: PipelineStageDiff[];
}) {
  const total = stages.length;
  // Task 24-b Feature 1 — track which stage rows are expanded to show their
  // per-stage inputPayload diff. Keyed by stage title (unique within the diff
  // output because diffPipelines dedupes by title within each side).
  const [expandedStages, setExpandedStages] = React.useState<Set<string>>(new Set());
  const toggleStage = React.useCallback((title: string) => {
    setExpandedStages((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }, []);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Workflow className="h-4 w-4 text-primary" />
          Stages diff
          <Badge variant="secondary" className="text-[10px]">
            {total} {total === 1 ? 'stage' : 'stages'}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs">
          Stages matched by title (case-insensitive). Compares modelType and
          cliArgs per stage. Click the chevron next to a matched stage to
          expand its per-stage inputPayload JSON diff. Truncated cliArgs show
          the full string on hover.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-5 gap-2 border-b pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <div className="col-span-2 sm:col-span-1">Stage title</div>
          <div className="border-l pl-2">A model</div>
          <div className="border-l pl-2">A cliArgs</div>
          <div className="border-l pl-2">B model</div>
          <div className="border-l pl-2">B cliArgs</div>
        </div>
        <div className="max-h-96 overflow-y-auto rounded-md border bg-card/30">
          {total === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Check className="h-4 w-4 text-emerald-500" />
              No stages in either pipeline.
            </div>
          ) : (
            stages.map((row, i) => {
              const meta = PIPELINE_STAGE_STATUS_META[row.status];
              // Task 24-b Feature 1 — only stages present in BOTH pipelines
              // have an inputPayload to diff. One-sided stages (only-left /
              // only-right) have nothing to compare, so no chevron. Also
              // require at least one side to have a defined inputPayload
              // (defensive — the field is required on PipelineStage but
              // optional on PipelineStageInput).
              const canExpand =
                row.status !== 'only-left' &&
                row.status !== 'only-right' &&
                (row.leftInputPayload !== undefined ||
                  row.rightInputPayload !== undefined);
              const isExpanded = canExpand && expandedStages.has(row.title);
              return (
                <React.Fragment key={`${row.title}-${i}`}>
                  <div
                    className={cn(
                      'grid grid-cols-5 gap-2 border-l-2 border-b px-3 py-2.5',
                      meta.border,
                      meta.rowBg,
                      PIPELINE_STAGE_ROW_22R[row.status],
                    )}
                  >
                    <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                      <div className="flex items-center gap-1.5">
                        {canExpand && (
                          <button
                            type="button"
                            onClick={() => toggleStage(row.title)}
                            aria-expanded={isExpanded}
                            title={
                              isExpanded
                                ? 'Collapse inputPayload diff'
                                : 'Expand inputPayload diff'
                            }
                            className="focus-visible:ring-2 focus-visible:ring-primary/50 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-muted/60 focus:outline-none"
                          >
                            <ChevronRight
                              className={cn(
                                'h-3 w-3 motion-safe:transition-transform',
                                isExpanded && 'rotate-90',
                              )}
                              aria-hidden
                            />
                          </button>
                        )}
                        <code
                          className="truncate font-mono text-[11px] font-medium text-foreground"
                          title={row.title}
                        >
                          {row.title || '(untitled)'}
                        </code>
                      </div>
                      <Badge variant="outline" className="h-4 w-fit px-1 text-[9px] text-muted-foreground">
                        {meta.label}
                      </Badge>
                    </div>
                    <div className="border-l pl-2">
                      {row.leftModelType ? (
                        <code className="font-mono text-[11px] text-foreground">{row.leftModelType}</code>
                      ) : (
                        <span className="text-[11px] italic text-muted-foreground">&mdash;</span>
                      )}
                    </div>
                    <div className="border-l pl-2">
                      {row.leftCliArgs ? (
                        <code
                          className="break-all font-mono text-[10px] text-foreground"
                          title={row.leftCliArgs}
                        >
                          {truncateCliArgs(row.leftCliArgs)}
                        </code>
                      ) : (
                        <span className="text-[11px] italic text-muted-foreground">&mdash;</span>
                      )}
                    </div>
                    <div className="border-l pl-2">
                      {row.rightModelType ? (
                        <code className="font-mono text-[11px] text-foreground">{row.rightModelType}</code>
                      ) : (
                        <span className="text-[11px] italic text-muted-foreground">&mdash;</span>
                      )}
                    </div>
                    <div className="border-l pl-2">
                      {row.rightCliArgs ? (
                        <code
                          className="break-all font-mono text-[10px] text-foreground"
                          title={row.rightCliArgs}
                        >
                          {truncateCliArgs(row.rightCliArgs)}
                        </code>
                      ) : (
                        <span className="text-[11px] italic text-muted-foreground">&mdash;</span>
                      )}
                    </div>
                  </div>
                  {isExpanded && (
                    <div
                      className={cn(
                        'border-l-2 border-b bg-muted/20 px-4 py-3',
                        meta.border,
                      )}
                    >
                      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <FileJson className="h-3 w-3" />
                        Input payload diff
                      </div>
                      <StageInputPayloadDiff
                        leftPayload={row.leftInputPayload}
                        rightPayload={row.rightInputPayload}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * "Compare two pipelines" mode. Reads saved pipelines from localStorage (same
 * keys as the Pipeline Builder), shows two selectors, computes the stage diff
 * via `diffPipelines` and a full-spec JSON diff via `diffJsonPayloads` (with
 * the new tree renderer toggle). Falls back to a friendly empty state with an
 * "Open Pipeline Builder" button when no pipelines are saved.
 */
function PipelinesDiffMode() {
  const [savedNames, setSavedNames] = React.useState<string[]>([]);
  const [pipelineAName, setPipelineAName] = React.useState<string | null>(null);
  const [pipelineBName, setPipelineBName] = React.useState<string | null>(null);

  // Hydrate saved pipeline names on mount + on window focus (so a pipeline
  // saved in another tab / in the Pipeline Builder view shows up here without
  // a manual refresh).
  const refreshSaved = React.useCallback(() => {
    setSavedNames(listSavedPipelines());
  }, []);

  React.useEffect(() => {
    refreshSaved();
    const onFocus = () => refreshSaved();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshSaved]);

  // Default-select the first two saved pipelines (once, when the list first
  // becomes non-empty).
  const defaultsApplied = React.useRef(false);
  React.useEffect(() => {
    if (defaultsApplied.current) return;
    if (savedNames.length === 0) return;
    defaultsApplied.current = true;
    if (savedNames.length >= 1) setPipelineAName(savedNames[0]);
    if (savedNames.length >= 2) setPipelineBName(savedNames[1]);
  }, [savedNames]);

  const specA = React.useMemo(
    () => (pipelineAName ? loadSavedPipeline(pipelineAName) : null),
    [pipelineAName],
  );
  const specB = React.useMemo(
    () => (pipelineBName ? loadSavedPipeline(pipelineBName) : null),
    [pipelineBName],
  );

  const stageDiff = React.useMemo<PipelineDiffResult | null>(() => {
    if (!specA || !specB) return null;
    return diffPipelines(specA, specB);
  }, [specA, specB]);

  // Task 24-b Feature 2 — exclude createdAt/updatedAt from the full-spec diff
  // by default (they're almost always "Changed" and drown out meaningful
  // diffs). The Switch in the PayloadDiffSection header toggles this.
  const [excludeTimestamps, setExcludeTimestamps] = React.useState(true);

  const specDiff = React.useMemo<DiffEntry[]>(() => {
    if (!specA || !specB) return [];
    const aForDiff = excludeTimestamps ? stripTimestamps(specA) : specA;
    const bForDiff = excludeTimestamps ? stripTimestamps(specB) : specB;
    return diffJsonPayloads(
      JSON.stringify(aForDiff, null, 2),
      JSON.stringify(bForDiff, null, 2),
    );
  }, [specA, specB, excludeTimestamps]);

  const handleSwap = React.useCallback(() => {
    setPipelineAName(pipelineBName);
    setPipelineBName(pipelineAName);
  }, [pipelineAName, pipelineBName]);

  // Friendly empty state.
  if (savedNames.length === 0) {
    return (
      <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Workflow className="h-6 w-6 text-muted-foreground" />
        </div>
        <div>
          <div className="text-sm font-medium">No saved pipelines yet</div>
          <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            Save a pipeline from the Pipeline Builder&apos;s Export button first.
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => useAppStore.getState().setActiveView('pipeline')}
        >
          <Workflow className="h-3.5 w-3.5" />
          Open Pipeline Builder
        </Button>
      </div>
    );
  }

  const bothSelected = !!specA && !!specB;

  return (
    <div className="space-y-4">
      {/* Pipeline selectors + swap */}
      <Card>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <PipelineSelect
              value={pipelineAName}
              onChange={setPipelineAName}
              names={savedNames}
              placeholder="Select Pipeline A"
              label="Pipeline A"
              accent="a"
            />
            <PipelineSelect
              value={pipelineBName}
              onChange={setPipelineBName}
              names={savedNames}
              placeholder="Select Pipeline B"
              label="Pipeline B"
              accent="b"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {specA && (
                <span className="flex items-center gap-1">
                  A:
                  <span className="truncate font-medium text-foreground">{specA.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {specA.stages.length} {specA.stages.length === 1 ? 'stage' : 'stages'}
                  </Badge>
                </span>
              )}
              {specA && specB && <span className="text-border">&middot;</span>}
              {specB && (
                <span className="flex items-center gap-1">
                  B:
                  <span className="truncate font-medium text-foreground">{specB.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {specB.stages.length} {specB.stages.length === 1 ? 'stage' : 'stages'}
                  </Badge>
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
              Swap A &harr; B
            </Button>
          </div>
        </CardContent>
      </Card>

      {!bothSelected && (
        <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <GitCompare className="h-6 w-6 text-muted-foreground" />
          </div>
          <div>
            <div className="text-sm font-medium">Select two pipelines above to see their diff</div>
            <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Pick a Pipeline A and Pipeline B from the dropdowns. The diff
              will compute automatically as soon as both are selected.
            </div>
          </div>
        </div>
      )}

      {bothSelected && stageDiff && (
        <div className="space-y-4">
          <PipelineSummaryRow summary={stageDiff.summary} />
          <PipelineStagesDiffSection stages={stageDiff.stages} />
          <PayloadDiffSection
            entries={specDiff}
            title="Full spec JSON diff"
            description="Deep recursive diff of the two pipelines' serialized JSON specs. Toggle Flat/Tree to switch between dotted-path and hierarchical views. Use 'Exclude timestamps' to hide createdAt/updatedAt noise."
            leftLabel="Pipeline A"
            rightLabel="Pipeline B"
            emptyText="Pipeline specs are identical."
            headerExtra={
              <label className="flex shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Switch
                  checked={excludeTimestamps}
                  onCheckedChange={setExcludeTimestamps}
                  aria-label="Exclude timestamps from diff"
                />
                Exclude timestamps
              </label>
            }
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function JobDiffView() {
  const { data: jobs, isLoading } = useJobs();

  // Top-level mode toggle: compare two JOBS (default, existing behavior) or
  // two saved PIPELINES (Feature 2).
  const [mode, setMode] = React.useState<'jobs' | 'pipelines'>('jobs');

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
            Compare two jobs&apos; input payloads and CLI args field-by-field,
            or compare two saved pipelines stage-by-stage.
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
      {/* Header + mode toggle */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Job Diff</h1>
          <p className="text-sm text-muted-foreground">
            Compare two jobs&apos; input payloads and CLI args field-by-field,
            or compare two saved pipelines stage-by-stage.
          </p>
        </div>
        <div
          className="segmented-toggle-23r flex shrink-0 items-center gap-0.5 rounded-md border bg-muted/30 p-0.5"
          role="group"
          aria-label="Diff mode"
        >
          <button
            type="button"
            onClick={() => setMode('jobs')}
            aria-pressed={mode === 'jobs'}
            className={cn(
              'segmented-btn-23r flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider',
              mode === 'jobs' && 'is-active',
              mode !== 'jobs' && 'text-muted-foreground hover:text-foreground',
              mode === 'jobs' && 'bg-primary/10 text-primary',
            )}
          >
            <GitCompare className="h-3.5 w-3.5" />
            Compare two jobs
          </button>
          <button
            type="button"
            onClick={() => setMode('pipelines')}
            aria-pressed={mode === 'pipelines'}
            className={cn(
              'segmented-btn-23r flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider',
              mode === 'pipelines' && 'is-active',
              mode !== 'pipelines' && 'text-muted-foreground hover:text-foreground',
              mode === 'pipelines' && 'bg-primary/10 text-primary',
            )}
          >
            <Workflow className="h-3.5 w-3.5" />
            Compare two pipelines
          </button>
        </div>
      </div>

      {mode === 'pipelines' ? (
        <PipelinesDiffMode />
      ) : (
        <>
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
            <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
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
            <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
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
        </>
      )}
    </div>
  );
}
