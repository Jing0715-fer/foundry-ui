'use client';

/**
 * Analytics Dashboard view — aggregate statistics & trends across all jobs.
 *
 * Sections:
 *   a) Time range selector (7d / 30d / All)
 *   b) KPI row (4 stat cards with sparklines)
 *   c) Jobs per day stacked-area chart
 *   d) Model usage distribution donut chart
 *   e) Duration trend line chart (with min/max band)
 *   f) Confidence (pLDDT) distribution histogram
 *   g) Status breakdown horizontal stacked bar
 *   h) Top 5 slowest / fastest jobs tables
 *   i) Auto-generated insights panel
 *
 * All charts are hand-rolled SVG (no chart library). Responsive via
 * ResizeObserver. Respects prefers-reduced-motion via global CSS rules.
 */

import * as React from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileJson,
  FileText,
  Gauge,
  Lightbulb,
  ListChecks,
  PieChart,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { Job, JobStatus, ModelType } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ModelTypeBadge, StatusBadge, EmptyState } from '@/components/shared/ui';
import { Sparkline } from '@/components/charts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { downloadCSV, downloadJSON, exportFilename } from '@/lib/export-utils';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

type TimeRange = 7 | 30 | 'all';

const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 'all', label: 'All time' },
];

/** Status → solid hex color (matches StatusBadge palette in shared/ui.tsx). */
const STATUS_COLORS: Record<JobStatus, string> = {
  completed: '#10b981', // emerald-500
  failed: '#f43f5e', // rose-500
  cancelled: '#f59e0b', // amber-500
  running: '#0ea5e9', // sky-500
  queued: '#94a3b8', // slate-400
};

const STATUS_ORDER: JobStatus[] = ['completed', 'failed', 'cancelled', 'running', 'queued'];

const MODEL_DISPLAY: { type: ModelType; label: string; color: string }[] = [
  { type: 'rfd3', label: 'RFD3', color: 'var(--chart-1)' },
  { type: 'rfd3na', label: 'RFD3NA', color: 'var(--chart-2)' },
  { type: 'rf3', label: 'RF3', color: 'var(--chart-3)' },
  { type: 'protein_mpnn', label: 'ProteinMPNN', color: 'var(--chart-4)' },
  { type: 'ligand_mpnn', label: 'LigandMPNN', color: 'var(--chart-5)' },
  { type: 'soluble_mpnn', label: 'SolubleMPNN', color: 'color-mix(in oklch, var(--chart-5) 45%, var(--muted-foreground))' },
];

