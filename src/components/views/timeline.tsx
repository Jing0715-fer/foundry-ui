'use client';

import * as React from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Clock,
  Filter,
  Hourglass,
  ListChecks,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Timer,
  XCircle,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { Job, JobStatus, ModelType } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/ui';
import { cn } from '@/lib/utils';

// ---------- Constants & metadata ----------

interface StatusMeta {
  label: string;
  /** solid hex color */
  color: string;
  /** lighter hex (gradient top) */
  soft: string;
  /** tailwind dot class for filter chip / legend */
  dotClass: string;
  icon: LucideIcon;
}

const STATUS_META: Record<JobStatus, StatusMeta> = {
  completed: {
    label: 'Completed',
    color: '#10b981',
    soft: '#34d399',
    dotClass: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  failed: {
    label: 'Failed',
    color: '#f43f5e',
    soft: '#fb7185',
    dotClass: 'bg-rose-500',
    icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    color: '#f59e0b',
    soft: '#fbbf24',
    dotClass: 'bg-amber-500',
    icon: PauseCircle,
  },
  running: {
    label: 'Running',
    color: '#0ea5e9',
    soft: '#38bdf8',
    dotClass: 'bg-sky-500',
    icon: PlayCircle,
  },
  queued: {
    label: 'Queued',
    color: '#94a3b8',
    soft: '#cbd5e1',
    dotClass: 'bg-slate-400',
    icon: Hourglass,
  },
};

const STATUS_ORDER: JobStatus[] = [
  'completed',
  'failed',
  'cancelled',
  'running',
  'queued',
];

interface ModelOption {
  label: string;
  value: ModelType;
}

const MODEL_OPTIONS: ModelOption[] = [
  { label: 'RFD3', value: 'rfd3' },
  { label: 'RFD3NA', value: 'rfd3na' },
  { label: 'RF3', value: 'rf3' },
  { label: 'ProteinMPNN', value: 'protein_mpnn' },
  { label: 'LigandMPNN', value: 'ligand_mpnn' },
  { label: 'SolubleMPNN', value: 'soluble_mpnn' },
];

type TimeRange = 'today' | '7d' | 'all';

const TIME_RANGES: { value: TimeRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: 'all', label: 'All time' },
];

// ---------- Time / duration helpers ----------

function getJobStart(job: Job): number {
  return new Date(job.startedAt ?? job.createdAt).getTime();
}

function getJobEnd(job: Job, now: number): number {
  if (job.completedAt) return new Date(job.completedAt).getTime();
  if (job.startedAt && job.status === 'running') return now;
  if (job.startedAt && job.result?.durationSec) {
    return new Date(job.startedAt).getTime() + job.result.durationSec * 1000;
  }
  if (job.startedAt) return new Date(job.startedAt).getTime() + 1000;
  return new Date(job.createdAt).getTime() + 1000;
}

function getJobDuration(job: Job, now: number): number {
  if (job.result?.durationSec) return job.result.durationSec;
  const start = getJobStart(job);
  const end = getJobEnd(job, now);
  return Math.max(1, (end - start) / 1000);
}

function fmtDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0s';
  if (sec < 60) return `${sec.toFixed(1)}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${Math.floor(sec % 60)}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

function fmtTotalDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0s';
  if (sec < 60) return `${sec.toFixed(0)}s`;
  if (sec < 3600) return `${(sec / 60).toFixed(1)}m`;
  return `${(sec / 3600).toFixed(1)}h`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function fmtAxisTime(t: number, range: TimeRange): string {
  const d = new Date(t);
  if (range === 'today') {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// ---------- Sub-components ----------

interface FilterChipProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  dot?: string;
}

function FilterChip({ active, onClick, children, dot }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'focus-ring-soft-24r inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
          : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dot)} />}
      {children}
    </button>
  );
}

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  iconClass: string;
}

function StatCard({ label, value, hint, icon: Icon, iconClass }: StatCardProps) {
  return (
    <div className="card-hover-lift hover-glow-24r rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="kpi-number-16e mt-1 text-2xl font-semibold tabular-nums">{value}</div>
          {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
        </div>
        <div className={cn('flex h-9 w-9 items-center justify-center rounded-full', iconClass)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

// Small inline-SVG glyph (12×12) for status icons on Gantt bars.
function StatusGlyph({ status, x, y }: { status: JobStatus; x: number; y: number }) {
  const stroke = { stroke: 'white', strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (status) {
    case 'completed':
      return <path d={`M${x + 2.5},${y + 6} L${x + 5},${y + 8.5} L${x + 9.5},${y + 3}`} {...stroke} />;
    case 'failed':
      return <path d={`M${x + 3},${y + 3} L${x + 9},${y + 9} M${x + 9},${y + 3} L${x + 3},${y + 9}`} {...stroke} />;
    case 'cancelled':
      return <line x1={x + 3} y1={y + 6} x2={x + 9} y2={y + 6} {...stroke} />;
    case 'running':
      return <polygon points={`${x + 3.5},${y + 3} ${x + 9},${y + 6} ${x + 3.5},${y + 9}`} fill="white" />;
    case 'queued':
      return <circle cx={x + 6} cy={y + 6} r={3} {...stroke} />;
    default:
      return null;
  }
}

// ---------- Gantt chart ----------

interface GanttChartProps {
  jobs: Job[];
  range: TimeRange;
  onSelect: (jobId: string) => void;
}

function GanttChart({ jobs, range, onSelect }: GanttChartProps) {
  const [hoverJob, setHoverJob] = React.useState<Job | null>(null);
  const [mouse, setMouse] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(900);
  const now = React.useMemo(() => Date.now(), []);

  React.useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const w = Math.max(640, e.contentRect.width);
        setWidth(w);
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const { rangeStart, rangeEnd } = React.useMemo(() => {
    const today = startOfDay(new Date());
    if (range === 'today') {
      return { rangeStart: today.getTime(), rangeEnd: today.getTime() + 24 * 3600 * 1000 };
    }
    if (range === '7d') {
      const end = now;
      const start = end - 7 * 24 * 3600 * 1000;
      return { rangeStart: start, rangeEnd: end };
    }
    if (jobs.length === 0) {
      const end = now;
      return { rangeStart: end - 24 * 3600 * 1000, rangeEnd: end };
    }
    let min = Infinity;
    let max = -Infinity;
    for (const j of jobs) {
      const s = getJobStart(j);
      const e = getJobEnd(j, now);
      if (s < min) min = s;
      if (e > max) max = e;
    }
    const span = Math.max(60_000, max - min);
    return { rangeStart: min - span * 0.02, rangeEnd: max + span * 0.02 };
  }, [jobs, range, now]);

  const duration = Math.max(1, rangeEnd - rangeStart);
  const PAD_L = 8;
  const PAD_R = 12;
  const PAD_T = 28;
  const ROW_H = 30;
  const BAR_H = 22;
  const innerW = width - PAD_L - PAD_R;

  const sortedJobs = React.useMemo(
    () => [...jobs].sort((a, b) => getJobStart(a) - getJobStart(b)),
    [jobs],
  );
  const height = PAD_T + sortedJobs.length * ROW_H + 12;

  const ticks = React.useMemo(() => {
    const count = range === 'today' ? 8 : range === '7d' ? 7 : 6;
    const arr: { t: number; label: string }[] = [];
    for (let i = 0; i <= count; i++) {
      const t = rangeStart + (duration * i) / count;
      arr.push({ t, label: fmtAxisTime(t, range) });
    }
    return arr;
  }, [rangeStart, duration, range]);

  const xFor = (t: number) => PAD_L + ((t - rangeStart) / duration) * innerW;

  return (
    <div ref={containerRef} className="relative">
      <div className="grid-pattern-16e scrollbar-thin-16e overflow-x-auto rounded-md">
        <svg
          width={width}
          height={height}
          className="block text-foreground"
          style={{ minWidth: 640 }}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setMouse({ x: e.clientX - rect.left, y: e.clientY - rect.top });
          }}
          onMouseLeave={() => setHoverJob(null)}
        >
          <defs>
            {STATUS_ORDER.map((s) => {
              const m = STATUS_META[s];
              return (
                <linearGradient key={s} id={`gantt-grad-${s}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={m.soft} />
                  <stop offset="100%" stopColor={m.color} />
                </linearGradient>
              );
            })}
          </defs>

          {/* Axis ticks + gridlines */}
          {ticks.map((tk, i) => {
            const x = xFor(tk.t);
            return (
              <g key={`tick-${i}`}>
                <line
                  x1={x}
                  y1={PAD_T - 10}
                  x2={x}
                  y2={height - 4}
                  stroke="currentColor"
                  strokeOpacity={0.08}
                  strokeDasharray="2 4"
                />
                <text
                  x={x}
                  y={PAD_T - 14}
                  textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
                  className="fill-muted-foreground"
                  fontSize={10}
                >
                  {tk.label}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {sortedJobs.map((job, idx) => {
            const s = getJobStart(job);
            const e = getJobEnd(job, now);
            const x1 = xFor(s);
            const x2 = xFor(e);
            const w = Math.max(3, x2 - x1);
            const y = PAD_T + idx * ROW_H + (ROW_H - BAR_H) / 2;
            const m = STATUS_META[job.status];
            const isHover = hoverJob?.id === job.id;
            const titleMaxChars = Math.max(0, Math.floor((w - 28) / 6));
            return (
              <g
                key={job.id}
                className="animate-gantt-slide"
                style={{
                  animationDelay: `${Math.min(idx * 0.025, 0.6)}s`,
                  cursor: 'pointer',
                }}
                onMouseEnter={() => setHoverJob(job)}
                onClick={() => onSelect(job.id)}
              >
                {/* Row stripe */}
                <rect
                  x={0}
                  y={PAD_T + idx * ROW_H}
                  width={width}
                  height={ROW_H}
                  fill="currentColor"
                  fillOpacity={idx % 2 === 0 ? 0 : 0.025}
                />
                {/* Bar */}
                <rect
                  x={x1}
                  y={y}
                  width={w}
                  height={BAR_H}
                  rx={5}
                  fill={`url(#gantt-grad-${job.status})`}
                  stroke={m.color}
                  strokeOpacity={isHover ? 0.95 : 0.4}
                  strokeWidth={isHover ? 1.5 : 0.75}
                  style={{
                    filter: isHover ? `drop-shadow(0 2px 6px ${m.color}66)` : 'none',
                    transition: 'stroke-opacity 0.15s, filter 0.15s',
                  }}
                />
                {/* Status glyph at left */}
                {w >= 22 && <StatusGlyph status={job.status} x={x1 + 3} y={y + (BAR_H - 12) / 2} />}
                {/* Title text if room */}
                {w >= 80 && titleMaxChars > 0 && (
                  <text
                    x={x1 + 22}
                    y={y + BAR_H / 2 + 3.5}
                    fontSize={10}
                    className="fill-white font-medium"
                    style={{ pointerEvents: 'none' }}
                  >
                    {job.title.slice(0, titleMaxChars)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover tooltip */}
      {hoverJob && (
        <div
          className="tooltip-card-16e pointer-events-none absolute z-20 max-w-xs"
          style={{
            left: Math.min(mouse.x + 14, width - 260),
            top: Math.max(4, mouse.y - 70),
          }}
        >
          <div className="truncate font-medium">{hoverJob.title}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge
              variant="outline"
              className="text-[10px]"
              style={{ borderColor: STATUS_META[hoverJob.status].color, color: STATUS_META[hoverJob.status].color }}
            >
              {STATUS_META[hoverJob.status].label}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {MODEL_OPTIONS.find((mm) => mm.value === hoverJob.modelType)?.label ?? hoverJob.modelType}
            </Badge>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span className="stat-pill-21r font-mono">{fmtDuration(getJobDuration(hoverJob, now))}</span>
            <span>·</span>
            <span>{new Date(getJobStart(hoverJob)).toLocaleString()}</span>
          </div>
          <div className="mt-1.5 text-[10px] text-muted-foreground">Click to open in Jobs view</div>
        </div>
      )}
    </div>
  );
}

// ---------- Heatmap ----------

interface HeatmapProps {
  jobs: Job[];
  range: TimeRange;
}

interface HeatCell {
  key: string;
  label: string;
  count: number;
}

function colorFor(count: number): string {
  if (count === 0) return 'color-mix(in oklch, var(--muted-foreground) 18%, transparent)';
  if (count <= 2) return 'color-mix(in oklch, var(--primary) 35%, transparent)';
  if (count <= 5) return 'color-mix(in oklch, var(--primary) 60%, transparent)';
  return 'var(--primary)';
}

function Heatmap({ jobs, range }: HeatmapProps) {
  const [hover, setHover] = React.useState<{ label: string; count: number; x: number; y: number } | null>(null);

  const cells = React.useMemo<HeatCell[]>(() => {
    if (range === 'today') {
      const counts = new Array(24).fill(0);
      for (const j of jobs) {
        const h = new Date(getJobStart(j)).getHours();
        counts[h] = (counts[h] ?? 0) + 1;
      }
      return counts.map((count, h) => ({
        key: `h-${h}`,
        label: `${String(h).padStart(2, '0')}:00`,
        count: count as number,
      }));
    }

    // daily counts for 7d / all
    const dayCounts = new Map<string, number>();
    const dayLabels = new Map<string, string>();
    for (const j of jobs) {
      const t = getJobStart(j);
      const key = dayKey(t);
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
      const d = new Date(t);
      dayLabels.set(key, d.toLocaleDateString([], { month: 'short', day: 'numeric' }));
    }

    if (range === '7d') {
      const out: HeatCell[] = [];
      const end = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
        const key = dayKey(d.getTime());
        out.push({
          key,
          label: dayLabels.get(key) ?? d.toLocaleDateString([], { month: 'short', day: 'numeric' }),
          count: dayCounts.get(key) ?? 0,
        });
      }
      return out;
    }

    // all time — last 119 days (17 weeks) for the GitHub-style grid
    const out: HeatCell[] = [];
    const end = new Date();
    const totalDays = 119;
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      const key = dayKey(d.getTime());
      out.push({
        key,
        label: dayLabels.get(key) ?? d.toLocaleDateString([], { month: 'short', day: 'numeric' }),
        count: dayCounts.get(key) ?? 0,
      });
    }
    return out;
  }, [jobs, range]);

  const maxCount = React.useMemo(
    () => Math.max(1, ...cells.map((c) => c.count)),
    [cells],
  );
  void maxCount; // reserved for future density scaling

  const CELL = 14;
  const GAP = 3;

  // Single-row heatmap (today / 7d)
  if (range === 'today' || range === '7d') {
    const totalW = cells.length * (CELL + GAP) - GAP;
    return (
      <div className="relative">
        <svg width={totalW + 40} height={CELL + 28} className="block text-foreground">
          {cells.map((c, i) => {
            const x = 40 + i * (CELL + GAP);
            const y = 8;
            const showLabel = range === '7d' || i % 3 === 0;
            return (
              <g
                key={c.key}
                onMouseEnter={() => setHover({ label: c.label, count: c.count, x: x + CELL / 2, y: y })}
                onMouseLeave={() => setHover(null)}
              >
                <rect
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={2}
                  className="rounded-sm"
                  fill={colorFor(c.count)}
                  stroke="currentColor"
                  strokeOpacity={0.06}
                />
                {showLabel && (
                  <text
                    x={x + CELL / 2}
                    y={y + CELL + 12}
                    textAnchor="middle"
                    fontSize={9}
                    className="fill-muted-foreground"
                  >
                    {range === 'today' ? c.label.split(':')[0] : c.label.split(' ')[1] ?? c.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute z-10 rounded-md border bg-popover px-2 py-1 text-[11px] shadow-md"
            style={{ left: hover.x - 40, top: hover.y - 32 }}
          >
            <span className="font-medium">{hover.label}</span> · {hover.count} {hover.count === 1 ? 'job' : 'jobs'}
          </div>
        )}
      </div>
    );
  }

  // GitHub-style weekly grid (7 rows × N weeks)
  const totalCells = cells.length;
  const today = new Date();
  const endWeekday = today.getDay(); // 0 = Sun
  const totalWeeks = Math.ceil((totalCells + endWeekday) / 7);

  interface GridCell { cell: HeatCell | null; col: number; row: number; }
  const grid: GridCell[] = [];
  for (let col = 0; col < totalWeeks; col++) {
    for (let row = 0; row < 7; row++) {
      const daysAgo = (totalWeeks - 1 - col) * 7 + (endWeekday - row);
      if (daysAgo < 0 || daysAgo >= totalCells) {
        grid.push({ cell: null, col, row });
      } else {
        const cell = cells[totalCells - 1 - daysAgo];
        grid.push({ cell: cell ?? null, col, row });
      }
    }
  }

  const totalW = totalWeeks * (CELL + GAP) - GAP;
  const totalH = 7 * (CELL + GAP) - GAP;
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="relative overflow-x-auto">
      <svg width={totalW + 40} height={totalH + 8} className="block text-foreground" style={{ minWidth: 480 }}>
        {weekdays.map((wd, i) => (
          <text
            key={wd}
            x={0}
            y={i * (CELL + GAP) + CELL - 3}
            fontSize={9}
            className="fill-muted-foreground"
          >
            {i % 2 === 0 ? wd : ''}
          </text>
        ))}
        {grid.map(({ cell, col, row }) => {
          const x = 40 + col * (CELL + GAP);
          const y = row * (CELL + GAP);
          if (!cell) {
            return (
              <rect
                key={`empty-${col}-${row}`}
                x={x}
                y={y}
                width={CELL}
                height={CELL}
                rx={2}
                fill="transparent"
              />
            );
          }
          return (
            <g
              key={`cell-${col}-${row}`}
              onMouseEnter={() => setHover({ label: cell.label, count: cell.count, x: x + CELL / 2 + 40, y })}
              onMouseLeave={() => setHover(null)}
            >
              <rect
                x={x}
                y={y}
                width={CELL}
                height={CELL}
                rx={2}
                className="rounded-sm"
                fill={colorFor(cell.count)}
                stroke="currentColor"
                strokeOpacity={0.06}
              />
            </g>
          );
        })}
      </svg>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-md border bg-popover px-2 py-1 text-[11px] shadow-md"
          style={{ left: hover.x, top: hover.y - 32 }}
        >
          <span className="font-medium">{hover.label}</span> · {hover.count} {hover.count === 1 ? 'job' : 'jobs'}
        </div>
      )}
    </div>
  );
}

// ---------- Main view ----------

export function TimelineView() {
  const jobsQ = useJobs();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);

  const allJobs = jobsQ.data ?? [];

  const [statusFilter, setStatusFilter] = React.useState<Set<JobStatus>>(new Set());
  const [modelFilter, setModelFilter] = React.useState<Set<ModelType>>(new Set());
  const [range, setRange] = React.useState<TimeRange>('7d');

  function toggle<T>(set: Set<T>, value: T): Set<T> {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  }

  function resetFilters() {
    setStatusFilter(new Set());
    setModelFilter(new Set());
    setRange('7d');
  }

  const filteredByStatusModel = React.useMemo(() => {
    return allJobs.filter((j) => {
      if (statusFilter.size > 0 && !statusFilter.has(j.status)) return false;
      if (modelFilter.size > 0 && !modelFilter.has(j.modelType)) return false;
      return true;
    });
  }, [allJobs, statusFilter, modelFilter]);

  const filtered = React.useMemo(() => {
    if (range === 'today') {
      const today = startOfDay(new Date()).getTime();
      const tomorrow = today + 24 * 3600 * 1000;
      return filteredByStatusModel.filter((j) => {
        const s = getJobStart(j);
        return s >= today && s < tomorrow;
      });
    }
    if (range === '7d') {
      const now = Date.now();
      const start = now - 7 * 24 * 3600 * 1000;
      return filteredByStatusModel.filter((j) => getJobStart(j) >= start);
    }
    return filteredByStatusModel;
  }, [filteredByStatusModel, range]);

  const stats = React.useMemo(() => {
    const now = Date.now();
    const total = filtered.length;
    let totalSec = 0;
    const hourCounts = new Array(24).fill(0);
    for (const j of filtered) {
      totalSec += getJobDuration(j, now);
      const h = new Date(getJobStart(j)).getHours();
      hourCounts[h] = (hourCounts[h] ?? 0) + 1;
    }
    const avgSec = total > 0 ? totalSec / total : 0;
    let busiestHour = -1;
    let busiestCount = 0;
    for (let h = 0; h < 24; h++) {
      if ((hourCounts[h] ?? 0) > busiestCount) {
        busiestCount = hourCounts[h] ?? 0;
        busiestHour = h;
      }
    }
    return { total, totalSec, avgSec, busiestHour, busiestCount };
  }, [filtered]);

  function handleSelect(jobId: string) {
    setPendingJobId(jobId);
    setActiveView('jobs');
  }

  const filtersDirty =
    statusFilter.size > 0 || modelFilter.size > 0 || range !== '7d';

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="view-hero-21r flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Activity Timeline</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Gantt-style visualization of all jobs, plus a calendar heatmap of activity.
          </p>
        </div>
        <Badge variant="outline" className="gap-1.5">
          <CalendarRange className="h-3.5 w-3.5" />
          {filtered.length} of {allJobs.length} jobs
        </Badge>
      </div>

      {/* Stat cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 stagger-children">
        <StatCard
          label="Total jobs"
          value={stats.total}
          hint={`${allJobs.length} in workspace`}
          icon={ListChecks}
          iconClass="bg-primary/10 text-primary"
        />
        <StatCard
          label="Total compute time"
          value={fmtTotalDuration(stats.totalSec)}
          hint="sum of durations"
          icon={Timer}
          iconClass="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        />
        <StatCard
          label="Avg duration"
          value={fmtDuration(stats.avgSec)}
          hint="per job"
          icon={Clock}
          iconClass="bg-sky-500/10 text-sky-600 dark:text-sky-400"
        />
        <StatCard
          label="Busiest hour"
          value={stats.busiestHour >= 0 ? `${String(stats.busiestHour).padStart(2, '0')}:00` : '—'}
          hint={stats.busiestCount > 0 ? `${stats.busiestCount} jobs started` : 'no jobs in range'}
          icon={Zap}
          iconClass="bg-amber-500/10 text-amber-600 dark:text-amber-400"
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
            Filters
          </div>

          {/* Status */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-14 text-[11px] text-muted-foreground">Status</span>
            <FilterChip
              active={statusFilter.size === 0}
              onClick={() => setStatusFilter(new Set())}
            >
              All
            </FilterChip>
            {STATUS_ORDER.map((s) => {
              const m = STATUS_META[s];
              const active = statusFilter.has(s);
              return (
                <FilterChip
                  key={s}
                  active={active}
                  onClick={() => setStatusFilter((prev) => toggle(prev, s))}
                  dot={active ? 'bg-white' : m.dotClass}
                >
                  {m.label}
                </FilterChip>
              );
            })}
          </div>

          {/* Model */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-14 text-[11px] text-muted-foreground">Model</span>
            <FilterChip
              active={modelFilter.size === 0}
              onClick={() => setModelFilter(new Set())}
            >
              All
            </FilterChip>
            {MODEL_OPTIONS.map((m) => (
              <FilterChip
                key={m.value}
                active={modelFilter.has(m.value)}
                onClick={() => setModelFilter((prev) => toggle(prev, m.value))}
              >
                {m.label}
              </FilterChip>
            ))}
          </div>

          {/* Time range */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-14 text-[11px] text-muted-foreground">Range</span>
            {TIME_RANGES.map((tr) => (
              <FilterChip
                key={tr.value}
                active={range === tr.value}
                onClick={() => setRange(tr.value)}
              >
                {tr.label}
              </FilterChip>
            ))}
            {filtersDirty && (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 gap-1 text-xs text-muted-foreground"
                onClick={resetFilters}
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Body: Gantt + Heatmap, or empty state */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No jobs match your filters"
          description="Try adjusting the status, model, or time range filters to see more jobs on the timeline."
          action={
            <Button size="sm" variant="outline" onClick={resetFilters}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Gantt */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm">Gantt timeline</CardTitle>
                  <CardDescription className="text-[11px]">
                    Each bar = one job, positioned by start time, width = duration. Click to open in Jobs view.
                  </CardDescription>
                </div>
                {/* Legend */}
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                  {STATUS_ORDER.map((s) => {
                    const m = STATUS_META[s];
                    return (
                      <span key={s} className="flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-sm"
                          style={{ backgroundColor: m.color }}
                        />
                        {m.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <GanttChart jobs={filtered} range={range} onSelect={handleSelect} />
            </CardContent>
          </Card>

          <hr className="section-divider-21r" aria-hidden="true" />

          {/* Heatmap */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm">Activity heatmap</CardTitle>
                  <CardDescription className="text-[11px]">
                    {range === 'today'
                      ? 'Job starts per hour, today.'
                      : range === '7d'
                        ? 'Job starts per day, last 7 days.'
                        : 'Job starts per day, last 17 weeks.'}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  Less
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: 'color-mix(in oklch, var(--muted-foreground) 18%, transparent)' }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: 'color-mix(in oklch, var(--primary) 35%, transparent)' }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: 'color-mix(in oklch, var(--primary) 60%, transparent)' }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: 'var(--primary)' }}
                  />
                  More
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Heatmap jobs={filtered} range={range} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
