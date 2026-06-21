'use client';

/**
 * Smart Recommendations widget — Task 18-a.
 *
 * Surfaces 0-6 contextual "next action" cards on the Overview view, derived
 * from the user's job history. Each recommendation has a priority, tone,
 * icon, and an action button that navigates to a relevant view via
 * `useAppStore.setActiveView`. Exclusive file — does NOT touch globals.css,
 * store.ts, sidebar.tsx, header.tsx, command-palette.tsx, or
 * shortcuts-overlay.tsx (other agents may be editing those concurrently).
 */

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Clock,
  Lightbulb,
  Sparkles,
  TrendingUp,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { Job, JobStatus, ModelType } from '@/lib/types';
import { useAppStore, type AppView } from '@/lib/store';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Types & static maps
// ---------------------------------------------------------------------------

export type RecommendationTone =
  | 'rose'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'teal';

export interface Recommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  icon: LucideIcon;
  title: string;
  description: string;
  action: { label: string; view: AppView };
  tone: RecommendationTone;
}

/** Tone → tinted utility classes (NO blue/indigo — task constraint). */
const TONE_BADGE: Record<RecommendationTone, string> = {
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20',
  teal: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/20',
};

const TONE_STRIPE: Record<RecommendationTone, string> = {
  rose: 'bg-rose-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  teal: 'bg-teal-500',
};