/** Histogram bucket colors — red → yellow → green quality gradient. */
const PLDDT_BUCKETS: { min: number; max: number; label: string; color: string }[] = [
  { min: 0, max: 50, label: '<50', color: '#ef4444' },
  { min: 50, max: 60, label: '50-60', color: '#f97316' },
  { min: 60, max: 70, label: '60-70', color: '#f59e0b' },
  { min: 70, max: 80, label: '70-80', color: '#eab308' },
  { min: 80, max: 90, label: '80-90', color: '#84cc16' },
  { min: 90, max: 100, label: '90-100', color: '#10b981' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Local-date YYYY-MM-DD key (avoids UTC off-by-one). */
function dayKey(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Short month/day label e.g. "Sep 18". */
function dayLabel(d: string | Date): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function parseMetricNumber(value: string): number | null {
  if (!value) return null;
  const m = value.match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

/** Find first metric whose label contains `substr` (case-insensitive) and parse its value. */
function getMetricNumber(job: Job, substr: string): number | null {
  const m = job.result?.metrics?.find((x) => x.label.toLowerCase().includes(substr.toLowerCase()));
  return m ? parseMetricNumber(m.value) : null;
}

/** Duration in seconds — uses result.durationSec if available, else startedAt→completedAt. */
function jobDurationSec(job: Job): number {
  if (job.result?.durationSec && job.result.durationSec > 0) return job.result.durationSec;
  if (job.startedAt && job.completedAt) {
    const s = new Date(job.startedAt).getTime();
    const e = new Date(job.completedAt).getTime();
    if (!Number.isNaN(s) && !Number.isNaN(e) && e > s) return (e - s) / 1000;
  }
  return 0;
}

/** Format seconds as `Xh Ym Zs` (omit zero leading units). */
function formatHMS(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0s';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.round(totalSec % 60);
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || h > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(' ');
}

/** Compact duration like `1m 4s` or `8.2s`. */
function formatDuration(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const sec = Math.round(s - m * 60);
  return `${m}m ${sec}s`;
}

/** Delta percentage between current and previous values, clamped to ±999%. */
function pctDelta(curr: number, prev: number): number | null {
  if (!Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (prev === 0) return curr === 0 ? 0 : null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function formatDelta(pct: number | null, invert = false): string {
  if (pct === null) return '—';
  const sign = pct > 0 ? '+' : pct < 0 ? '' : '';
  const v = `${sign}${pct.toFixed(1)}%`;
  return v;
}

function isPositiveGood(pct: number | null, invert = false): boolean | null {
  if (pct === null) return null;
  // For metrics where lower is better (duration, error rate), invert polarity.
  const positive = pct > 0;
  return invert ? !positive && pct !== 0 : positive;
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Observe an element's width for responsive SVG rendering. */
function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = e.contentRect.width;
        if (w > 0) setWidth(w);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// ---------------------------------------------------------------------------
// KPI Stat Card (Stat pattern + mini sparkline)
// ---------------------------------------------------------------------------

interface KpiStatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  deltaPct?: number | null;
  /** When true, a decrease is good (e.g. duration). */
  invertDelta?: boolean;
  sparkData?: number[];
  sparkColor?: string;
}

function KpiStatCard({
  label,
  value,
  hint,
  icon: Icon,
  deltaPct,
  invertDelta,
  sparkData,
  sparkColor = 'var(--primary)',
}: KpiStatCardProps) {
  const good = isPositiveGood(deltaPct ?? null, invertDelta);
  return (
    <Card className="stat-card-23r card-hover-lift elevated-button-18r hover-glow-24r overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {label}
            </div>
            <div className="metric-value-glow-15d metric-value-20r mt-1 text-2xl">{value}</div>
            {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
            {deltaPct !== undefined && deltaPct !== null && (
              <div
                className={cn(
                  'mt-2 inline-flex items-center gap-1 text-[11px] font-medium',
                  good === null
                    ? 'text-muted-foreground'
                    : good
                      ? 'stat-trend-up-18r metric-trend-up-22r'
                      : 'stat-trend-down-18r metric-trend-down-22r',
                )}
              >
                {good === null ? (
                  <Activity className="h-3 w-3" />
                ) : good ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {formatDelta(deltaPct, invertDelta)}
                <span className="text-muted-foreground">vs prev</span>
              </div>
            )}
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </div>
        </div>
        {sparkData && sparkData.length > 1 && (
          <div className="mt-3 -mb-1">
            <Sparkline
              data={sparkData}
              height={28}
              color={sparkColor}
              strokeWidth={1.4}
              showDots={false}
              ariaLabel={`${label} trend`}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// ChartCard — gradient-tinted wrapper for all chart panels
// ---------------------------------------------------------------------------

function ChartCard({
  title,
  subtitle,
  icon: Icon,
  children,
  action,
  className,
  bodyClassName,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card
      className={cn(
        'hover-tilt-23r depth-shadow-17r card-glow-16e ambient-blob-15d relative overflow-hidden',
        className,
      )}
    >
      {/* Subtle radial-gradient at top-right (primary 6% opacity) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(60% 80% at 100% 0%, color-mix(in oklch, var(--primary) 6%, transparent), transparent 70%)',
        }}
      />
      <CardHeader className="relative pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm">{title}</CardTitle>
              {subtitle && <CardDescription className="text-[11px]">{subtitle}</CardDescription>}
            </div>
          </div>
          {action}
        </div>
      </CardHeader>
      <CardContent className={cn('relative', bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// (c) Jobs per day stacked-area chart
// ---------------------------------------------------------------------------

interface DayBucket {
  date: Date;
  key: string;
  label: string;
  counts: Record<JobStatus, number>;
}

function buildDayBuckets(jobs: Job[], days: number): DayBucket[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets: DayBucket[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    buckets.push({
      date: d,
      key: dayKey(d),
      label: dayLabel(d),
      counts: { completed: 0, failed: 0, cancelled: 0, running: 0, queued: 0 },
    });
  }
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  for (const j of jobs) {
    const key = dayKey(j.createdAt);
    const i = idx.get(key);
    if (i === undefined) continue;
    buckets[i].counts[j.status]++;
  }
  return buckets;
}

function JobsPerDayChart({ buckets }: { buckets: DayBucket[] }) {
  const [ref, w] = useElementWidth<HTMLDivElement>();
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const width = w || 600;
  const height = 240;
  const padL = 32;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = Math.max(1, width - padL - padR);
  const innerH = Math.max(1, height - padT - padB);
  const n = buckets.length;

  // Series we draw, in stack order (bottom → top).
  const series: JobStatus[] = ['completed', 'failed', 'cancelled', 'running'];

  // Compute cumulative stacked tops
  const maxTotal = Math.max(
    4,
    ...buckets.map((b) => series.reduce((s, k) => s + b.counts[k], 0)),
  );
  // "Nice" rounded max
  const niceMax = Math.ceil(maxTotal / 4) * 4 || 4;
  const xStep = n > 1 ? innerW / (n - 1) : 0;

  // For each series, build top line and bottom line
  type SeriesGeom = {
    status: JobStatus;
    top: [number, number][]; // x,y
    bottom: [number, number][];
  };
  const geoms: SeriesGeom[] = [];
  let prevTops: number[] = buckets.map(() => 0);
  for (const status of series) {
    const tops = buckets.map((b, i) => prevTops[i] + b.counts[status]);
    const topPts = tops.map((v, i) => {
      const x = padL + (n > 1 ? i * xStep : innerW / 2);
      const y = padT + innerH - (v / niceMax) * innerH;
      return [x, y] as [number, number];
    });
    const bottomPts = prevTops.map((v, i) => {
      const x = padL + (n > 1 ? i * xStep : innerW / 2);
      const y = padT + innerH - (v / niceMax) * innerH;
      return [x, y] as [number, number];
    });
    geoms.push({ status, top: topPts, bottom: bottomPts });
    prevTops = tops;
  }

  function areaPath(top: [number, number][], bottom: [number, number][]): string {
    if (top.length === 0) return '';
    const fwd = top.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
    const rev = bottom
      .slice()
      .reverse()
      .map(([x, y]) => `L${x.toFixed(2)},${y.toFixed(2)}`)
      .join(' ');
    return `${fwd} ${rev} Z`;
  }

  function linePath(pts: [number, number][]): string {
    return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  }

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - padL;
    if (n <= 1) {
      setHoverIdx(0);
      return;
    }
    const idx = Math.round(x / xStep);
    setHoverIdx(Math.max(0, Math.min(n - 1, idx)));
  }

  // Y-axis tick lines (4 ticks)
  const yTicks = [0, niceMax / 4, niceMax / 2, (niceMax * 3) / 4, niceMax];

  // X-axis labels: show ~7 evenly spaced
  const xLabelStride = Math.max(1, Math.ceil(n / 7));

  const ariaLabel = `Stacked area chart of jobs per day for the last ${n} days. ` +
    `Series: completed, failed, cancelled, running. Max daily total: ${niceMax} jobs.`;

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Grid lines */}
        {yTicks.map((t, i) => {
          const y = padT + innerH - (t / niceMax) * innerH;
          return (
            <g key={`grid-${i}`}>
              <line
                x1={padL}
                y1={y}
                x2={padL + innerW}
                y2={y}
                stroke="var(--muted-foreground)"
                strokeOpacity={0.18}
                strokeWidth={0.6}
              />
              <text
                x={padL - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground"
                fontSize={10}
              >
                {Math.round(t)}
              </text>
            </g>
          );
        })}

        {/* Stacked areas (reverse order so completed is on top) */}
        {geoms
          .slice()
          .reverse()
          .map((g) => {
            const color = STATUS_COLORS[g.status];
            return (
              <g key={`area-${g.status}`}>
                <path d={areaPath(g.top, g.bottom)} fill={color} fillOpacity={0.32} stroke="none" />
                <path
                  d={linePath(g.top)}
                  fill="none"
                  stroke={color}
                  strokeWidth={1.4}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

        {/* X-axis baseline */}
        <line
          x1={padL}
          y1={padT + innerH}
          x2={padL + innerW}
          y2={padT + innerH}
          stroke="var(--muted-foreground)"
          strokeOpacity={0.3}
          strokeWidth={0.6}
        />

        {/* X-axis labels */}
        {buckets.map((b, i) =>
          i % xLabelStride === 0 || i === n - 1 ? (
            <text
              key={`x-${b.key}`}
              x={padL + (n > 1 ? i * xStep : innerW / 2)}
              y={padT + innerH + 16}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize={10}
            >
              {b.label}
            </text>
          ) : null,
        )}

        {/* Hover indicator */}
        {hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n && (
          <g>
            <line
              x1={padL + (n > 1 ? hoverIdx * xStep : innerW / 2)}
              y1={padT}
              x2={padL + (n > 1 ? hoverIdx * xStep : innerW / 2)}
              y2={padT + innerH}
              stroke="var(--foreground)"
              strokeOpacity={0.4}
              strokeWidth={0.8}
              strokeDasharray="3 3"
            />
            <circle
              cx={padL + (n > 1 ? hoverIdx * xStep : innerW / 2)}
              cy={padT + innerH - (prevTops[hoverIdx] / niceMax) * innerH}
              r={3.5}
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth={1.2}
            />
          </g>
        )}
      </svg>

      {/* Tooltip */}
      {hoverIdx !== null && hoverIdx >= 0 && hoverIdx < n && (
        <div
          className="tooltip-card-16e pointer-events-none absolute z-10"
          style={{
            left: Math.min(
              Math.max(8, padL + (n > 1 ? hoverIdx * xStep : innerW / 2) - 70),
              Math.max(8, width - 150),
            ),
            top: 6,
          }}
        >
          <div className="mb-1 font-medium">{buckets[hoverIdx].label}</div>
          <div className="space-y-0.5">
            {series.map((s) => (
              <div key={s} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 capitalize text-muted-foreground">
                  <span
                    className="inline-block h-2 w-2 rounded-sm"
                    style={{ backgroundColor: STATUS_COLORS[s] }}
                  />
                  {s}
                </span>
                <span className="font-mono tabular-nums">{buckets[hoverIdx].counts[s]}</span>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between gap-3 border-t pt-1 font-medium">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {series.reduce((sum, s) => sum + buckets[hoverIdx].counts[s], 0)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {series.map((s) => (
          <span key={s} className="flex items-center gap-1.5 capitalize">
            <span
              className="inline-block h-2 w-3 rounded-sm"
              style={{ backgroundColor: STATUS_COLORS[s] }}
            />
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// (d) Model usage donut chart
// ---------------------------------------------------------------------------

interface DonutSegment {
  type: ModelType;
  label: string;
  color: string;
  count: number;
  fraction: number;
  start: number;
  end: number;
  largeArc: number;
  d: string;
  hoverD: string;
}

/** Pure helper — computes donut arc paths from segment counts. */
function computeDonutArcs(
  segments: { type: ModelType; label: string; color: string; count: number }[],
  total: number,
  cx: number,
  cy: number,
  r: number,
  hoverR: number,
): DonutSegment[] {
  const out: DonutSegment[] = [];
  // Walk the segments and accumulate the starting angle (start at 12 o'clock).
  let angle = -Math.PI / 2;
  for (const s of segments) {
    const fraction = total > 0 ? s.count / total : 0;
    const sweep = fraction * Math.PI * 2;
    const start = angle;
    const end = angle + sweep;
    angle = end;
    const largeArc = sweep > Math.PI ? 1 : 0;
    const x1 = cx + Math.cos(start) * r;
    const y1 = cy + Math.sin(start) * r;
    const x2 = cx + Math.cos(end) * r;
    const y2 = cy + Math.sin(end) * r;
    const hx1 = cx + Math.cos(start) * hoverR;
    const hy1 = cy + Math.sin(start) * hoverR;
    const hx2 = cx + Math.cos(end) * hoverR;
    const hy2 = cy + Math.sin(end) * hoverR;
    out.push({
      type: s.type,
      label: s.label,
      color: s.color,
      count: s.count,
      fraction,
      start,
      end,
      largeArc,
      d: `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`,
      hoverD: `M ${hx1} ${hy1} A ${hoverR} ${hoverR} 0 ${largeArc} 1 ${hx2} ${hy2}`,
    });
  }
  return out;
}

function ModelUsageDonut({ counts }: { counts: Map<ModelType, number> }) {
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);

  const segments = MODEL_DISPLAY.map((m) => ({
    type: m.type,
    label: m.label,
    color: m.color,
    count: counts.get(m.type) ?? 0,
  })).filter((s) => s.count > 0);

  // SVG dimensions
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const r = 100;
  const strokeW = 12;
  const hoverR = r + 4;

  if (total === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
        <PieChart className="h-6 w-6 opacity-40" />
        No jobs in range.
      </div>
    );
  }

  const arcs = computeDonutArcs(segments, total, cx, cy, r, hoverR);

  const ariaLabel = `Donut chart of model usage distribution. Total ${total} jobs. ` +
    arcs.map((s) => `${s.label}: ${s.count} (${(s.fraction * 100).toFixed(1)}%)`).join('; ') + '.';

  return (
    <div className="grid items-center gap-4 sm:grid-cols-[240px_1fr]">
      <div className="relative mx-auto" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={ariaLabel}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Background ring */}
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--muted)" strokeWidth={strokeW} />
          {/* Segments */}
          {arcs.map((a, i) => (
            <path
              key={a.type}
              d={hoverIdx === i ? a.hoverD : a.d}
              fill="none"
              stroke={a.color}
              strokeWidth={hoverIdx === i ? strokeW + 3 : strokeW}
              strokeLinecap="butt"
              onMouseEnter={() => setHoverIdx(i)}
              style={{ transition: 'stroke-width 0.15s ease, d 0.15s ease' }}
            />
          ))}
        </svg>
        {/* Center label */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="kpi-number-16e text-2xl font-bold tabular-nums">
            {hoverIdx !== null ? arcs[hoverIdx].count : total}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {hoverIdx !== null ? arcs[hoverIdx].label : 'Total jobs'}
          </div>
          {hoverIdx !== null && (
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {((arcs[hoverIdx].fraction ?? 0) * 100).toFixed(1)}%
            </div>
          )}
        </div>
      </div>

      {/* Legend */}
      <ul className="space-y-1.5">
        {arcs.map((a, i) => (
          <li
            key={a.type}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
            className={cn(
              'flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1 text-xs transition-colors',
              hoverIdx === i ? 'bg-accent/60' : '',
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ backgroundColor: a.color }}
              />
              <span className="truncate font-medium">{a.label}</span>
            </span>
            <span className="flex items-center gap-2 tabular-nums">
              <span className="font-mono">{a.count}</span>
              <span className="text-muted-foreground">
                {((a.fraction ?? 0) * 100).toFixed(1)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// (e) Duration trend line chart with min/max band
// ---------------------------------------------------------------------------

interface DayDuration {
  label: string;
  key: string;
  avg: number;
  min: number;
  max: number;
  count: number;
}

function DurationTrendChart({ days }: { days: DayDuration[] }) {
  const [ref, w] = useElementWidth<HTMLDivElement>();
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const width = w || 600;
  const height = 240;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = Math.max(1, width - padL - padR);
  const innerH = Math.max(1, height - padT - padB);
  const n = days.length;

  const validDays = days.filter((d) => d.count > 0);
  const maxVal = Math.max(10, ...validDays.map((d) => d.max));
  const niceMax = Math.ceil(maxVal / 10) * 10 || 10;

  const xStep = n > 1 ? innerW / (n - 1) : 0;
  const xAt = (i: number) => padL + (n > 1 ? i * xStep : innerW / 2);
  const yAt = (v: number) => padT + innerH - (v / niceMax) * innerH;

  // Build band path (min/max polygon)
  const topPts = days.map((d, i) => [xAt(i), yAt(d.max)] as [number, number]);
  const bottomPts = days
    .map((d, i) => [xAt(i), yAt(d.min)] as [number, number])
    .reverse();
  const bandPath =
    topPts.length > 0
      ? topPts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ') +
        ' ' +
        bottomPts.map(([x, y]) => `L${x.toFixed(2)},${y.toFixed(2)}`).join(' ') +
        ' Z'
      : '';

  const avgLine =
    days.length > 0
      ? days
          .map((d, i) => {
            const x = xAt(i);
            const y = yAt(d.avg);
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
          })
          .join(' ')
      : '';

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - padL;
    if (n <= 1) {
      setHoverIdx(0);
      return;
    }
    const idx = Math.round(x / xStep);
    setHoverIdx(Math.max(0, Math.min(n - 1, idx)));
  }

  const yTicks = [0, niceMax / 2, niceMax];
  const xLabelStride = Math.max(1, Math.ceil(n / 7));

  const ariaLabel = `Line chart of average job duration per day. Min/max band shaded. ` +
    `Range: 0 to ${niceMax} seconds, ${n} days.`;

  return (
    <div ref={ref} className="relative w-full">
      {n === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <Clock className="h-6 w-6 opacity-40" />
          No duration data in range.
        </div>
      ) : (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Grid */}
          {yTicks.map((t, i) => {
            const y = yAt(t);
            return (
              <g key={`grid-${i}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + innerW}
                  y2={y}
                  stroke="var(--muted-foreground)"
                  strokeOpacity={0.18}
                  strokeWidth={0.6}
                />
                <text
                  x={padL - 4}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground"
                  fontSize={10}
                >
                  {formatDuration(t)}
                </text>
              </g>
            );
          })}

          {/* Min/max band */}
          {bandPath && (
            <path
              d={bandPath}
              fill="var(--chart-2)"
              fillOpacity={0.15}
              stroke="none"
            />
          )}

          {/* Average line */}
          {avgLine && (
            <path
              d={avgLine}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Data points */}
          {days.map((d, i) =>
            d.count > 0 ? (
              <circle
                key={`pt-${d.key}`}
                cx={xAt(i)}
                cy={yAt(d.avg)}
                r={hoverIdx === i ? 4 : 2.6}
                fill="var(--background)"
                stroke="var(--primary)"
                strokeWidth={1.4}
              />
            ) : null,
          )}

          {/* Baseline */}
          <line
            x1={padL}
            y1={padT + innerH}
            x2={padL + innerW}
            y2={padT + innerH}
            stroke="var(--muted-foreground)"
            strokeOpacity={0.3}
            strokeWidth={0.6}
          />

          {/* X labels */}
          {days.map((d, i) =>
            i % xLabelStride === 0 || i === n - 1 ? (
              <text
                key={`x-${d.key}`}
                x={xAt(i)}
                y={padT + innerH + 16}
                textAnchor="middle"
                className="fill-muted-foreground"
                fontSize={10}
              >
                {d.label}
              </text>
            ) : null,
          )}

          {/* Hover line */}
          {hoverIdx !== null && days[hoverIdx] && days[hoverIdx].count > 0 && (
            <line
              x1={xAt(hoverIdx)}
              y1={padT}
              x2={xAt(hoverIdx)}
              y2={padT + innerH}
              stroke="var(--foreground)"
              strokeOpacity={0.4}
              strokeWidth={0.8}
              strokeDasharray="3 3"
            />
          )}
        </svg>
      )}

      {/* Tooltip */}
      {hoverIdx !== null && days[hoverIdx] && days[hoverIdx].count > 0 && (
        <div
          className="tooltip-card-16e pointer-events-none absolute z-10"
          style={{
            left: Math.min(Math.max(8, xAt(hoverIdx) - 60), Math.max(8, width - 140)),
            top: 6,
          }}
        >
          <div className="mb-1 font-medium">{days[hoverIdx].label}</div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Avg</span>
              <span className="font-mono tabular-nums">{formatDuration(days[hoverIdx].avg)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Min</span>
              <span className="font-mono tabular-nums">{formatDuration(days[hoverIdx].min)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Max</span>
              <span className="font-mono tabular-nums">{formatDuration(days[hoverIdx].max)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3 border-t pt-1">
              <span className="text-muted-foreground">Jobs</span>
              <span className="font-mono tabular-nums">{days[hoverIdx].count}</span>
            </div>
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded-sm bg-primary" />
          Average
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-4 rounded-sm"
            style={{ backgroundColor: 'color-mix(in oklch, var(--chart-2) 30%, transparent)' }}
          />
          Min – Max band
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// (f) Confidence (pLDDT) histogram
// ---------------------------------------------------------------------------

interface PlddtBucket {
  min: number;
  max: number;
  label: string;
  color: string;
  count: number;
}

/**
 * Pure helper — buckets pLDDT metric values (across the supplied jobs) into
 * the standard histogram ranges. Extracted from `ConfidenceHistogram` so the
 * Analytics export dropdown (Task 16-c) can reuse the exact same bucketing
 * logic when serializing pLDDT distribution to CSV.
 */
function computePlddtBuckets(jobs: Job[]): { buckets: PlddtBucket[]; total: number } {
  const plddtValues = jobs
    .map((j) => getMetricNumber(j, 'plddt'))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const buckets: PlddtBucket[] = PLDDT_BUCKETS.map((b) => ({
    ...b,
    count: plddtValues.filter((v) => v >= b.min && v < b.max).length,
  }));
  // Values exactly at 100 fall outside `v < b.max` for the last bucket, so
  // we top them up explicitly.
  if (plddtValues.some((v) => v === 100) && buckets.length > 0) {
    buckets[buckets.length - 1]!.count += plddtValues.filter((v) => v === 100).length;
  }
  return { buckets, total: plddtValues.length };
}

function ConfidenceHistogram({ jobs }: { jobs: Job[] }) {
  const [ref, w] = useElementWidth<HTMLDivElement>();
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const width = w || 600;
  const height = 240;
  const padL = 32;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const innerW = Math.max(1, width - padL - padR);
  const innerH = Math.max(1, height - padT - padB);

  const { buckets, total: plddtCount } = computePlddtBuckets(jobs);
  // Reuse the same bucket array for rendering — `count` and `color`/`label`
  // are stable across calls when the input jobs are unchanged.

  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const niceMax = Math.ceil(maxCount / 4) * 4 || 4;
  const yTicks = [0, niceMax / 2, niceMax];
  const n = buckets.length;
  const colW = innerW / n;
  const barW = colW * 0.8;
  const barPad = (colW - barW) / 2;

  const ariaLabel = `Histogram of pLDDT confidence scores across ${plddtCount} completed jobs. ` +
    buckets.map((b) => `${b.label}: ${b.count}`).join('; ') + '.';

  if (plddtCount === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
        <Gauge className="h-6 w-6 opacity-40" />
        No pLDDT metrics available in this range.
      </div>
    );
  }

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Grid */}
        {yTicks.map((t, i) => {
          const y = padT + innerH - (t / niceMax) * innerH;
          return (
            <g key={`grid-${i}`}>
              <line
                x1={padL}
                y1={y}
                x2={padL + innerW}
                y2={y}
                stroke="var(--muted-foreground)"
                strokeOpacity={0.18}
                strokeWidth={0.6}
              />
              <text
                x={padL - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground"
                fontSize={10}
              >
                {Math.round(t)}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {buckets.map((b, i) => {
          const h = (b.count / niceMax) * innerH;
          const x = padL + i * colW + barPad;
          const y = padT + innerH - h;
          return (
            <g
              key={b.label}
              onMouseEnter={() => setHoverIdx(i)}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(0, h)}
                rx={3}
                ry={3}
                fill={b.color}
                fillOpacity={hoverIdx === null || hoverIdx === i ? 0.9 : 0.4}
                style={{ transition: 'fill-opacity 0.15s ease' }}
              />
              {/* Count label above */}
              {b.count > 0 && (
                <text
                  x={x + barW / 2}
                  y={y - 4}
                  textAnchor="middle"
                  className="fill-foreground"
                  fontSize={10}
                  fontWeight={600}
                >
                  {b.count}
                </text>
              )}
              {/* X label */}
              <text
                x={x + barW / 2}
                y={padT + innerH + 16}
                textAnchor="middle"
                className="fill-muted-foreground"
                fontSize={10}
              >
                {b.label}
              </text>
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={padL}
          y1={padT + innerH}
          x2={padL + innerW}
          y2={padT + innerH}
          stroke="var(--muted-foreground)"
          strokeOpacity={0.3}
          strokeWidth={0.6}
        />
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
        <span className="font-medium text-foreground/80">Quality:</span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: '#ef4444' }} /> Poor
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: '#f59e0b' }} /> Low
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: '#eab308' }} /> Fair
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: '#84cc16' }} /> Good
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: '#10b981' }} /> High
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// (g) Status breakdown horizontal stacked bar
// ---------------------------------------------------------------------------

interface StatusSegment {
  status: JobStatus;
  value: number;
  x: number;
  width: number;
  pct: number;
}

/** Pure helper — computes the horizontal-bar segments from status counts. */
function computeStatusSegments(
  counts: Record<JobStatus, number>,
  totalWidth: number,
): { segments: StatusSegment[]; total: number } {
  const total = STATUS_ORDER.reduce((s, k) => s + (counts[k] ?? 0), 0);
  const segments: StatusSegment[] = [];
  let cursor = 0;
  for (const status of STATUS_ORDER) {
    const v = counts[status] ?? 0;
    if (v === 0) continue;
    const segW = total > 0 ? (v / total) * totalWidth : 0;
    segments.push({
      status,
      value: v,
      x: cursor,
      width: segW,
      pct: total > 0 ? (v / total) * 100 : 0,
    });
    cursor += segW;
  }
  return { segments, total };
}

function StatusBreakdownBar({ counts }: { counts: Record<JobStatus, number> }) {
  const [ref, w] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<JobStatus | null>(null);
  const width = w || 600;
  const height = 36;
  const { segments, total } = computeStatusSegments(counts, width);

  const ariaLabel = `Horizontal stacked bar of job status breakdown. Total ${total} jobs. ` +
    STATUS_ORDER.map((s) => `${s}: ${counts[s] ?? 0}`).join('; ') + '.';

  if (total === 0) {
    return (
      <div className="flex h-12 items-center justify-center rounded-md border bg-muted/30 text-xs text-muted-foreground">
        No jobs in selected range.
      </div>
    );
  }

  return (
    <div ref={ref} className="w-full">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setHover(null)}
        className="overflow-visible rounded-md"
      >
        {segments.map((seg) => (
          <g
            key={seg.status}
            onMouseEnter={() => setHover(seg.status)}
          >
            <rect
              x={seg.x}
              y={0}
              width={seg.width}
              height={height}
              fill={STATUS_COLORS[seg.status]}
              fillOpacity={hover === null || hover === seg.status ? 0.85 : 0.4}
              stroke="var(--background)"
              strokeWidth={1}
              style={{ transition: 'fill-opacity 0.15s ease' }}
            />
            {/* In-segment label if wide enough */}
            {seg.width > 50 && (
              <text
                x={seg.x + seg.width / 2}
                y={height / 2 + 4}
                textAnchor="middle"
                className="fill-white"
                fontSize={11}
                fontWeight={600}
                style={{ textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}
              >
                {Math.round(seg.pct)}%
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
        {STATUS_ORDER.map((s) => {
          const v = counts[s] ?? 0;
          const pct = total > 0 ? (v / total) * 100 : 0;
          return (
            <button
              key={s}
              type="button"
              onMouseEnter={() => setHover(s)}
              onMouseLeave={() => setHover(null)}
              className={cn(
                'flex items-center gap-1.5 capitalize transition-opacity',
                hover !== null && hover !== s ? 'opacity-40' : '',
              )}
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: STATUS_COLORS[s] }}
              />
              <span className="font-medium">{s}</span>
              <span className="font-mono tabular-nums text-muted-foreground">
                {v} · {pct.toFixed(1)}%
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// (h) Top jobs table (slowest / fastest)
// ---------------------------------------------------------------------------

function TopJobsTable({
  title,
  subtitle,
  icon: Icon,
  jobs,
  emptyText,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  jobs: Job[];
  emptyText: string;
}) {
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);
  const setActiveView = useAppStore((s) => s.setActiveView);

  function openJob(job: Job) {
    setPendingJobId(job.id);
    setActiveView('jobs');
  }

  return (
    <Card className="card-glow-16e overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div>
            <CardTitle className="text-sm">{title}</CardTitle>
            <CardDescription className="text-[11px]">{subtitle}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="scrollbar-thin-16e p-0">
        {jobs.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">{emptyText}</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-muted/30 text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="px-3 py-2 font-medium">Job</th>
                <th className="px-3 py-2 font-medium">Model</th>
                <th className="px-3 py-2 text-right font-medium">Duration</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job, i) => (
                <tr
                  key={job.id}
                  onClick={() => openJob(job)}
                  className={cn(
                    'cursor-pointer border-b last:border-b-0 transition-colors hover:bg-accent/50',
                    i % 2 === 1 ? 'bg-muted/20' : '',
                  )}
                >
                  <td className="max-w-[180px] truncate px-3 py-2 font-medium">
                    {job.title}
                  </td>
                  <td className="px-3 py-2">
                    <ModelTypeBadge modelType={job.modelType} />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatDuration(jobDurationSec(job))}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={job.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// (i) Insights panel
// ---------------------------------------------------------------------------

interface Insight {
  icon: string;
  color: string;
  text: string;
}

function InsightsPanel({ insights }: { insights: Insight[] }) {
  return (
    <Card className="gradient-border-24r relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(60% 80% at 0% 0%, color-mix(in oklch, var(--chart-4) 8%, transparent), transparent 70%)',
        }}
      />
      <CardHeader className="relative pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-sm">Insights</CardTitle>
            <CardDescription className="text-[11px]">
              Auto-generated patterns detected in your job history
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="relative">
        {insights.length === 0 ? (
          <div className="py-4 text-center text-xs text-muted-foreground">
            No notable insights yet — run more jobs to surface patterns.
          </div>
        ) : (
          <ul className="space-y-2">
            {insights.map((ins, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-md border bg-card/60 px-3 py-2 text-xs"
              >
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]"
                  style={{ backgroundColor: `color-mix(in oklch, ${ins.color} 20%, transparent)` }}
                >
                  <span style={{ color: ins.color }}>{ins.icon}</span>
                </span>
                <span className="leading-relaxed text-foreground/90">{ins.text}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Analytics skeleton (loading state)
// ---------------------------------------------------------------------------

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      {/* KPI row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border bg-card p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 space-y-2">
                <div className="skeleton skeleton-wave-23r h-3 w-20" />
                <div className="skeleton skeleton-wave-23r h-7 w-14" />
                <div className="skeleton skeleton-wave-23r h-3 w-24" />
              </div>
              <div className="skeleton skeleton-wave-23r h-9 w-9 rounded-lg" />
            </div>
            <div className="skeleton skeleton-wave-23r mt-3 h-7 w-full" />
          </div>
        ))}
      </div>
      {/* Big chart placeholder */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="skeleton skeleton-wave-23r lg:col-span-2 h-72 w-full rounded-lg" />
        <div className="skeleton skeleton-wave-23r h-72 w-full rounded-lg" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="skeleton skeleton-wave-23r h-72 w-full rounded-lg" />
        <div className="skeleton skeleton-wave-23r h-72 w-full rounded-lg" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AnalyticsView() {
  const jobsQ = useJobs();
  const allJobs = jobsQ.data ?? [];
  const [range, setRange] = React.useState<TimeRange>(30);
  const setActiveView = useAppStore((s) => s.setActiveView);

  // Filter jobs by time range
  const filteredJobs = React.useMemo(() => {
    if (range === 'all') return allJobs;
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (range - 1));
    return allJobs.filter((j) => new Date(j.createdAt) >= cutoff);
  }, [allJobs, range]);

  // For previous-period deltas, also compute previous-window jobs
  const prevJobs = React.useMemo(() => {
    if (range === 'all') return [];
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (range - 1));
    const prevCutoff = new Date(cutoff);
    prevCutoff.setDate(prevCutoff.getDate() - range);
    return allJobs.filter((j) => {
      const d = new Date(j.createdAt);
      return d >= prevCutoff && d < cutoff;
    });
  }, [allJobs, range]);

  // Day buckets (for jobs-per-day & duration trend)
  const days = typeof range === 'number' ? range : 30;
  const dayBuckets = React.useMemo(() => buildDayBuckets(filteredJobs, days), [filteredJobs, days]);

  // KPI calculations
  const totalJobs = filteredJobs.length;
  const completedJobs = filteredJobs.filter((j) => j.status === 'completed');
  const successRate = totalJobs > 0 ? (completedJobs.length / totalJobs) * 100 : 0;
  const totalComputeSec = completedJobs.reduce((s, j) => s + jobDurationSec(j), 0);
  const avgDuration =
    completedJobs.length > 0 ? totalComputeSec / completedJobs.length : 0;

  // Previous-period KPIs
  const prevTotal = prevJobs.length;
  const prevCompleted = prevJobs.filter((j) => j.status === 'completed');
  const prevSuccessRate = prevTotal > 0 ? (prevCompleted.length / prevTotal) * 100 : 0;
  const prevComputeSec = prevCompleted.reduce((s, j) => s + jobDurationSec(j), 0);
  const prevAvgDuration =
    prevCompleted.length > 0 ? prevComputeSec / prevCompleted.length : 0;

  const deltaTotal = range === 'all' ? null : pctDelta(totalJobs, prevTotal);
  const deltaSuccess = range === 'all' ? null : pctDelta(successRate, prevSuccessRate);
  const deltaCompute = range === 'all' ? null : pctDelta(totalComputeSec, prevComputeSec);
  const deltaAvgDur = range === 'all' ? null : pctDelta(avgDuration, prevAvgDuration);

  // Sparkline data — last 7 day buckets of jobs-per-day total
  const jobsPerDaySpark = dayBuckets.slice(-7).map((b) =>
    STATUS_ORDER.reduce((s, k) => s + b.counts[k], 0),
  );
  const successPerDaySpark = dayBuckets.slice(-7).map((b) => {
    const t = b.counts.completed + b.counts.failed + b.counts.cancelled;
    return t > 0 ? (b.counts.completed / t) * 100 : 0;
  });
  const computePerDaySpark = dayBuckets.slice(-7).map((b) => {
    // Approximate compute per day by counting completed jobs that day with avg dur
    const c = b.counts.completed;
    return c * (avgDuration || 1);
  });
  const avgDurPerDaySpark = dayBuckets.slice(-7).map(() => avgDuration || 0);

  // Model usage counts
  const modelCounts = React.useMemo(() => {
    const m = new Map<ModelType, number>();
    for (const j of filteredJobs) {
      m.set(j.modelType, (m.get(j.modelType) ?? 0) + 1);
    }
    return m;
  }, [filteredJobs]);

  // Status counts
  const statusCounts = React.useMemo(() => {
    const c: Record<JobStatus, number> = {
      completed: 0,
      failed: 0,
      cancelled: 0,
      running: 0,
      queued: 0,
    };
    for (const j of filteredJobs) c[j.status]++;
    return c;
  }, [filteredJobs]);

  // Duration per day
  const dayDurations: DayDuration[] = React.useMemo(() => {
    return dayBuckets.map((b) => {
      const jobsThatDay = filteredJobs.filter((j) => dayKey(j.createdAt) === b.key && j.result);
      const durs = jobsThatDay.map((j) => jobDurationSec(j)).filter((d) => d > 0);
      if (durs.length === 0) {
        return { label: b.label, key: b.key, avg: 0, min: 0, max: 0, count: 0 };
      }
      return {
        label: b.label,
        key: b.key,
        avg: durs.reduce((a, x) => a + x, 0) / durs.length,
        min: Math.min(...durs),
        max: Math.max(...durs),
        count: durs.length,
      };
    });
  }, [dayBuckets, filteredJobs]);

  // Top 5 slowest / fastest (only completed jobs with duration)
  const completedWithDuration = React.useMemo(() => {
    return filteredJobs
      .filter((j) => j.status === 'completed')
      .map((j) => ({ job: j, dur: jobDurationSec(j) }))
      .filter((x) => x.dur > 0);
  }, [filteredJobs]);

  const slowest = React.useMemo(
    () => [...completedWithDuration].sort((a, b) => b.dur - a.dur).slice(0, 5).map((x) => x.job),
    [completedWithDuration],
  );
  const fastest = React.useMemo(
    () => [...completedWithDuration].sort((a, b) => a.dur - b.dur).slice(0, 5).map((x) => x.job),
    [completedWithDuration],
  );

  // Insights generation (pure helper invoked each render)
  const insights = generateInsights({
    modelCounts,
    totalJobs,
    filteredJobs,
    completedJobs,
    prevCompleted,
    range,
    statusCounts,
    deltaAvgDur,
    dayBuckets,
  });

  // Task 16-c — analytics export handlers. Each CSV option serializes the
  // underlying data of its corresponding chart to a flat row list. The
  // "All data as JSON" option bundles every dataset (plus the KPI block)
  // into a single nested object so it round-trips cleanly through any
  // downstream consumer. Filenames follow `foundry-analytics-{section}-YYYY-MM-DD-HHmm.{ext}`.
  const plddtBuckets = computePlddtBuckets(completedJobs);

  const handleExportJobsPerDay = () => {
    if (dayBuckets.length === 0) {
      toast.error('No jobs-per-day data to export.');
      return;
    }
    const rows: Record<string, unknown>[] = dayBuckets.map((b) => {
      const total =
        b.counts.completed +
        b.counts.failed +
        b.counts.cancelled +
        b.counts.running +
        b.counts.queued;
      return {
        date: b.key,
        label: b.label,
        completed: b.counts.completed,
        failed: b.counts.failed,
        cancelled: b.counts.cancelled,
        running: b.counts.running,
        queued: b.counts.queued,
        total,
      };
    });
    downloadCSV(exportFilename('foundry-analytics-jobs-per-day', 'csv'), rows);
    toast.success(`Exported ${rows.length} day${rows.length === 1 ? '' : 's'} of jobs-per-day data.`);
  };

  const handleExportModelUsage = () => {
    const total = Array.from(modelCounts.values()).reduce((a, b) => a + b, 0);
    if (total === 0) {
      toast.error('No model-usage data to export.');
      return;
    }
    const rows: Record<string, unknown>[] = MODEL_DISPLAY.map((m) => {
      const count = modelCounts.get(m.type) ?? 0;
      return {
        modelType: m.type,
        label: m.label,
        count,
        fraction: total > 0 ? count / total : 0,
      };
    });
    downloadCSV(exportFilename('foundry-analytics-model-usage', 'csv'), rows);
    toast.success(`Exported model usage across ${rows.length} model types.`);
  };

  const handleExportDurationTrend = () => {
    const withData = dayDurations.filter((d) => d.count > 0);
    if (withData.length === 0) {
      toast.error('No duration-trend data to export.');
      return;
    }
    const rows: Record<string, unknown>[] = dayDurations.map((d) => ({
      date: d.key,
      label: d.label,
      avgSec: d.avg,
      minSec: d.min,
      maxSec: d.max,
      jobCount: d.count,
    }));
    downloadCSV(exportFilename('foundry-analytics-duration-trend', 'csv'), rows);
    toast.success(`Exported duration trend for ${dayDurations.length} day${dayDurations.length === 1 ? '' : 's'}.`);
  };

  const handleExportPlddtDistribution = () => {
    if (plddtBuckets.total === 0) {
      toast.error('No pLDDT distribution data to export.');
      return;
    }
    const rows: Record<string, unknown>[] = plddtBuckets.buckets.map((b) => ({
      label: b.label,
      min: b.min,
      max: b.max,
      count: b.count,
      fraction: plddtBuckets.total > 0 ? b.count / plddtBuckets.total : 0,
    }));
    downloadCSV(exportFilename('foundry-analytics-plddt-distribution', 'csv'), rows);
    toast.success(`Exported pLDDT distribution (${plddtBuckets.total} value${plddtBuckets.total === 1 ? '' : 's'} across ${rows.length} buckets).`);
  };

  const handleExportAllJSON = () => {
    if (filteredJobs.length === 0) {
      toast.error('No analytics data to export.');
      return;
    }
    const totalModelJobs = Array.from(modelCounts.values()).reduce((a, b) => a + b, 0);
    const payload = {
      exportedAt: new Date().toISOString(),
      range: typeof range === 'number' ? `${range}d` : 'all',
      kpis: {
        totalJobs,
        completedJobs: completedJobs.length,
        successRate,
        totalComputeSec,
        avgDuration,
      },
      jobsPerDay: dayBuckets.map((b) => ({
        date: b.key,
        label: b.label,
        completed: b.counts.completed,
        failed: b.counts.failed,
        cancelled: b.counts.cancelled,
        running: b.counts.running,
        queued: b.counts.queued,
      })),
      modelUsage: MODEL_DISPLAY.map((m) => ({
        modelType: m.type,
        label: m.label,
        count: modelCounts.get(m.type) ?? 0,
        fraction: totalModelJobs > 0 ? (modelCounts.get(m.type) ?? 0) / totalModelJobs : 0,
      })),
      durationTrend: dayDurations.map((d) => ({
        date: d.key,
        label: d.label,
        avgSec: d.avg,
        minSec: d.min,
        maxSec: d.max,
        jobCount: d.count,
      })),
      plddtDistribution: plddtBuckets.buckets.map((b) => ({
        label: b.label,
        min: b.min,
        max: b.max,
        count: b.count,
      })),
      statusBreakdown: STATUS_ORDER.map((s) => ({
        status: s,
        count: statusCounts[s] ?? 0,
        fraction: totalJobs > 0 ? (statusCounts[s] ?? 0) / totalJobs : 0,
      })),
      slowestJobs: slowest.map((j) => ({
        id: j.id,
        title: j.title,
        modelType: j.modelType,
        durationSec: jobDurationSec(j),
        status: j.status,
      })),
      fastestJobs: fastest.map((j) => ({
        id: j.id,
        title: j.title,
        modelType: j.modelType,
        durationSec: jobDurationSec(j),
        status: j.status,
      })),
    };
    downloadJSON(exportFilename('foundry-analytics-all', 'json'), payload);
    toast.success('Exported full analytics dataset as JSON.');
  };

  // ---- Render ----

  if (jobsQ.isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="skeleton shimmer-skeleton-24r h-8 w-48" />
          <div className="skeleton shimmer-skeleton-24r h-8 w-64" />
        </div>
        <AnalyticsSkeleton />
      </div>
    );
  }

  if (allJobs.length === 0) {
    return (
      <div className="animate-fade-in-up space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h1 className="gradient-text-16e text-xl font-semibold tracking-tight">Analytics</h1>
          </div>
        </div>
        <EmptyState
          icon={BarChart3}
          title="No analytics yet"
          description="Run a few design, folding, or inverse-folding jobs to start seeing trends, success rates, model usage distributions and confidence metrics here."
          action={
            <Button size="sm" onClick={() => setActiveView('rfd3')}>
              <Sparkles className="mr-1.5 h-4 w-4" /> Start a job
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-primary" />
          <h1 className="gradient-text-16e text-xl font-semibold tracking-tight">Analytics</h1>
          <Badge variant="outline" className="gap-1.5">
            <Activity className="h-3 w-3" />
            {filteredJobs.length} job{filteredJobs.length === 1 ? '' : 's'}
          </Badge>
        </div>

        {/* Right-side cluster: Export dropdown + Time range selector */}
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                aria-label="Export analytics"
              >
                <Download className="h-3.5 w-3.5" />
                Export
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Export analytics data
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleExportAllJSON}>
                <FileJson className="h-3.5 w-3.5" />
                All data as JSON
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleExportJobsPerDay}>
                <FileText className="h-3.5 w-3.5" />
                Jobs per day (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleExportModelUsage}>
                <FileText className="h-3.5 w-3.5" />
                Model usage (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleExportDurationTrend}>
                <FileText className="h-3.5 w-3.5" />
                Duration trend (CSV)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleExportPlddtDistribution}>
                <FileText className="h-3.5 w-3.5" />
                pLDDT distribution (CSV)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Time range selector */}
          <div
            role="group"
            aria-label="Time range selector"
            className="inline-flex items-center rounded-lg border bg-card p-0.5 shadow-sm"
          >
            {TIME_RANGES.map((tr) => (
              <button
                key={String(tr.value)}
                type="button"
                onClick={() => setRange(tr.value)}
                aria-pressed={range === tr.value}
                className={cn(
                  'btn-press rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                  range === tr.value
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {tr.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* (b) KPI row */}
      <section aria-label="Key performance indicators" className="stat-grid-22r stagger-children grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiStatCard
          label="Total jobs"
          value={totalJobs}
          hint={range === 'all' ? 'all time' : `last ${range} days`}
          icon={ListChecks}
          deltaPct={deltaTotal}
          sparkData={jobsPerDaySpark}
          sparkColor="var(--primary)"
        />
        <KpiStatCard
          label="Success rate"
          value={`${successRate.toFixed(1)}%`}
          hint={`${completedJobs.length} of ${totalJobs} completed`}
          icon={CheckCircle2}
          deltaPct={deltaSuccess}
          sparkData={successPerDaySpark}
          sparkColor="var(--chart-1)"
        />
        <KpiStatCard
          label="Total compute"
          value={formatHMS(totalComputeSec)}
          hint={`${completedJobs.length} completed runs`}
          icon={Clock}
          deltaPct={deltaCompute}
          invertDelta
          sparkData={computePerDaySpark}
          sparkColor="var(--chart-2)"
        />
        <KpiStatCard
          label="Avg duration"
          value={formatDuration(avgDuration)}
          hint="per completed job"
          icon={Gauge}
          deltaPct={deltaAvgDur}
          invertDelta
          sparkData={avgDurPerDaySpark}
          sparkColor="var(--chart-3)"
        />
      </section>

      {/* (c) Jobs per day + (d) Model usage donut */}
      <section className="grid gap-4 lg:grid-cols-3" aria-label="Activity charts">
        <ChartCard
          title="Jobs per day"
          subtitle={`Stacked by status — last ${days} days`}
          icon={Activity}
          className="lg:col-span-2"
          bodyClassName="pt-2"
        >
          <JobsPerDayChart buckets={dayBuckets} />
        </ChartCard>
        <ChartCard
          title="Model usage"
          subtitle="Distribution by model type"
          icon={PieChart}
          bodyClassName="pt-2"
        >
          <ModelUsageDonut counts={modelCounts} />
        </ChartCard>
      </section>

      {/* (e) Duration trend + (f) Confidence histogram */}
      <section className="grid gap-4 lg:grid-cols-2" aria-label="Trend charts">
        <ChartCard
          title="Duration trend"
          subtitle="Daily average with min/max band"
          icon={Clock}
          bodyClassName="pt-2"
        >
          <DurationTrendChart days={dayDurations} />
        </ChartCard>
        <ChartCard
          title="Confidence distribution"
          subtitle="pLDDT scores across completed jobs"
          icon={Gauge}
          bodyClassName="pt-2"
        >
          <ConfidenceHistogram jobs={completedJobs} />
        </ChartCard>
      </section>

      {/* (g) Status breakdown */}
      <section aria-label="Status breakdown">
        <ChartCard
          title="Status breakdown"
          subtitle="Proportion of jobs by current status"
          icon={Zap}
          bodyClassName="pt-2"
        >
          <StatusBreakdownBar counts={statusCounts} />
        </ChartCard>
      </section>

      {/* (h) Top jobs tables */}
      <section className="grid gap-4 lg:grid-cols-2" aria-label="Top jobs">
        <TopJobsTable
          title="Slowest jobs"
          subtitle="Top 5 by duration (completed only)"
          icon={Clock}
          jobs={slowest}
          emptyText="No completed jobs with duration data in range."
        />
        <TopJobsTable
          title="Fastest jobs"
          subtitle="Top 5 quickest (completed only)"
          icon={Zap}
          jobs={fastest}
          emptyText="No completed jobs with duration data in range."
        />
      </section>

      {/* (i) Insights panel */}
      <section aria-label="Insights">
        <InsightsPanel insights={insights} />
      </section>
    </div>
  );
}

/** Average pLDDT across jobs (returns null if no data). */
function avgPlddt(jobs: Job[]): number | null {
  const values = jobs
    .map((j) => getMetricNumber(j, 'plddt'))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Build the auto-generated insights list. Pure function — given the current
 * analytics state, returns a list of { icon, color, text } insights.
 */
function generateInsights(state: {
  modelCounts: Map<ModelType, number>;
  totalJobs: number;
  filteredJobs: Job[];
  completedJobs: Job[];
  prevCompleted: Job[];
  range: TimeRange;
  statusCounts: Record<JobStatus, number>;
  deltaAvgDur: number | null;
  dayBuckets: DayBucket[];
}): Insight[] {
  const {
    modelCounts,
    totalJobs,
    filteredJobs,
    completedJobs,
    prevCompleted,
    range,
    statusCounts,
    deltaAvgDur,
    dayBuckets,
  } = state;
  const out: Insight[] = [];

  // 1. Most-used model
  let topModel: { type: ModelType; count: number } | null = null;
  for (const [type, count] of modelCounts) {
    if (!topModel || count > topModel.count) {
      topModel = { type, count };
    }
  }
  if (topModel && totalJobs > 0) {
    const label = MODEL_DISPLAY.find((m) => m.type === topModel!.type)?.label ?? topModel.type;
    const pct = ((topModel.count / totalJobs) * 100).toFixed(1);
    out.push({
      icon: '★',
      color: 'var(--chart-1)',
      text: `${label} is your most-used model (${topModel.count} jobs, ${pct}% of total).`,
    });
  }

  // 2. Highest success rate per model (min 2 jobs)
  const perModel = MODEL_DISPLAY.map((m) => {
    const jobsM = filteredJobs.filter((j) => j.modelType === m.type);
    const completedM = jobsM.filter((j) => j.status === 'completed');
    const rate = jobsM.length > 0 ? (completedM.length / jobsM.length) * 100 : 0;
    return { ...m, total: jobsM.length, completed: completedM.length, rate };
  }).filter((m) => m.total >= 2);
  perModel.sort((a, b) => b.rate - a.rate);
  if (perModel.length > 0 && perModel[0] && perModel[0].rate > 0) {
    const best = perModel[0];
    out.push({
      icon: '✓',
      color: 'var(--chart-2)',
      text: `${best.label} has the highest success rate (${best.rate.toFixed(0)}% — ${best.completed}/${best.total} jobs).`,
    });
  }

  // 3. pLDDT trend vs previous period
  const currPlddt = avgPlddt(completedJobs);
  const prevPlddtVal = avgPlddt(prevCompleted);
  if (currPlddt !== null && prevPlddtVal !== null && range !== 'all') {
    const delta = currPlddt - prevPlddtVal;
    if (Math.abs(delta) >= 0.5) {
      out.push({
        icon: delta > 0 ? '↑' : '↓',
        color: delta > 0 ? 'var(--chart-1)' : '#f43f5e',
        text: `Average pLDDT ${delta > 0 ? 'improved' : 'declined'} ${Math.abs(delta).toFixed(1)} points vs previous ${range}-day window (now ${currPlddt.toFixed(1)}).`,
      });
    }
  }

  // 4. Failure spike (if >25% failed)
  const failRate = totalJobs > 0 ? (statusCounts.failed / totalJobs) * 100 : 0;
  if (failRate >= 25 && statusCounts.failed > 0) {
    out.push({
      icon: '!',
      color: '#f43f5e',
      text: `Failure rate is elevated at ${failRate.toFixed(0)}% (${statusCounts.failed} of ${totalJobs} jobs). Consider reviewing inputs or checkpoint versions.`,
    });
  }

  // 5. Duration trend (slower/faster than previous)
  if (deltaAvgDur !== null && Math.abs(deltaAvgDur) >= 5) {
    out.push({
      icon: deltaAvgDur < 0 ? '↓' : '↑',
      color: deltaAvgDur < 0 ? 'var(--chart-1)' : '#f59e0b',
      text: `Average job duration is ${deltaAvgDur < 0 ? 'down' : 'up'} ${Math.abs(deltaAvgDur).toFixed(1)}% vs the previous period — jobs are getting ${deltaAvgDur < 0 ? 'faster' : 'slower'}.`,
    });
  }

  // 6. Busiest day
  const busiest = [...dayBuckets].sort(
    (a, b) =>
      STATUS_ORDER.reduce((s, k) => s + b.counts[k], 0) -
      STATUS_ORDER.reduce((s, k) => s + a.counts[k], 0),
  );
  if (busiest.length > 0 && busiest[0]) {
    const total = STATUS_ORDER.reduce((s, k) => s + busiest[0].counts[k], 0);
    if (total > 0) {
      out.push({
        icon: '◆',
        color: 'var(--chart-3)',
        text: `Busiest day in range: ${busiest[0].label} with ${total} job${total === 1 ? '' : 's'} started.`,
      });
    }
  }

  return out;
}
