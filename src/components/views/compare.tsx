'use client';

import * as React from 'react';
import {
  ArrowLeftRight,
  Trophy,
  Download,
  Trash2,
  Clock,
  FileText,
  CheckCircle2,
  Target,
  Radar as RadarIcon,
  Sparkles,
  BarChart3,
  Info,
  Layers,
  GitCompare,
  Copy,
  Plus,
  Minus,
  RefreshCw,
  FileJson,
  AlertTriangle,
  Terminal,
  FlaskConical,
} from 'lucide-react';
import { useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ModelTypeBadge,
  StatusBadge,
  EmptyState,
  SectionTitle,
} from '@/components/shared/ui';
import { MiniBarChart } from '@/components/charts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  Tooltip as ShadTooltip,
  TooltipTrigger as ShadTooltipTrigger,
  TooltipContent as ShadTooltipContent,
} from '@/components/ui/tooltip';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';
import { SmartTooltip } from '@/components/ui/smart-tooltip';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

/** Per-job radar / chart colors. cycled from the chart-1..5 theme tokens. */
const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
];

const MAX_SELECTION = 3;

/**
 * Metrics where a *lower* value is better. Matching is fuzzy on lowercased
 * substrings so "Clash rate", "Mean RMSD", "Final loss" all classify correctly.
 */
const LOWER_BETTER_KEYS = [
  'clash',
  'rmsd',
  'energy',
  'runtime',
  'duration',
  'loss',
  'error',
  'pae',
  'time',
  'cdp',
];

function isLowerBetter(label: string): boolean {
  const l = label.toLowerCase();
  return LOWER_BETTER_KEYS.some((k) => l.includes(k));
}

/** Extract the first numeric value from a metric string like "82.4" or "32%". */
function parseMetricNumber(value: string): number | null {
  if (!value) return null;
  const m = value.match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const sec = Math.round(s - m * 60);
  return `${m}m ${sec}s`;
}

/**
 * A group of metrics across selected jobs that fuzzy-match to the same
 * normalized key (e.g. "Mean pLDDT" and "Mean pLDDT (RF3 self-fold)"
 * collapse into a single group).
 */
interface MetricGroup {
  /** Canonical display label (parenthetical stripped from the first contributing job). */
  canonicalLabel: string;
  /** Normalized key used for grouping (lowercase, no punctuation, no parentheticals). */
  normalized: string;
  /** jobId → original metric entry from that job (only jobs that have this metric). */
  entries: Record<string, { label: string; value: string; hint?: string }>;
}

/**
 * Normalize a metric label for fuzzy matching:
 *   - lowercase
 *   - strip parenthetical suffixes (e.g. "Mean pLDDT (RF3 self-fold)" → "meanplddt")
 *   - drop non-alphanumeric chars (so "pLDDT", "p_LDDT", "pLDDT:" all unify)
 */
function normalizeMetricLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

/**
 * Canonicalize a metric label for display: strip a trailing parenthetical
 * suffix only (preserve case and word spacing). e.g.
 * "Mean pLDDT (RF3 self-fold)" → "Mean pLDDT".
 */
function canonicalizeMetricLabel(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*$/g, '').trim();
}

/**
 * Build fuzzy-matched metric groups across all selected jobs. Groups with
 * fewer than 2 contributing jobs are filtered out — they can't be compared
 * and would clutter the table. Insertion order is preserved (group order
 * follows the order metrics first appear across the jobs array).
 */
function buildMetricGroups(jobs: Job[]): MetricGroup[] {
  const groups = new Map<string, MetricGroup>();
  jobs.forEach((job) => {
    const metrics = job.result?.metrics ?? [];
    metrics.forEach((m) => {
      const norm = normalizeMetricLabel(m.label);
      let group = groups.get(norm);
      if (!group) {
        group = {
          canonicalLabel: canonicalizeMetricLabel(m.label),
          normalized: norm,
          entries: {},
        };
        groups.set(norm, group);
      }
      // First-write-wins for canonical label — preserves the first job's
      // wording (minus parenthetical) so the displayed label is stable.
      if (!group.entries[job.id]) {
        group.entries[job.id] = { label: m.label, value: m.value, hint: m.hint };
      }
    });
  });
  return Array.from(groups.values()).filter(
    (g) => Object.keys(g.entries).length >= 2,
  );
}

function getGroupMetricNumber(job: Job, group: MetricGroup): number | null {
  const entry = group.entries[job.id];
  return entry ? parseMetricNumber(entry.value) : null;
}

function getGroupMetricDisplay(job: Job, group: MetricGroup): string {
  return group.entries[job.id]?.value ?? '—';
}