const PRIORITY_LABEL: Record<Recommendation['priority'], string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const PRIORITY_RANK: Record<Recommendation['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/** Model → designer view + short use-case string (for the "Try {Model}" rule). */
const MODEL_USE_CASES: Record<
  ModelType,
  { name: string; useCase: string; view: AppView }
> = {
  rfd3: { name: 'RFD3', useCase: 'de novo backbone design', view: 'rfd3' },
  rfd3na: { name: 'RFD3NA', useCase: 'nucleic-acid binder design', view: 'rfd3' },
  rf3: { name: 'RF3', useCase: 'structure prediction', view: 'rf3' },
  protein_mpnn: { name: 'ProteinMPNN', useCase: 'fixed-backbone sequence design', view: 'mpnn' },
  ligand_mpnn: { name: 'LigandMPNN', useCase: 'ligand-bound sequence design', view: 'mpnn' },
  soluble_mpnn: { name: 'SolubleMPNN', useCase: 'soluble sequence design', view: 'mpnn' },
};

const MODEL_REGISTRY_ORDER: ModelType[] = [
  'rfd3', 'rfd3na', 'rf3', 'protein_mpnn', 'ligand_mpnn', 'soluble_mpnn',
];

/**
 * Recommendation id → Jobs-view status filter. Smart Recommendations that
 * navigate to the Jobs view also drop a one-shot filter into the store so
 * the Jobs view opens with the relevant subset already visible.
 * - 'failed-cluster' → 'failed'
 * - 'stuck-queued'   → 'queued'
 * - 'long-running'   → 'running'
 * Recommendations whose `action.view` is not 'jobs' are NOT in this map.
 */
const REC_ID_TO_JOB_STATUS: Record<string, JobStatus> = {
  'failed-cluster': 'failed',
  'stuck-queued': 'queued',
  'long-running': 'running',
};

/** RFD3 variants + all three MPNN variants report a pLDDT-family metric. RF3
 *  also reports pLDDT, but the spec scopes the "low confidence" rule to
 *  RFD3/MPNN jobs only. */
const LOW_CONFIDENCE_MODELS: ReadonlySet<ModelType> = new Set<ModelType>([
  'rfd3', 'rfd3na', 'protein_mpnn', 'ligand_mpnn', 'soluble_mpnn',
]);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Parse the first pLDDT-family metric value from a job's result. */
function parsePlddt(job: Job): number | null {
  const metrics = job?.result?.metrics;
  if (!metrics || !Array.isArray(metrics)) return null;
  for (const m of metrics) {
    if (!m || typeof m.label !== 'string') continue;
    if (m.label.toLowerCase().includes('plddt')) {
      const v = parseFloat(m.value);
      if (!Number.isNaN(v)) return v;
    }
  }
  return null;
}

/** Age in ms from `now` to the given ISO timestamp (Infinity if invalid/missing). */
function tsAgeMs(iso: string | null | undefined, now: number): number {
  if (!iso) return Infinity;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return Infinity;
  return now - t;
}

/**
 * Read the Pipeline Builder's saved-index from localStorage. Returns true when
 * the user has at least one named pipeline. On SSR (no `window`) we return
 * `true` so the rule is suppressed — the rule only fires when jobs are
 * already loaded (client-only) so this never causes a hydration mismatch.
 */
function hasSavedPipelines(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem('foundry:pipelines:index');
    if (!raw) return false;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.length > 0;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Recommendation engine — pure function, exported for unit testing.
// ---------------------------------------------------------------------------

export function analyzeJobs(jobs: Job[]): Recommendation[] {
  const recs: Recommendation[] = [];
  const now = Date.now();

  // Rule 7 — New user (0 total jobs). Fires alone.
  if (jobs.length === 0) {
    recs.push({
      id: 'new-user',
      priority: 'high',
      icon: Sparkles,
      title: 'Start your first design',
      description:
        "Welcome to Foundry! Begin by designing a de novo protein backbone with RFD3 — it's the fastest path to your first structure.",
      action: { label: 'Open RFD3 designer', view: 'rfd3' },
      tone: 'emerald',
    });
    return recs;
  }

  // Rule 1 — Failed jobs cluster (≥3 failed in last 24h).
  const failed24h = jobs.filter(
    (j) => j.status === 'failed' && tsAgeMs(j.createdAt, now) <= DAY_MS,
  );
  if (failed24h.length >= 3) {
    recs.push({
      id: 'failed-cluster',
      priority: 'high',
      icon: AlertTriangle,
      title: `Review ${failed24h.length} failed jobs`,
      description: `${failed24h.length} jobs failed in the last 24 hours. Inspect logs and re-run with adjusted inputs.`,
      action: { label: 'Review failed jobs', view: 'jobs' },
      tone: 'rose',
    });
  }

  // Rule 2 — Stuck queued jobs (queued >30 min, no progress).
  const stuckQueued = jobs.filter(
    (j) => j.status === 'queued' && tsAgeMs(j.createdAt, now) > 30 * MINUTE_MS,
  );
  if (stuckQueued.length > 0) {
    const p = stuckQueued.length > 1;
    recs.push({
      id: 'stuck-queued',
      priority: 'high',
      icon: Clock,
      title: `${stuckQueued.length} job${p ? 's' : ''} queued waiting`,
      description:
        'Queued for over 30 minutes. Checkpoints may be missing or GPU resources are busy — inspect the queue.',
      action: { label: 'View queue', view: 'jobs' },
      tone: 'amber',
    });
  }

  // Rule 9 — Long-running jobs (running >10 min).
  const longRunning = jobs.filter(
    (j) =>
      j.status === 'running' &&
      tsAgeMs(j.startedAt ?? j.createdAt, now) > 10 * MINUTE_MS,
  );
  if (longRunning.length > 0) {
    const p = longRunning.length > 1;
    recs.push({
      id: 'long-running',
      priority: 'medium',
      icon: Clock,
      title: 'Long-running job in progress',
      description: `${longRunning.length} job${p ? 's are' : ' is'} still running after 10+ minutes. Check progress or consider cancelling.`,
      action: { label: 'View running jobs', view: 'jobs' },
      tone: 'amber',
    });
  }

  // Rule 3 — Low confidence designs (completed RFD3/MPNN, pLDDT < 70).
  const lowConf = jobs.filter(
    (j) =>
      j.status === 'completed' &&
      LOW_CONFIDENCE_MODELS.has(j.modelType) &&
      (parsePlddt(j) ?? 101) < 70,
  );
  if (lowConf.length > 0) {
    const p = lowConf.length > 1;
    recs.push({
      id: 'low-confidence',
      priority: 'medium',
      icon: Lightbulb,
      title: `${lowConf.length} design${p ? 's' : ''} with low confidence`,
      description: `${lowConf.length} completed design${p ? 's have' : ' has'} pLDDT below 70. Compare alternatives or refine your inputs.`,
      action: { label: 'Compare designs', view: 'compare' },
      tone: 'sky',
    });
  }

  // Rule 4 — High-confidence success (≥2 completed with pLDDT > 85).
  const highConf = jobs.filter(
    (j) => j.status === 'completed' && (parsePlddt(j) ?? -1) > 85,
  );
  if (highConf.length >= 2) {
    recs.push({
      id: 'high-confidence',
      priority: 'low',
      icon: TrendingUp,
      title: 'Strong designs to compare',
      description: `${highConf.length} completed jobs have pLDDT above 85. Compare them side-by-side to pick the best candidate.`,
      action: { label: 'Compare top designs', view: 'compare' },
      tone: 'emerald',
    });
  }

  // Rule 6 — No recent activity (0 jobs in last 48h AND ≥3 total).
  const recent48 = jobs.filter((j) => tsAgeMs(j.createdAt, now) <= 2 * DAY_MS);
  if (recent48.length === 0 && jobs.length >= 3) {
    recs.push({
      id: 'no-recent-activity',
      priority: 'medium',
      icon: Activity,
      title: 'Resume your design work',
      description:
        'No jobs in the last 48 hours. Browse the templates gallery to pick up where you left off.',
      action: { label: 'Browse templates', view: 'templates' },
      tone: 'teal',
    });
  }

  // Rule 5 — Model not used recently (≥1 model not used in 7d while others were).
  const lastUsedByModel = new Map<ModelType, number>();
  for (const j of jobs) {
    const ts = new Date(j.createdAt).getTime();
    if (Number.isNaN(ts)) continue;
    const cur = lastUsedByModel.get(j.modelType);
    if (cur === undefined || ts > cur) lastUsedByModel.set(j.modelType, ts);
  }
  const sevenDays = 7 * DAY_MS;
  const hasRecentRun = Array.from(lastUsedByModel.values()).some(
    (ts) => now - ts <= sevenDays,
  );
  if (hasRecentRun) {
    const unusedModels = MODEL_REGISTRY_ORDER.filter((mt) => {
      const ts = lastUsedByModel.get(mt);
      if (ts === undefined) return true; // never used
      return now - ts > sevenDays;
    });
    if (unusedModels.length > 0) {
      const mt = unusedModels[0];
      const info = MODEL_USE_CASES[mt];
      recs.push({
        id: `try-model-${mt}`,
        priority: 'low',
        icon: Lightbulb,
        title: `Try ${info.name} for ${info.useCase}`,
        description: `You haven't run ${info.name} in over a week. It excels at ${info.useCase} and may complement your current workflow.`,
        action: { label: `Open ${info.name}`, view: info.view },
        tone: 'violet',
      });
    }
  }

  // Rule 8 — Compare candidates (≥2 completed of same model type).
  // Fires once per qualifying model type; the global 6-card cap below keeps
  // the row manageable.
  const completedByModel = new Map<ModelType, number>();
  for (const j of jobs) {
    if (j.status !== 'completed') continue;
    completedByModel.set(j.modelType, (completedByModel.get(j.modelType) ?? 0) + 1);
  }
  const sortedGroups = Array.from(completedByModel.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);
  for (const [mt, count] of sortedGroups) {
    const info = MODEL_USE_CASES[mt];
    const p = count > 1;
    recs.push({
      id: `compare-${mt}`,
      priority: 'low',
      icon: TrendingUp,
      title: `Compare your ${info.name} designs`,
      description: `You have ${count} completed ${info.name} job${p ? 's' : ''}. Compare metrics side-by-side to identify the strongest candidate.`,
      action: { label: `Compare ${info.name}`, view: 'compare' },
      tone: 'violet',
    });
  }

  // Rule 10 — Pipeline opportunity (≥1 RFD3 + ≥1 MPNN + ≥1 RF3 completed, no pipeline saved).
  const completedTypes = new Set(
    jobs.filter((j) => j.status === 'completed').map((j) => j.modelType),
  );
  const hasRfd3 = completedTypes.has('rfd3') || completedTypes.has('rfd3na');
  const hasMpnn =
    completedTypes.has('protein_mpnn') ||
    completedTypes.has('ligand_mpnn') ||
    completedTypes.has('soluble_mpnn');
  const hasRf3 = completedTypes.has('rf3');
  if (hasRfd3 && hasMpnn && hasRf3 && !hasSavedPipelines()) {
    recs.push({
      id: 'pipeline-opportunity',
      priority: 'low',
      icon: Workflow,
      title: 'Build a pipeline from your jobs',
      description:
        "You've completed RFD3, MPNN, and RF3 jobs. Chain them into a reusable pipeline to automate future runs.",
      action: { label: 'Open Pipeline Builder', view: 'pipeline' },
      tone: 'teal',
    });
  }

  // Sort by priority (high → medium → low). Stable for ties so the insertion
  // order above is preserved within a priority bucket.
  recs.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  return recs.slice(0, 6);
}

// ---------------------------------------------------------------------------
// UI — SmartRecommendations
// ---------------------------------------------------------------------------

/**
 * Smart Recommendations widget. Renders a section title with a Sparkles icon,
 * then either a muted empty-state card ("you're all caught up!") or a
 * horizontally-scrollable row of recommendation cards. Staggered Framer Motion
 * entrance respects `prefers-reduced-motion` via `useReducedMotion`.
 *
 * The body is gated on a `mounted` flag so SSR + first client render produce
 * identical output (no hydration mismatch from `Date.now()` / `localStorage`).
 */
export function SmartRecommendations({ jobs }: { jobs: Job[] }) {
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setJobsStatusFilter = useAppStore((s) => s.setJobsStatusFilter);
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  const recommendations = React.useMemo(
    () => (mounted ? analyzeJobs(jobs) : []),
    [jobs, mounted],
  );

  return (
    <section aria-label="Smart Recommendations" className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-shimmer-18r flex items-center gap-1.5 text-base font-semibold tracking-tight">
            <span className="hero-spotlight-18r icon-badge-20r inline-flex h-6 w-6 rounded-md bg-primary/10 text-primary">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            Smart Recommendations
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Suggested next steps based on your activity.
          </p>
        </div>
      </div>

      {!mounted ? null : recommendations.length === 0 ? (
        <Card className="border-dashed bg-card/50">
          <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>No recommendations right now — you&apos;re all caught up!</span>
          </CardContent>
        </Card>
      ) : (
        <div
          className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin-16e"
          role="list"
        >
          {recommendations.map((rec, idx) => {
            const Icon = rec.icon;
            const toneBadge = TONE_BADGE[rec.tone];
            const toneStripe = TONE_STRIPE[rec.tone];
            return (
              <motion.div
                key={rec.id}
                role="listitem"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { delay: idx * 0.08, duration: 0.3 }
                }
                className="min-w-[280px] max-w-[320px]"
              >
                <Card className={cn(
                  'stat-card-23r hover-tilt-23r hover-glow-24r hover-ripple-18r elevated-button-18r card-hover-lift hover-lift-card-19r relative h-full overflow-hidden py-0',
                  rec.priority === 'high' && 'toast-accent-20r',
                )}>
                  {/* Left-edge accent stripe — 4px wide, full height. */}
                  <div
                    aria-hidden
                    className={cn('absolute left-0 top-0 h-full w-1', toneStripe)}
                  />
                  <CardContent className="space-y-3 p-4 pl-5">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-full border',
                          toneBadge,
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] uppercase tracking-wide',
                          toneBadge,
                          // Task 19-d — glow the "High" priority badge only,
                          // so urgent recommendations visually pop.
                          rec.priority === 'high' && 'badge-glow-19r',
                        )}
                      >
                        {PRIORITY_LABEL[rec.priority]}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold leading-snug">
                        {rec.title}
                      </h3>
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {rec.description}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-end pr-1.5"
                      onClick={() => {
                        // One-shot cross-view filter hand-off: when navigating
                        // to the Jobs view from a relevant recommendation, drop
                        // a status filter into the store. The Jobs view picks
                        // it up on mount and immediately clears it. Non-jobs
                        // destinations leave the filter untouched.
                        if (
                          rec.action.view === 'jobs' &&
                          REC_ID_TO_JOB_STATUS[rec.id]
                        ) {
                          setJobsStatusFilter(REC_ID_TO_JOB_STATUS[rec.id]);
                        }
                        setActiveView(rec.action.view);
                      }}
                    >
                      {rec.action.label}
                      <ArrowRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default SmartRecommendations;