/** Returns the index of the "best" job for a given metric group (or -1 if no data). */
function findBestIndexForGroup(jobs: Job[], group: MetricGroup): number {
  const lower = isLowerBetter(group.canonicalLabel);
  let bestIdx = -1;
  let bestVal: number | null = null;
  jobs.forEach((job, i) => {
    const v = getGroupMetricNumber(job, group);
    if (v === null || !Number.isFinite(v)) return;
    if (bestVal === null) {
      bestVal = v;
      bestIdx = i;
    } else if (lower ? v < bestVal : v > bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  });
  return bestIdx;
}

/** Total size of all output files for a job (bytes). */
function totalOutputBytes(job: Job): number {
  return (job.result?.outputFiles ?? []).reduce((s, f) => s + f.sizeBytes, 0);
}

/** Distinct file kinds for a job. */
function outputKinds(job: Job): string[] {
  const set = new Set((job.result?.outputFiles ?? []).map((f) => f.kind));
  return Array.from(set);
}

// ---------------------------------------------------------------------------
// Job diff helpers (inputPayload JSON + cliArgs key=value)
// ---------------------------------------------------------------------------

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

type DiffStatus = 'same' | 'added' | 'removed' | 'changed';

interface DiffRow {
  path: string;
  values: (JsonValue | undefined)[];
  status: DiffStatus;
}

interface DiffSummary {
  added: number;
  removed: number;
  changed: number;
  same: number;
}

interface JsonParseResult {
  ok: boolean;
  value?: JsonValue;
  error?: string;
  raw: string;
}

/** Visualization mode shown as the top-of-panel tab toggle. */
type CompareViewMode = 'metrics' | 'radar' | 'diff';

/** Parse a JSON string. Returns ok=false with the raw input on failure. */
function parseJson(raw: string): JsonParseResult {
  const text = (raw ?? '').trim();
  if (!text) return { ok: true, value: null, raw };
  try {
    return { ok: true, value: JSON.parse(text) as JsonValue, raw };
  } catch (e) {
    return { ok: false, error: (e as Error).message, raw };
  }
}

/**
 * Parse "key=value key=value" style CLI args into a key→value map.
 * Splits on whitespace (including newlines) and respects simple single /
 * double quoted values. Bare flags (no `=`) are stored as `key → ""`.
 */
function parseCliArgs(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!raw) return result;
  const tokens = raw.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
  for (const tok of tokens) {
    const t = tok.replace(/^["']|["']$/g, '');
    const eq = t.indexOf('=');
    if (eq > 0) {
      const key = t.slice(0, eq);
      const val = t.slice(eq + 1).replace(/^["']|["']$/g, '');
      result[key] = val;
    } else if (t) {
      result[t] = '';
    }
  }
  return result;
}

/** Recursively collect every dotted path in a JSON value. The root path is ''. */
function collectJsonPaths(value: JsonValue, prefix: string, paths: Set<string>): void {
  paths.add(prefix);
  if (Array.isArray(value)) {
    value.forEach((v, i) => {
      collectJsonPaths(v, prefix ? `${prefix}.${i}` : `${i}`, paths);
    });
  } else if (value !== null && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      collectJsonPaths((value as Record<string, JsonValue>)[k], prefix ? `${prefix}.${k}` : k, paths);
    }
  }
}

/** Resolve a dotted path against a JSON value. Returns undefined if not present. */
function getJsonPath(value: JsonValue | undefined, path: string): JsonValue | undefined {
  if (path === '') return value;
  let cur: JsonValue | undefined = value;
  for (const part of path.split('.')) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = parseInt(part, 10);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined;
      cur = cur[idx];
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, JsonValue>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

/** Compact stringification of a JSON value for diff display. */
function stringifyJsonValue(v: JsonValue | undefined): string {
  if (v === undefined) return '';
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
}

/** Numeric-aware sort for dotted paths: a.b.2 < a.b.10, a.b < a.b.c. */
function comparePaths(a: string, b: string): number {
  const pa = a.split('.');
  const pb = b.split('.');
  const n = Math.min(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const ai = pa[i];
    const bi = pb[i];
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const cmp = parseInt(ai, 10) - parseInt(bi, 10);
      if (cmp !== 0) return cmp;
    } else {
      const cmp = ai.localeCompare(bi);
      if (cmp !== 0) return cmp;
    }
  }
  return pa.length - pb.length;
}

/**
 * Build diff rows across N parsed JSON payloads (one per job; undefined for
 * jobs whose payload failed to parse). For 2 jobs, missing-in-A / present-in-B
 * rows are tagged `removed` and the inverse `added` (conventional A → B diff
 * direction). For 3 jobs, missing-from-any-job rows are tagged `changed`
 * (since "added/removed" is ambiguous beyond 2-way).
 */
function buildDiff(values: (JsonValue | undefined)[]): DiffRow[] {
  const allPaths = new Set<string>();
  values.forEach((v) => {
    if (v !== undefined) collectJsonPaths(v, '', allPaths);
  });

  // Drop the root path ('') when there are other paths — root-level "the whole
  // object changed" rows are too noisy. Keep it only if it's the only path
  // (e.g. the payload is a bare primitive).
  const hasNonRoot = Array.from(allPaths).some((p) => p !== '');
  const paths = (hasNonRoot
    ? Array.from(allPaths).filter((p) => p !== '')
    : Array.from(allPaths)
  ).sort(comparePaths);

  return paths.map((path) => {
    const rowValues = values.map((v) => getJsonPath(v, path));
    const defined = rowValues.filter((v) => v !== undefined);
    const presence = rowValues.map((v) => v !== undefined);

    let status: DiffStatus;
    if (defined.length === 0) {
      status = 'same';
    } else if (defined.length < rowValues.length) {
      if (values.length === 2) {
        if (presence[0] && !presence[1]) status = 'removed';
        else if (!presence[0] && presence[1]) status = 'added';
        else status = 'changed';
      } else {
        status = 'changed';
      }
    } else {
      const first = JSON.stringify(defined[0]);
      status = defined.every((v) => JSON.stringify(v) === first) ? 'same' : 'changed';
    }

    return { path, values: rowValues, status };
  });
}

function summarizeDiff(rows: DiffRow[]): DiffSummary {
  const s: DiffSummary = { added: 0, removed: 0, changed: 0, same: 0 };
  rows.forEach((r) => {
    s[r.status]++;
  });
  return s;
}

interface DiffData {
  payloadParses: { job: Job; parse: JsonParseResult }[];
  argParses: { job: Job; args: Record<string, string> }[];
  payloadRows: DiffRow[];
  payloadSummary: DiffSummary;
  argRows: DiffRow[];
  argSummary: DiffSummary;
  exportObject: {
    generatedAt: string;
    jobs: { id: string; title: string; modelType: string }[];
    inputPayload: {
      summary: DiffSummary;
      parseErrors: { jobId: string; jobTitle: string; error: string }[];
      rows: { path: string; status: DiffStatus; values: unknown[] }[];
    };
    cliArgs: {
      summary: DiffSummary;
      rows: { path: string; status: DiffStatus; values: unknown[] }[];
    };
  };
}

/** Compute the full diff data (rows, summaries, and JSON export object) for the given jobs. */
function computeDiffData(jobs: Job[]): DiffData {
  const payloadParses = jobs.map((j) => ({ job: j, parse: parseJson(j.inputPayload) }));
  const argParses = jobs.map((j) => ({ job: j, args: parseCliArgs(j.cliArgs) }));

  const payloadValues = payloadParses.map((p) => (p.parse.ok ? p.parse.value : undefined));
  const payloadRows = buildDiff(payloadValues);
  const payloadSummary = summarizeDiff(payloadRows);

  const argValues: (JsonValue | undefined)[] = argParses.map((p) => {
    const obj: Record<string, JsonValue> = {};
    Object.entries(p.args).forEach(([k, v]) => {
      obj[k] = v;
    });
    return obj;
  });
  const argRows = buildDiff(argValues);
  const argSummary = summarizeDiff(argRows);

  const exportObject: DiffData['exportObject'] = {
    generatedAt: new Date().toISOString(),
    jobs: jobs.map((j) => ({ id: j.id, title: j.title, modelType: j.modelType })),
    inputPayload: {
      summary: payloadSummary,
      parseErrors: payloadParses
        .filter((p) => !p.parse.ok)
        .map((p) => ({ jobId: p.job.id, jobTitle: p.job.title, error: p.parse.error ?? 'unknown' })),
      rows: payloadRows.map((r) => ({
        path: r.path || '(root)',
        status: r.status,
        values: r.values.map((v) => (v === undefined ? null : v)),
      })),
    },
    cliArgs: {
      summary: argSummary,
      rows: argRows.map((r) => ({
        path: r.path || '(root)',
        status: r.status,
        values: r.values.map((v) => (v === undefined ? null : v)),
      })),
    },
  };

  return {
    payloadParses,
    argParses,
    payloadRows,
    payloadSummary,
    argRows,
    argSummary,
    exportObject,
  };
}

// ---------------------------------------------------------------------------
// Radar chart (custom SVG, no external deps)
// ---------------------------------------------------------------------------

interface RadarStat {
  label: string;
  min: number;
  max: number;
  span: number;
  hasData: boolean;
  lower: boolean;
}

function RadarChart({ jobs, groups }: { jobs: Job[]; groups: MetricGroup[] }) {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 116;
  const n = groups.length;

  if (n < 3) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
        <RadarIcon className="h-6 w-6 opacity-50" />
        Need at least 3 comparable metrics to draw a radar chart.
        <span className="text-[10px]">
          (Currently {n} shared metric group{n === 1 ? '' : 's'} across selected jobs.)
        </span>
      </div>
    );
  }

  // Per-axis min/max stats
  const stats: RadarStat[] = groups.map((group) => {
    const values = jobs
      .map((j) => getGroupMetricNumber(j, group))
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (values.length === 0) {
      return { label: group.canonicalLabel, min: 0, max: 1, span: 1, hasData: false, lower: isLowerBetter(group.canonicalLabel) };
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    return { label: group.canonicalLabel, min, max, span: max - min || 1, hasData: true, lower: isLowerBetter(group.canonicalLabel) };
  });

  // Per-job normalized polygon points
  const jobPolygons = jobs.map((job, jobIdx) => {
    const points = groups.map((group, i) => {
      const v = getGroupMetricNumber(job, group);
      const stat = stats[i];
      let normalized: number;
      if (v === null || !Number.isFinite(v) || !stat.hasData) {
        normalized = 0;
      } else if (stat.lower) {
        normalized = (stat.max - v) / stat.span;
      } else {
        normalized = (v - stat.min) / stat.span;
      }
      normalized = Math.max(0, Math.min(1, normalized));
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
      // Slight base offset (5% of radius) so zero-values stay visible
      const r = (normalized * 0.95 + 0.05) * radius;
      return {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        angle,
      };
    });
    return { job, points };
  });

  // Vertex positions at the outer ring (for axis labels)
  const vertexPositions = groups.map((_, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      angle,
    };
  });

  const rings = [0.25, 0.5, 0.75, 1.0];

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="max-w-full"
        role="img"
        aria-label={`Radar chart comparing ${jobs.length} jobs across ${n} metric groups: ${groups.map((g) => g.canonicalLabel).join(', ')}.`}
      >
        {/* Concentric grid rings */}
        {rings.map((r) => {
          const ringRadius = r * radius;
          const ringPoints = groups
            .map((_, i) => {
              const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
              const x = cx + Math.cos(angle) * ringRadius;
              const y = cy + Math.sin(angle) * ringRadius;
              return `${x.toFixed(2)},${y.toFixed(2)}`;
            })
            .join(' ');
          return (
            <polygon
              key={`ring-${r}`}
              points={ringPoints}
              fill="none"
              stroke="var(--border)"
              strokeWidth={0.6}
              strokeDasharray={r === 1 ? undefined : '2 3'}
            />
          );
        })}

        {/* Axis lines */}
        {groups.map((group, i) => {
          const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
          const x2 = cx + Math.cos(angle) * radius;
          const y2 = cy + Math.sin(angle) * radius;
          return (
            <line
              key={`axis-${group.normalized}-${i}`}
              x1={cx}
              y1={cy}
              x2={x2}
              y2={y2}
              stroke="var(--border)"
              strokeWidth={0.5}
            />
          );
        })}

        {/* Job polygons */}
        {jobPolygons.map(({ job, points }, jobIdx) => {
          const color = CHART_COLORS[jobIdx % CHART_COLORS.length];
          const polyPoints = points
            .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
            .join(' ');
          return (
            <g key={`poly-${job.id}`}>
              <polygon
                points={polyPoints}
                fill={color}
                fillOpacity={0.13}
                stroke={color}
                strokeWidth={1.8}
                strokeLinejoin="round"
              />
              {points.map((p, i) => (
                <circle
                  key={`pt-${job.id}-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={3}
                  fill={color}
                  stroke="var(--background)"
                  strokeWidth={0.8}
                />
              ))}
            </g>
          );
        })}

        {/* Center dot */}
        <circle cx={cx} cy={cy} r={1.5} fill="var(--muted-foreground)" />

        {/* Ring-level labels (25 / 50 / 75 / 100) */}
        {rings.map((r) => (
          <text
            key={`rlab-${r}`}
            x={cx + 3}
            y={cy - r * radius + 3}
            fontSize="8"
            fill="var(--muted-foreground)"
            className="font-mono"
          >
            {Math.round(r * 100)}
          </text>
        ))}

        {/* Axis labels (canonical metric names) */}
        {groups.map((group, i) => {
          const v = vertexPositions[i];
          const labelDist = radius + 16;
          const lx = cx + Math.cos(v.angle) * labelDist;
          const ly = cy + Math.sin(v.angle) * labelDist;
          const cosA = Math.cos(v.angle);
          let anchor: 'start' | 'middle' | 'end' = 'middle';
          if (cosA > 0.3) anchor = 'start';
          else if (cosA < -0.3) anchor = 'end';
          const label = group.canonicalLabel;
          return (
            <text
              key={`alab-${group.normalized}-${i}`}
              x={lx}
              y={ly}
              fontSize="10"
              fill="var(--foreground)"
              textAnchor={anchor}
              dominantBaseline="middle"
              className="font-medium"
            >
              {label.length > 16 ? label.slice(0, 15) + '…' : label}
            </text>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {jobs.map((job, i) => (
          <div key={job.id} className="flex items-center gap-1.5 text-[11px]">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
              aria-hidden
            />
            <span className="font-medium">{job.title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Markdown export
// ---------------------------------------------------------------------------

function buildMarkdown(jobs: Job[]): string {
  const lines: string[] = [];
  const now = new Date();
  lines.push(`# Foundry Job Comparison`);
  lines.push('');
  lines.push(`Generated: ${now.toISOString()}`);
  lines.push(`Jobs compared: ${jobs.length}`);
  lines.push('');

  lines.push('## Selected Jobs');
  lines.push('');
  lines.push('| # | Title | Model | Status | Duration | Created |');
  lines.push('|---|-------|-------|--------|----------|---------|');
  jobs.forEach((j, i) => {
    lines.push(
      `| ${i + 1} | ${escapeMd(j.title)} | ${j.modelType} | ${j.status} | ${formatDuration(
        j.result?.durationSec ?? 0,
      )} | ${j.createdAt} |`,
    );
  });
  lines.push('');

  const groups = buildMetricGroups(jobs);
  if (groups.length > 0) {
    lines.push('## Metrics');
    lines.push('');
    lines.push(`| Metric | ${jobs.map((_, i) => `Job ${i + 1}`).join(' | ')} |`);
    lines.push(`|--------|${jobs.map(() => '------').join('|')}|`);
    groups.forEach((group) => {
      const bestIdx = findBestIndexForGroup(jobs, group);
      const cells = jobs.map((job, i) => {
        const display = getGroupMetricDisplay(job, group);
        return i === bestIdx ? `**${display}** ⭐` : display;
      });
      lines.push(`| ${group.canonicalLabel} | ${cells.join(' | ')} |`);
    });
    lines.push('');
  }

  lines.push('## Output Files');
  lines.push('');
  lines.push('| # | Title | Files | Total Size | Kinds |');
  lines.push('|---|-------|-------|------------|-------|');
  jobs.forEach((j, i) => {
    lines.push(
      `| ${i + 1} | ${escapeMd(j.title)} | ${j.result?.outputFiles.length ?? 0} | ${formatBytes(
        totalOutputBytes(j),
      )} | ${outputKinds(j).join(', ') || '—'} |`,
    );
  });
  lines.push('');

  lines.push('## Duration');
  lines.push('');
  lines.push('| # | Title | Duration (s) |');
  lines.push('|---|-------|-------------|');
  const fastestIdx = jobs.reduce(
    (best, j, i, arr) =>
      (j.result?.durationSec ?? Infinity) < (arr[best].result?.durationSec ?? Infinity)
        ? i
        : best,
    0,
  );
  jobs.forEach((j, i) => {
    const dur = j.result?.durationSec ?? 0;
    lines.push(
      `| ${i + 1} | ${escapeMd(j.title)} | ${dur.toFixed(2)}${i === fastestIdx ? ' ⭐ fastest' : ''} |`,
    );
  });
  lines.push('');
  lines.push('_Best values marked with ⭐. Higher = better for pLDDT/pTM; lower = better for clash rate/RMSD._');

  return lines.join('\n');
}

function escapeMd(s: string): string {
  return s.replace(/\|/g, '\\|');
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function CompareView() {
  const jobsQ = useJobs();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const jobs = jobsQ.data ?? [];
  const completed = jobs.filter((j) => j.status === 'completed' && j.result);

  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  // Task 15-e — wire `confirmDestructive` preference into the Clear-selection
  // action. With 0–1 jobs selected clearing is trivial (no confirmation); with
  // 2+ selected jobs and confirmDestructive on, ask the user first.
  const { confirm: confirmDestructive, dialog: confirmDestructiveDialog } =
    useConfirmDestructive();

  // Clamp selection if jobs disappear after refresh
  React.useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => completed.some((j) => j.id === id));
      return valid.length !== prev.length ? valid : prev;
    });
  }, [completed]);

  const toggleJob = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECTION) {
        toast.warning(`You can compare up to ${MAX_SELECTION} jobs at once.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const clearSelection = () => {
    if (selectedIds.length >= 2) {
      confirmDestructive(
        () => {
          setSelectedIds([]);
          toast.info('Selection cleared');
        },
        {
          title: 'Clear job selection?',
          description: `You currently have ${selectedIds.length} jobs selected for comparison. Clearing will deselect all of them — you can re-pick them from the list afterwards.`,
          confirmText: 'Clear selection',
          cancelText: 'Keep selection',
        },
      );
      return;
    }
    setSelectedIds([]);
    toast.info('Selection cleared');
  };

  // Task 19-a — preset "Load demo comparison" button. Selects the first
  // MAX_SELECTION (3) completed jobs so a new user can see the side-by-side
  // comparison immediately without hunting for checkboxes. The picker card
  // header renders the button (visible whenever the picker is shown).
  const handleLoadDemo = () => {
    if (completed.length === 0) {
      toast.error('No completed jobs available to compare.');
      return;
    }
    const demo = completed.slice(0, MAX_SELECTION);
    setSelectedIds(demo.map((j) => j.id));
    const n = demo.length;
    toast.success(
      n === 3
        ? 'Loaded 3 demo jobs for comparison'
        : `Loaded ${n} demo job${n === 1 ? '' : 's'} for comparison`,
    );
  };

  const selected = selectedIds
    .map((id) => completed.find((j) => j.id === id))
    .filter((j): j is Job => !!j);

  const groups = buildMetricGroups(selected);
  const canCompare = selected.length >= 2;

  // Visualization tab: Metrics | Radar | Diff. Defaults to 'metrics' but
  // auto-switches to 'diff' when only one job is selected (metrics & radar
  // need ≥2 jobs to be meaningful).
  const [viewMode, setViewMode] = React.useState<CompareViewMode>('metrics');
  React.useEffect(() => {
    if (selected.length < 2 && viewMode !== 'diff') {
      setViewMode('diff');
    }
  }, [selected.length, viewMode]);

  // Memoized diff data — only recomputes when the selection changes. Used both
  // by the DiffView component and the "Copy as JSON" button in the tab bar.
  const diffData = React.useMemo(
    () => (selected.length >= 1 ? computeDiffData(selected) : null),
    [selected],
  );

  const copyDiffJson = async () => {
    if (!diffData) {
      toast.error('Select at least 1 job to copy a diff.');
      return;
    }
    const text = JSON.stringify(diffData.exportObject, null, 2);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        toast.success('Diff copied to clipboard as JSON', {
          description: `${selected.length} job${selected.length === 1 ? '' : 's'} · ${text.length} chars`,
        });
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      // Fallback: download as .json file
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `foundry-job-diff-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Diff JSON file downloaded', {
        description: 'Clipboard was unavailable — downloaded as .json instead.',
      });
    }
  };

  const exportMarkdown = async () => {
    if (selected.length < 2) {
      toast.error('Select at least 2 jobs to export a comparison.');
      return;
    }
    const md = buildMarkdown(selected);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        toast.success('Comparison markdown copied to clipboard', {
          description: `${selected.length} jobs · ${md.length} chars`,
        });
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      // Fallback: download as .md file
      const blob = new Blob([md], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `foundry-comparison-${Date.now()}.md`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Markdown file downloaded', {
        description: 'Clipboard was unavailable — downloaded as .md instead.',
      });
    }
  };

  // Empty state: not enough completed jobs
  if (completed.length < 2) {
    return (
      <div className="animate-fade-in-up space-y-6">
        <CompareHeader
          selectedCount={0}
          onExport={exportMarkdown}
          onClear={clearSelection}
          canExport={false}
        />
        <EmptyState
          icon={ArrowLeftRight}
          title="Not enough completed jobs to compare"
          description={`You need at least 2 completed jobs with results. Currently you have ${completed.length}. Run more designs from the RFD3, RF3 or MPNN designers.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setActiveView('rfd3')}>
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Design with RFD3
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveView('jobs')}>
                View all jobs
              </Button>
            </div>
          }
        />
        {confirmDestructiveDialog}
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up space-y-6">
      <CompareHeader
        selectedCount={selected.length}
        onExport={exportMarkdown}
        onClear={clearSelection}
        canExport={canCompare}
      />

      {/* Job picker */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
            <Layers className="h-4 w-4 text-primary" />
            Select jobs to compare
            <span className="badge-soft-16e">
              {selected.length}/{MAX_SELECTION}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="badge-glow-19r ml-auto h-7 gap-1.5 px-2 text-xs btn-press-16e"
              onClick={handleLoadDemo}
              disabled={completed.length < 2}
              aria-label="Load demo comparison — pick the first 3 completed jobs"
              title="Pick the first 3 completed jobs to preview the comparison view"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Load demo comparison
            </Button>
          </CardTitle>
          <CardDescription className="text-xs">
            Pick 2–3 completed jobs. Metric labels are matched fuzzily (case-insensitive,
            parenthetical suffixes stripped) so e.g. “Mean pLDDT” and “Mean pLDDT (RF3 self-fold)”
            are compared as the same metric.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Completed jobs list">
            {completed.map((job) => {
              const checked = selectedIds.includes(job.id);
              const disabled = !checked && selected.length >= MAX_SELECTION;
              return (
                <li key={job.id}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors',
                      checked
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-border bg-card hover:bg-accent/50',
                      disabled && 'cursor-not-allowed opacity-50 hover:bg-card',
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={disabled}
                      onCheckedChange={() => toggleJob(job.id)}
                      aria-label={`Select job ${job.title} for comparison`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <ModelTypeBadge modelType={job.modelType} />
                        <StatusBadge status={job.status} />
                      </div>
                      <div className="mt-1 truncate text-sm font-medium">{job.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {formatDuration(job.result?.durationSec ?? 0)}
                        <span>·</span>
                        <span>{job.result?.metrics.length ?? 0} metrics</span>
                      </div>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {/* Empty state: no jobs selected */}
      {selected.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Select 1 or more jobs to begin"
          description="Check boxes above to pick the jobs you want to compare. Pick 2–3 for the Metrics or Radar view, or just 1 to inspect its inputPayload and cliArgs in the Diff view."
        />
      ) : (
        <>
          {/* Side-by-side summary cards */}
          <div>
            <SectionTitle
              title="Summary"
              subtitle="One card per selected job — key facts at a glance."
            />
            <div className="stat-grid-22r grid gap-3 md:grid-cols-2 lg:grid-cols-3 stagger-children">
              {selected.map((job, i) => (
                <JobSummaryCard key={job.id} job={job} accent={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </div>
          </div>

          {/* Visualization tab toggle: Metrics | Radar | Diff */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/50 p-1.5">
            <ToggleGroup
              type="single"
              value={viewMode}
              onValueChange={(v) => {
                if (v === 'metrics' || v === 'radar' || v === 'diff') {
                  setViewMode(v);
                }
              }}
              variant="outline"
              size="sm"
              aria-label="Comparison visualization mode"
            >
              <ToggleGroupItem value="metrics" aria-label="Metrics comparison table" className={cn('tab-underline-16e', viewMode === 'metrics' && 'tab-active-glow-20r')}>
                <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
                Metrics
              </ToggleGroupItem>
              <ToggleGroupItem value="radar" aria-label="Radar chart" className={cn('tab-underline-16e', viewMode === 'radar' && 'tab-active-glow-20r')}>
                <RadarIcon className="mr-1.5 h-3.5 w-3.5" />
                Radar
              </ToggleGroupItem>
              <ToggleGroupItem value="diff" aria-label="JSON diff of inputPayload and cliArgs" className={cn('tab-underline-16e', viewMode === 'diff' && 'tab-active-glow-20r')}>
                <GitCompare className="mr-1.5 h-3.5 w-3.5" />
                Diff
              </ToggleGroupItem>
            </ToggleGroup>
            {viewMode === 'diff' && diffData && (
              <Button size="sm" variant="outline" onClick={copyDiffJson} className="copy-button-20r">
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copy as JSON
              </Button>
            )}
          </div>

          {/* Conditional content based on the selected visualization tab */}
          {viewMode === 'diff' ? (
            diffData && <DiffView jobs={selected} data={diffData} />
          ) : selected.length < 2 ? (
            <EmptyState
              icon={Target}
              title={`Select 2 or more jobs for the ${viewMode === 'metrics' ? 'Metrics' : 'Radar'} view`}
              description="The Metrics and Radar views compare values across multiple jobs, so they need at least 2 jobs. Switch to the Diff tab to inspect this single job's inputPayload and cliArgs as a JSON tree."
            />
          ) : viewMode === 'radar' ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <RadarIcon className="h-4 w-4 text-primary" />
                  Radar — normalized metrics
                </CardTitle>
                <CardDescription className="text-xs">
                  Each axis scaled 0–1 across selected jobs. Larger polygon = better overall.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex justify-center pt-4">
                <RadarChart jobs={selected} groups={groups} />
              </CardContent>
            </Card>
          ) : (
            <>
          {/* Metric comparison table */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Trophy className="h-4 w-4 text-primary" />
                Metric comparison
                  <SmartTooltip
                    content={
                      <span>
                        <span className="font-medium">Fuzzy metric matching</span>
                        <br />
                        Labels are normalised (lowercased, parenthetical suffixes stripped,
                        non-alphanumeric chars removed) and then grouped. So “Mean pLDDT” and
                        “Mean pLDDT (RF3 self-fold)” collapse into one comparison row. The
                        canonical label shown is the first job’s wording minus the parenthetical.
                        Groups with fewer than 2 contributing jobs are hidden.
                      </span>
                    }
                    contentClassName="tooltip-content-14e"
                  >
                    <button
                      type="button"
                      aria-label="How metric matching works"
                      className="section-title-info-14e focus-ring-14e rounded-sm"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </SmartTooltip>
                </CardTitle>
                <CardDescription className="text-xs">
                  Best value per row is highlighted. Hover the trophy to see why.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {groups.length === 0 ? (
                  <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
                    No comparable metrics found across selected jobs (even with fuzzy matching).
                  </div>
                ) : (
                  <div className="max-h-[420px] overflow-auto rounded-md border">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-card">
                        <TableRow>
                          <TableHead className="min-w-[140px] text-xs uppercase tracking-wider">
                            Metric
                          </TableHead>
                          {selected.map((job, i) => (
                            <TableHead key={job.id} className="text-xs">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="inline-block h-2 w-2 rounded-sm"
                                  style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                                  aria-hidden
                                />
                                <span className="truncate font-medium" title={job.title}>
                                  {job.title}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[9px] font-normal uppercase text-muted-foreground">
                                {job.modelType}
                              </div>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {groups.map((group, rowIdx) => {
                          const bestIdx = findBestIndexForGroup(selected, group);
                          const lower = isLowerBetter(group.canonicalLabel);
                          // Does any job have a variant label (i.e. an
                          // original label that differs from the canonical)?
                          const hasVariant = selected.some((job) => {
                            const e = group.entries[job.id];
                            return e && e.label !== group.canonicalLabel;
                          });
                          return (
                            <TableRow
                              key={group.normalized}
                              className={cn(rowIdx % 2 === 1 && 'bg-muted/30')}
                            >
                              <TableCell className="text-xs font-medium">
                                <ShadTooltip
                                  open={hasVariant ? undefined : false}
                                >
                                  <ShadTooltipTrigger asChild>
                                    <span className="inline-flex items-center gap-1">
                                      <span className="compare-canonical-label-14e">
                                        {group.canonicalLabel}
                                      </span>
                                      {hasVariant && (
                                        <span
                                          className="compare-variant-chip-14e"
                                          aria-label="Fuzzy-matched across jobs — hover to see per-job labels"
                                        >
                                          ~
                                        </span>
                                      )}
                                      <span
                                        className="ml-0.5 text-[9px] uppercase text-muted-foreground"
                                        title={lower ? 'lower = better' : 'higher = better'}
                                      >
                                        {lower ? '↓' : '↑'}
                                      </span>
                                    </span>
                                  </ShadTooltipTrigger>
                                  {hasVariant && (
                                    <ShadTooltipContent className="tooltip-card-16e tooltip-content-14e">
                                      <span className="font-medium">Per-job original labels</span>
                                      <ul className="mt-1 space-y-0.5">
                                        {selected.map((job) => {
                                          const e = group.entries[job.id];
                                          return (
                                            <li key={job.id} className="font-mono text-[10px]">
                                              • {e?.label ?? '—'}
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    </ShadTooltipContent>
                                  )}
                                </ShadTooltip>
                              </TableCell>
                              {selected.map((job, j) => {
                                const isBest = j === bestIdx;
                                return (
                                  <TableCell
                                    key={job.id}
                                    className={cn(
                                      'font-mono text-xs tabular-nums',
                                      isBest &&
                                        'bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300',
                                    )}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      {getGroupMetricDisplay(job, group)}
                                      {isBest && (
                                        <Trophy
                                          className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
                                          aria-label="best value"
                                        />
                                      )}
                                    </span>
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

          {/* Bar chart + duration */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Key metric bars
                </CardTitle>
                <CardDescription className="text-xs">
                  Side-by-side bars per metric, grouped by job.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <KeyMetricsBars jobs={selected} groups={groups} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-primary" />
                  Duration comparison
                </CardTitle>
                <CardDescription className="text-xs">
                  Fastest job is highlighted in emerald.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DurationBars jobs={selected} />
              </CardContent>
            </Card>
          </div>

          {/* Output files comparison */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-primary" />
                Output files
              </CardTitle>
              <CardDescription className="text-xs">
                File counts, total size and kinds per job.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-auto rounded-md border">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead className="text-xs uppercase tracking-wider">Job</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Files</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Total size</TableHead>
                      <TableHead className="text-xs uppercase tracking-wider">Kinds</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selected.map((job, i) => {
                      const files = job.result?.outputFiles ?? [];
                      const total = totalOutputBytes(job);
                      const kinds = outputKinds(job);
                      return (
                        <TableRow key={job.id} className={cn(i % 2 === 1 && 'bg-muted/30')}>
                          <TableCell className="text-xs">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block h-2 w-2 rounded-sm"
                                style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                                aria-hidden
                              />
                              <span className="truncate font-medium" title={job.title}>
                                {job.title}
                              </span>
                            </div>
                            <div className="text-[9px] uppercase text-muted-foreground">
                              {job.modelType}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {files.length}
                          </TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {formatBytes(total)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {kinds.length === 0 ? (
                                <span className="text-[10px] text-muted-foreground">—</span>
                              ) : (
                                kinds.map((k) => (
                                  <Badge key={k} variant="outline" className="text-[9px] uppercase">
                                    {k}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Footer note */}
          <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <p>
              <span className="font-medium text-foreground">Best-value detection</span> assumes{' '}
              <span className="font-medium">higher = better</span> for pLDDT, pTM, recovery, accuracy, sample count,
              and <span className="font-medium">lower = better</span> for clash rate, RMSD, energy, runtime, loss and
              error metrics.{' '}
              <span className="font-medium text-foreground">Fuzzy metric matching:</span> labels are
              normalised (lowercased, parenthetical suffixes stripped, non-alphanumeric chars removed)
              and then grouped across jobs — so &ldquo;Mean pLDDT&rdquo; and &ldquo;Mean pLDDT (RF3
              self-fold)&rdquo; are compared as the same metric. Rows where only one job has data are
              hidden. Radar axes are min-max normalized across the selected jobs only — comparisons
              are not absolute.
            </p>
          </div>
            </>
          )}
        </>
      )}
      {confirmDestructiveDialog}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function CompareHeader({
  selectedCount,
  onExport,
  onClear,
  canExport,
}: {
  selectedCount: number;
  onExport: () => void;
  onClear: () => void;
  canExport: boolean;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="gradient-text-16e flex items-center gap-2 text-xl font-semibold tracking-tight">
          <ArrowLeftRight className="h-5 w-5 text-primary" />
          Compare Jobs
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Pick 2–3 completed jobs and view them side-by-side: metric tables, radar chart, durations and output files.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant="outline"
          onClick={onExport}
          disabled={!canExport}
          className="btn-press-16e"
          aria-label="Export comparison as markdown to clipboard"
        >
          <Download className="mr-1.5 h-3.5 w-3.5" />
          Export Markdown
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={onClear}
          disabled={selectedCount === 0}
          className="btn-press-16e text-destructive hover:bg-destructive/10"
          aria-label="Clear job selection"
        >
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Clear
        </Button>
      </div>
    </div>
  );
}

function JobSummaryCard({ job, accent }: { job: Job; accent: string }) {
  const r = job.result;
  const keyMetric = r?.metrics[0];
  return (
    <Card className="hover-tilt-23r hover-glow-24r card-glow-16e card-hover-lift hover-lift-card-19r card-sheen-19r stat-card-23r relative overflow-hidden">
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: accent }}
        aria-hidden
      />
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <ModelTypeBadge modelType={job.modelType} />
          <StatusBadge status={job.status} />
        </div>
        <CardTitle className="mt-1.5 truncate text-sm" title={job.title}>
          {job.title}
        </CardTitle>
        <CardDescription className="truncate font-mono text-[10px]" title={job.outDir}>
          {job.outDir}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-md border bg-muted/30 p-2">
            <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-muted-foreground">
              <Clock className="h-3 w-3" /> Duration
            </div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
              {formatDuration(r?.durationSec ?? 0)}
            </div>
          </div>
          <div className="rounded-md border bg-muted/30 p-2">
            <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-muted-foreground">
              <FileText className="h-3 w-3" /> Files
            </div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
              {r?.outputFiles.length ?? 0}
            </div>
          </div>
        </div>
        {keyMetric && (
          <div className="rounded-md border bg-primary/5 p-2">
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
              {keyMetric.label}
            </div>
            <div className="metric-value-20r mt-0.5 font-mono text-lg">
              {keyMetric.value}
            </div>
            {keyMetric.hint && (
              <div className="text-[10px] text-muted-foreground">{keyMetric.hint}</div>
            )}
          </div>
        )}
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" />
            {new Date(job.completedAt ?? job.createdAt).toLocaleDateString()}
          </span>
          {typeof r?.sampleCount === 'number' && <span>{r.sampleCount} samples</span>}
        </div>
      </CardContent>
    </Card>
  );
}

function KeyMetricsBars({ jobs, groups }: { jobs: Job[]; groups: MetricGroup[] }) {
  // Pick the most important numeric metric groups — up to 4 with the highest
  // absolute spread across jobs. A group is "numeric" only if every job has
  // a finite numeric value for it.
  const numericGroups = groups.filter((group) =>
    jobs.every((j) => {
      const v = getGroupMetricNumber(j, group);
      return v !== null && Number.isFinite(v);
    }),
  );

  if (numericGroups.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center text-xs text-muted-foreground">
        No numeric metrics shared across selected jobs.
      </div>
    );
  }

  // Rank by relative spread (max - min) / max(|max|, |min|, 1)
  const ranked = numericGroups
    .map((group) => {
      const values = jobs.map((j) => getGroupMetricNumber(j, group) ?? 0);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const denom = Math.max(Math.abs(max), Math.abs(min), 1);
      return { group, score: (max - min) / denom };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.group);

  return (
    <div className="space-y-4">
      {ranked.map((group) => {
        const data = jobs.map((job, i) => {
          const v = getGroupMetricNumber(job, group) ?? 0;
          return {
            label: `J${i + 1}`,
            value: v,
            color: CHART_COLORS[i % CHART_COLORS.length],
          };
        });
        const lower = isLowerBetter(group.canonicalLabel);
        const bestIdx = findBestIndexForGroup(jobs, group);
        return (
          <div key={group.normalized}>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium">
                {group.canonicalLabel}{' '}
                <span className="text-[9px] uppercase text-muted-foreground">
                  {lower ? '(↓ lower better)' : '(↑ higher better)'}
                </span>
              </span>
              <span className="text-muted-foreground">
                {lower ? 'min' : 'max'}:{' '}
                <span className="font-mono">
                  {(() => {
                    const vals = jobs.map((j) => getGroupMetricNumber(j, group) ?? 0);
                    return (lower ? Math.min(...vals) : Math.max(...vals)).toFixed(2);
                  })()}
                </span>
              </span>
            </div>
            <MiniBarChart
              data={data}
              height={70}
              formatValue={(v) => v.toFixed(2)}
            />
            {bestIdx >= 0 && (
              <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                <Trophy className="mr-1 inline h-3 w-3" />
                Job {bestIdx + 1} leads on {group.canonicalLabel}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DurationBars({ jobs }: { jobs: Job[] }) {
  const durations = jobs.map((j) => j.result?.durationSec ?? 0);
  const max = Math.max(...durations, 1);
  const fastestIdx = durations.reduce((best, d, i, arr) => (d < arr[best] ? i : best), 0);

  return (
    <div className="space-y-2.5">
      {jobs.map((job, i) => {
        const dur = durations[i];
        const isFastest = i === fastestIdx;
        const pct = Math.max(4, (dur / max) * 100);
        return (
          <div key={job.id}>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 truncate">
                <span
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                  aria-hidden
                />
                <span className="truncate font-medium" title={job.title}>
                  {job.title}
                </span>
                {isFastest && (
                  <Badge
                    variant="outline"
                    className="badge-glow-strong-22r border-emerald-500/30 bg-emerald-500/10 text-[9px] text-emerald-700 dark:text-emerald-400"
                  >
                    <Trophy className="mr-0.5 h-2.5 w-2.5" /> fastest
                  </Badge>
                )}
              </span>
              <span className="font-mono tabular-nums">{formatDuration(dur)}</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  isFastest
                    ? 'bg-emerald-500'
                    : 'bg-primary/60',
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Diff view (inputPayload JSON + cliArgs key=value)
// ---------------------------------------------------------------------------

/** Compact inline legend explaining the diff row colors and icons. */
function DiffLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border bg-muted/30 px-3 py-2 text-[11px]">
      <span className="font-medium text-foreground">Legend:</span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-sm bg-emerald-500/30" aria-hidden />
        <Plus className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
        <span>added (only in later job)</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-sm bg-rose-500/30" aria-hidden />
        <Minus className="h-3 w-3 text-rose-600 dark:text-rose-400" />
        <span>removed (only in earlier job)</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-sm bg-amber-500/30" aria-hidden />
        <RefreshCw className="h-3 w-3 text-amber-600 dark:text-amber-400" />
        <span>changed (different values)</span>
      </span>
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <span className="inline-block h-3 w-3 rounded-sm border" aria-hidden />
        <span className="font-mono">=</span>
        <span>unchanged</span>
      </span>
    </div>
  );
}

interface DiffTableProps {
  title: string;
  description: string;
  jobs: Job[];
  rows: DiffRow[];
  summary: DiffSummary;
  parseErrors: { job: Job; error: string; raw: string }[];
}

/** A single diff table — either inputPayload or cliArgs. Renders a header with summary counts and a scrollable table of paths × job-values. */
function DiffTable({ title, description, jobs, rows, summary, parseErrors }: DiffTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <FileJson className="h-4 w-4 text-primary" />
          {title}
        </CardTitle>
        <CardDescription className="flex flex-col gap-2 text-xs">
          <span>{description}</span>
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <Plus className="h-3 w-3" />
              {summary.added} added
            </span>
            <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
              <Minus className="h-3 w-3" />
              {summary.removed} removed
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <RefreshCw className="h-3 w-3" />
              {summary.changed} changed
            </span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <span className="font-mono">=</span>
              {summary.same} unchanged
            </span>
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {parseErrors.length > 0 && (
          <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5" />
              {parseErrors.length} job{parseErrors.length === 1 ? '' : 's'} failed JSON parse —
              shown as raw text below
            </div>
            <ul className="space-y-1">
              {parseErrors.map(({ job, error, raw }) => (
                <li key={job.id} className="space-y-0.5">
                  <div className="font-mono text-[10px] text-amber-900 dark:text-amber-100">
                    <span className="font-medium">{job.title}</span>: {error}
                  </div>
                  <pre className="max-h-24 overflow-auto rounded border border-amber-500/30 bg-amber-500/5 p-1.5 font-mono text-[10px] text-amber-900 dark:text-amber-100">
                    {raw.slice(0, 400)}
                    {raw.length > 400 ? `… (${raw.length - 400} more chars truncated)` : ''}
                  </pre>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="max-h-[480px] overflow-auto rounded-md border">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead className="min-w-[180px] text-xs uppercase tracking-wider">Path</TableHead>
                {jobs.map((job, i) => (
                  <TableHead key={job.id} className="min-w-[140px] text-xs">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2 w-2 rounded-sm"
                        style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                        aria-hidden
                      />
                      <span className="truncate font-medium" title={job.title}>
                        {job.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[9px] font-normal uppercase text-muted-foreground">
                      {job.modelType}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={jobs.length + 1}
                    className="h-24 text-center text-xs text-muted-foreground"
                  >
                    No fields to compare.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row, idx) => (
                  <DiffRowView
                    key={`${row.path}-${idx}`}
                    row={row}
                    jobCount={jobs.length}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/** A single row in the diff table. Color-coded by status with monospace values. */
function DiffRowView({ row, jobCount }: { row: DiffRow; jobCount: number }) {
  const bgClass =
    row.status === 'added'
      ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
      : row.status === 'removed'
        ? 'bg-rose-500/10 hover:bg-rose-500/15'
        : row.status === 'changed'
          ? 'bg-amber-500/10 hover:bg-amber-500/15'
          : 'hover:bg-accent/40';

  const statusIcon =
    row.status === 'added' ? (
      <Plus className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-label="added" />
    ) : row.status === 'removed' ? (
      <Minus className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-label="removed" />
    ) : row.status === 'changed' ? (
      <RefreshCw className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-label="changed" />
    ) : (
      <span className="font-mono text-[10px] text-muted-foreground/60" aria-label="unchanged">
        =
      </span>
    );

  return (
    <TableRow className={cn('transition-colors', bgClass)}>
      <TableCell className="text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex w-3 shrink-0 justify-center">{statusIcon}</span>
          <span
            className="truncate font-mono text-[11px]"
            title={row.path || '(root)'}
          >
            {row.path || '(root)'}
          </span>
        </span>
      </TableCell>
      {row.values.map((v, i) => (
        <TableCell key={i} className="break-all font-mono text-[11px]">
          {v === undefined ? (
            <span className="italic text-muted-foreground/40">—</span>
          ) : (
            <span
              className={cn(
                row.status === 'added' &&
                  jobCount === 2 &&
                  i === 1 &&
                  'font-medium text-emerald-800 dark:text-emerald-200',
                row.status === 'removed' &&
                  jobCount === 2 &&
                  i === 0 &&
                  'font-medium text-rose-800 dark:text-rose-200 line-through',
                row.status === 'changed' && 'text-amber-900 dark:text-amber-100',
              )}
            >
              {stringifyJsonValue(v)}
            </span>
          )}
        </TableCell>
      ))}
    </TableRow>
  );
}

/** Single-job view: just shows the inputPayload as a JSON tree and cliArgs as a key/value table. */
function SingleJobDiff({
  job,
  payloadParse,
  args,
}: {
  job: Job;
  payloadParse: JsonParseResult;
  args: Record<string, string>;
}) {
  const argEntries = Object.entries(args);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileJson className="h-4 w-4 text-primary" />
            inputPayload
            {!payloadParse.ok && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-[9px] text-amber-700 dark:text-amber-300"
              >
                <AlertTriangle className="mr-1 h-2.5 w-2.5" />
                parse failed
              </Badge>
            )}
          </CardTitle>
          <CardDescription className="text-xs">
            Raw payload submitted with <span className="font-mono">{job.title}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payloadParse.ok ? (
            <pre className="max-h-[480px] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed">
              {JSON.stringify(payloadParse.value, null, 2)}
            </pre>
          ) : (
            <pre className="max-h-[480px] overflow-auto rounded-md border border-amber-500/40 bg-amber-500/5 p-3 font-mono text-[11px] leading-relaxed text-amber-900 dark:text-amber-100">
              {payloadParse.raw}
            </pre>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Terminal className="h-4 w-4 text-primary" />
            cliArgs
            <Badge variant="secondary" className="text-[9px]">
              {argEntries.length} key{argEntries.length === 1 ? '' : 's'}
            </Badge>
          </CardTitle>
          <CardDescription className="text-xs">
            Hydra-style <span className="font-mono">key=value</span> overrides parsed from the CLI
            string. Bare flags are shown as <span className="italic">flag</span>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {argEntries.length === 0 ? (
            <div className="flex h-24 items-center justify-center text-xs text-muted-foreground">
              No CLI args.
            </div>
          ) : (
            <div className="max-h-[480px] overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead className="text-xs uppercase tracking-wider">Key</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {argEntries.map(([k, v], i) => (
                    <TableRow key={k} className={cn(i % 2 === 1 && 'bg-muted/30')}>
                      <TableCell className="font-mono text-[11px] font-medium">{k}</TableCell>
                      <TableCell className="font-mono text-[11px]">
                        {v ? (
                          v
                        ) : (
                          <span className="italic text-muted-foreground">flag</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Diff view — shows recursive JSON diff of inputPayload and key=value diff of
 * cliArgs. With 1 job selected: single-job JSON tree + args table. With 2–3
 * jobs: full unified-diff tables with status color coding.
 */
function DiffView({ jobs, data }: { jobs: Job[]; data: DiffData }) {
  // Single-job case: just show the JSON tree + args table
  if (jobs.length === 1) {
    return (
      <SingleJobDiff
        job={jobs[0]}
        payloadParse={data.payloadParses[0].parse}
        args={data.argParses[0].args}
      />
    );
  }

  // 2-3 jobs: full diff
  return (
    <div className="space-y-4">
      <DiffLegend />
      <DiffTable
        title="inputPayload diff"
        description={`Recursive JSON diff across ${jobs.length} jobs. Paths shown as dotted (e.g. "components.0.length"). For 2 jobs, presence-only rows are tagged added/removed; for 3 jobs they're tagged changed.`}
        jobs={jobs}
        rows={data.payloadRows}
        summary={data.payloadSummary}
        parseErrors={data.payloadParses
          .filter((p) => !p.parse.ok)
          .map((p) => ({ job: p.job, error: p.parse.error ?? 'unknown error', raw: p.parse.raw }))}
      />
      <DiffTable
        title="cliArgs diff"
        description="Parsed key=value pairs from each job's CLI args string. Bare flags (no =) are stored as empty values."
        jobs={jobs}
        rows={data.argRows}
        summary={data.argSummary}
        parseErrors={[]}
      />
    </div>
  );
}
