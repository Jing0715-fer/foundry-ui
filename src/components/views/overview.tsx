'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Atom,
  Beaker,
  Boxes,
  CheckCircle2,
  Clock,
  Dna,
  Download,
  FlaskConical,
  LayoutTemplate,
  ListChecks,
  PlayCircle,
  Sparkles,
  Star,
  Workflow,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAppStore, type AppView, type PendingTemplate } from '@/lib/store';
import { useJobs, useCheckpoints } from '@/components/shared/hooks';
import {
  MODELS,
  type JobTemplate,
} from '@/lib/foundry-data';
import { usePreferences } from '@/hooks/use-preferences';
import type { DefaultModel } from '@/lib/preferences';
import {
  useFavoriteTemplates,
  useRecentTemplates,
} from '@/hooks/use-template-usage';
import type { ModelType } from '@/lib/types';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  ModelIcon,
  ModelTypeBadge,
  Stat,
  StatusBadge,
  SectionTitle,
  CategoryBadge,
  EmptyState,
} from '@/components/shared/ui';
import { SmartRecommendations } from '@/components/smart-recommendations';
import { RecentTemplatesRow } from '@/components/recent-templates-row';
import { cn } from '@/lib/utils';

const MODEL_ICON_NAMES: Record<string, string> = {
  Atom: 'Atom',
  Dna: 'Dna',
  Boxes: 'Boxes',
  Workflow: 'Workflow',
  Beaker: 'Beaker',
  FlaskConical: 'FlaskConical',
};

/**
 * Quick-start button descriptor used in the hero. `primary` controls the
 * prominent white-background variant; only the first button in the array is
 * primary. The first entry is always the user's `defaultModel` preference
 * (Task 15-e), so the preferred designer is one click away.
 */
interface QuickStartAction {
  key: DefaultModel;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  view: 'rfd3' | 'rf3' | 'mpnn';
}

const QUICK_STARTS: Record<DefaultModel, QuickStartAction> = {
  rfd3: { key: 'rfd3', label: 'Design with RFD3', icon: Atom, view: 'rfd3' },
  rf3: { key: 'rf3', label: 'Fold with RF3', icon: Boxes, view: 'rf3' },
  protein_mpnn: { key: 'protein_mpnn', label: 'Run ProteinMPNN', icon: Workflow, view: 'mpnn' },
  ligand_mpnn: { key: 'ligand_mpnn', label: 'Run LigandMPNN', icon: Workflow, view: 'mpnn' },
  soluble_mpnn: { key: 'soluble_mpnn', label: 'Run SolubleMPNN', icon: Workflow, view: 'mpnn' },
};

// Hero button order when the user's defaultModel is the first entry.
// We always show RFD3, RF3 and MPNN — the defaultModel just bubbles to front.
const FALLBACK_ORDER: DefaultModel[] = ['rfd3', 'rf3', 'protein_mpnn'];

/** Build the 3 hero buttons with the user's defaultModel as the first. */
function buildQuickStarts(defaultModel: DefaultModel): QuickStartAction[] {
  const seen = new Set<DefaultModel>();
  const out: QuickStartAction[] = [];
  // Collapse the three MPNN variants down to one "Run MPNN" entry.
  const collapseKey = (k: DefaultModel): DefaultModel =>
    k === 'protein_mpnn' || k === 'ligand_mpnn' || k === 'soluble_mpnn'
      ? 'protein_mpnn'
      : k;
  const push = (k: DefaultModel) => {
    const c = collapseKey(k);
    if (seen.has(c)) return;
    seen.add(c);
    out.push(QUICK_STARTS[c]);
  };
  push(defaultModel);
  for (const k of FALLBACK_ORDER) push(k);
  return out.slice(0, 3);
}

export function OverviewView() {
  const { setActiveView } = useAppStore();
  const setActiveModel = useAppStore((s) => s.setActiveModel);
  const setPendingTemplate = useAppStore((s) => s.setPendingTemplate);
  const jobsQ = useJobs();
  const ckptsQ = useCheckpoints();
  // Task 15-e — wire `defaultModel` preference into the hero quick-start
  // buttons so the user's preferred designer is always first (one click away).
  const defaultModel = usePreferences().defaultModel;
  const quickStarts = React.useMemo(() => buildQuickStarts(defaultModel), [defaultModel]);

  // Task 16-b — recent + favorite templates. Pulled from the
  // `foundry:template-usage` localStorage entry; both return [] until the
  // store hydrates on the client so SSR + first paint match.
  const recentTemplates = useRecentTemplates();
  const favoriteTemplates = useFavoriteTemplates();

  const jobs = jobsQ.data ?? [];
  const ckpts = ckptsQ.data ?? [];
  const installed = ckpts.filter((c) => c.installed);
  const running = jobs.filter((j) => j.status === 'running');
  const completed = jobs.filter((j) => j.status === 'completed');
  const queued = jobs.filter((j) => j.status === 'queued');
  const recent = jobs.slice(0, 5);

  /** Apply a template directly into the matching designer (mirrors the
   *  Templates view's `openInDesigner` action). Used by the Recent Templates
   *  section cards. */
  const applyTemplate = React.useCallback(
    (t: JobTemplate) => {
      const payload: PendingTemplate = {
        modelType: t.modelType,
        inputPayload: t.inputPayload,
        cliArgs: t.cliArgs,
        title: t.title,
      };
      setPendingTemplate(payload);
      let nextView: AppView;
      let nextModel: ModelType | undefined;
      if (t.modelType === 'rfd3' || t.modelType === 'rfd3na') {
        nextView = 'rfd3';
      } else if (t.modelType === 'rf3') {
        nextView = 'rf3';
      } else {
        nextView = 'mpnn';
        nextModel = t.modelType;
      }
      if (nextModel) setActiveModel(nextModel);
      setActiveView(nextView);
    },
    [setActiveModel, setActiveView, setPendingTemplate],
  );

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Hero */}
      <Card
        data-tour="overview-hero"
        className="hero-spotlight-18r gradient-border-17r ambient-glow-17r ambient-blob-15d noise-overlay-16e relative overflow-hidden border-none bg-gradient-to-br from-primary/95 via-primary to-chart-2/90 text-primary-foreground shadow-lg"
      >
        {/* Animated mesh-gradient overlay (subtle drifting blobs) */}
        <div className="pointer-events-none absolute inset-0 mesh-gradient opacity-50" aria-hidden />
        {/* Task 16-e — subtle grid pattern overlay (graph paper feel) */}
        <div className="grid-pattern-16e pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="relative bg-grid">
          <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <Badge className="mb-3 border-white/20 bg-white/15 text-primary-foreground backdrop-blur">
                <Sparkles className="mr-1 h-3 w-3" /> Foundry UI
              </Badge>
              <h2
                className="text-shimmer-18r gradient-text-16e text-2xl font-semibold tracking-tight sm:text-3xl"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, oklch(0.99 0 0), oklch(0.92 0.04 195))',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                Design proteins, fold structures &amp; engineer sequences — all from one workspace.
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-primary-foreground/85">
                An interactive frontend for{' '}
                <a
                  href="https://github.com/RosettaCommons/foundry"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-white"
                >
                  RosettaCommons/foundry
                </a>{' '}
                — drive RFD3, RF3 and the MPNN family through a friendly UI that mirrors the real CLI,
                with input specs, checkpoint management, live logs, and result exploration.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {quickStarts.map((qs, i) => {
                  const Icon = qs.icon;
                  const isPrimary = i === 0;
                  return (
                    <Button
                      key={qs.key}
                      variant={isPrimary ? 'secondary' : 'outline'}
                      className={cn(
                        'btn-halo transition-transform hover:scale-[1.02]',
                        isPrimary
                          ? 'bg-white text-primary hover:bg-white/90'
                          : 'border-white/30 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground',
                      )}
                      onClick={() => setActiveView(qs.view)}
                      aria-label={qs.label}
                    >
                      <Icon className="mr-2 h-4 w-4" />
                      {qs.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Helix SVG illustration */}
            <div className="relative hidden items-center justify-center lg:flex">
              <div className="group relative">
                <div className="absolute inset-0 rounded-full bg-white/10 blur-2xl transition-opacity group-hover:opacity-80" />
                <HelixSVG className="relative h-56 w-56 opacity-90 transition-transform duration-700 group-hover:scale-105" />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Installed checkpoints"
          value={installed.length}
          hint={`of ${ckpts.length} available`}
          icon={Download}
          trend={{ value: `${ckpts.length - installed.length} pending`, positive: installed.length > 0 }}
          className="hover-lift-card-19r card-sheen-19r"
        />
        <Stat
          label="Running jobs"
          value={running.length}
          hint={`${queued.length} queued`}
          icon={Activity}
          className="hover-lift-card-19r card-sheen-19r"
        />
        <Stat
          label="Completed jobs"
          value={completed.length}
          icon={CheckCircle2}
          trend={completed.length > 0 ? { value: 'this session', positive: true } : undefined}
          className="hover-lift-card-19r card-sheen-19r"
        />
        <Stat
          label="Avg. pLDDT (sim.)"
          value={avgPlddt(completed)}
          hint="across recent RF3 runs"
          icon={Zap}
          className="hover-lift-card-19r card-sheen-19r"
        />
      </div>

      {/* Soft gradient divider between major sections */}
      <hr className="divider-gradient-15d" />

      {/* Activity sparkline strip */}
      {completed.length > 0 && (
        <Card className="overflow-hidden">
          <CardContent className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Activity · last {Math.min(completed.length, 12)} jobs
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Each bar = one completed/failed job, height = duration (seconds).
                </div>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-emerald-500" /> completed
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-rose-500" /> failed
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-amber-500" /> cancelled
                </span>
              </div>
            </div>
            <div className="mt-3 flex h-20 items-end gap-1">
              {completed
                .concat(jobs.filter((j) => j.status === 'failed' || j.status === 'cancelled'))
                .slice(0, 24)
                .map((j) => {
                  const dur = j.result?.durationSec ?? 1;
                  const maxDur = 20; // clamp
                  const h = Math.max(6, Math.min(100, (dur / maxDur) * 100));
                  const color =
                    j.status === 'completed'
                      ? 'bg-emerald-500/80 hover:bg-emerald-500'
                      : j.status === 'failed'
                        ? 'bg-rose-500/80 hover:bg-rose-500'
                        : 'bg-amber-500/80 hover:bg-amber-500';
                  return (
                    <button
                      key={j.id}
                      onClick={() => {
                        useAppStore.getState().setPendingJobId(j.id);
                        setActiveView('jobs');
                      }}
                      title={`${j.title} · ${j.status} · ${dur.toFixed(1)}s`}
                      className={cn(
                        'flex-1 rounded-t-sm transition-all',
                        color,
                      )}
                      style={{ height: `${h}%` }}
                    />
                  );
                })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Templates section (Task 16-b) — surfaces the templates the
          user has opened most recently so they can jump back into a designer
          with one click. Renders a CTA card instead when the user has no
          recent templates yet. */}
      <RecentTemplatesSection
        recentTemplates={recentTemplates.slice(0, 4)}
        favoriteTemplates={favoriteTemplates.slice(0, 3)}
        onOpenTemplate={applyTemplate}
        onBrowseAll={() => setActiveView('templates')}
      />

      {/* Models grid */}
      <div>
        <SectionTitle
          title="Models"
          subtitle="Six models across four categories — design, folding, inverse folding & nucleic acids."
          right={
            <Button variant="ghost" size="sm" onClick={() => setActiveView('models')}>
              Manage checkpoints <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          }
        />
        <div
          data-tour="models-grid"
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 stagger-children"
        >
          {MODELS.map((m) => {
            const ckpt = ckpts.find((c) => c.modelType === m.type);
            const isInstalled = ckpts.some((c) => c.modelType === m.type && c.installed);
            return (
              <Card
                key={m.type}
                className="card-glow-16e group relative overflow-hidden card-hover-lift tilt-card"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          'flex h-10 w-10 items-center justify-center rounded-lg',
                          `bg-${m.color}-500/10 text-${m.color}-600`,
                        )}
                        style={{
                          backgroundColor: `color-mix(in oklch, var(--chart-1) 12%, transparent)`,
                          color: 'var(--chart-1)',
                        }}
                      >
                        <ModelIcon name={m.icon} className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-sm">{m.name}</CardTitle>
                        <CardDescription className="text-[11px]">{m.shortName}</CardDescription>
                      </div>
                    </div>
                    <CategoryBadge category={m.category} />
                  </div>
                </CardHeader>
                <CardContent className="pb-3">
                  <p className="line-clamp-2 text-xs text-muted-foreground">{m.tagline}</p>
                </CardContent>
                <CardFooter className="flex items-center justify-between border-t bg-muted/30 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge variant={isInstalled ? 'secondary' : 'outline'} className="gap-1">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          isInstalled ? 'bg-emerald-500' : 'bg-muted-foreground',
                        )}
                      />
                      {isInstalled ? 'Installed' : 'Not installed'}
                    </Badge>
                    {m.defaultCheckpointVariant && (
                      <span className="text-[10px] text-muted-foreground">
                        default: {m.defaultCheckpointVariant}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      if (m.type === 'rfd3' || m.type === 'rfd3na') setActiveView('rfd3');
                      else if (m.type === 'rf3') setActiveView('rf3');
                      else setActiveView('mpnn');
                    }}
                  >
                    Open <ArrowRight className="ml-1 h-3 w-3" />
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Soft gradient divider between major sections */}
      <hr className="divider-gradient-15d" />

      {/* Smart Recommendations widget (Task 18-a) — context-aware next-action
          cards derived from the user's job history. Renders above the Recent
          jobs section as a horizontally-scrollable row. */}
      <SmartRecommendations jobs={jobs ?? []} />

      {/* Recent jobs */}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <SectionTitle
            title="Recent jobs"
            subtitle="Your latest design, folding, and inverse-folding runs."
            right={
              <Button variant="ghost" size="sm" onClick={() => setActiveView('jobs')}>
                View all <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            }
          />
          {recent.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No jobs yet"
              description="Start by designing a protein with RFD3, folding a sequence with RF3, or running inverse folding with MPNN."
              action={
                <Button size="sm" onClick={() => setActiveView('rfd3')}>
                  <PlayCircle className="mr-1.5 h-4 w-4" /> Start a job
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className="divide-y p-0">
                {recent.map((job) => (
                  <button
                    key={job.id}
                    onClick={() => {
                      useAppStore.getState().setPendingJobId(job.id);
                      setActiveView('jobs');
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50"
                  >
                    <ModelTypeBadge modelType={job.modelType} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{job.title}</div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {new Date(job.createdAt).toLocaleString()}
                        <span>·</span>
                        <span className="truncate font-mono">{job.outDir}</span>
                      </div>
                    </div>
                    {job.status === 'running' && (
                      <div className="hidden w-28 sm:block">
                        <Progress value={job.progress} className="h-1.5" />
                      </div>
                    )}
                    <StatusBadge status={job.status} progress={job.progress} />
                  </button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Pipeline + System Health column */}
        <div className="space-y-6">
          <div>
            <SectionTitle title="Design pipeline" subtitle="End-to-end recipe" />
            <Card>
              <CardContent className="space-y-3 p-4">
                <PipelineStep
                  n={1}
                  icon="Atom"
                  title="Generate backbone"
                  model="RFD3"
                  desc="Diffuse a de novo structure under constraints (binders, enzymes, symmetries)."
                  onClick={() => setActiveView('rfd3')}
                />
                <div className="ml-5 h-4 w-px bg-border" />
                <PipelineStep
                  n={2}
                  icon="Workflow"
                  title="Design sequence"
                  model="ProteinMPNN / LigandMPNN"
                  desc="Inverse-fold the RFD3 backbone to obtain diverse, low-energy sequences."
                  onClick={() => setActiveView('mpnn')}
                />
                <div className="ml-5 h-4 w-px bg-border" />
                <PipelineStep
                  n={3}
                  icon="Boxes"
                  title="Validate fold"
                  model="RF3"
                  desc="Self-fold the designed sequence and check pTM / pLDDT confidence."
                  onClick={() => setActiveView('rf3')}
                />
              </CardContent>
            </Card>
          </div>

          <SystemHealthCard installedCount={installed.length} totalCount={ckpts.length} />
        </div>
      </div>

      {/* Recent Templates Row (Task 19-b) — horizontally-scrollable row of the
          5 most recently opened templates. Renders below the Recent jobs +
          Design pipeline + System Health 2-column grid. Empty state CTA
          navigates to the Templates view. */}
      <RecentTemplatesRow />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recent + Favorite Templates section (Task 16-b)
// ---------------------------------------------------------------------------

/**
 * Recent Templates section. Renders one of two layouts:
 *   - If the user has at least one recent template, show up to 4 horizontal
 *     cards (icon + title + modelType badge + "Open" button). Clicking Open
 *     fires `onOpenTemplate` which applies the template directly into the
 *     matching designer via `setPendingTemplate` (see `applyTemplate` in the
 *     OverviewView).
 *   - If the user has no recent templates, render a single CTA card that
 *     navigates to the Templates view ("Browse templates →").
 *
 * Below the recent row, if the user has any favorites, render a compact
 * mini-row of up to 3 favorited templates (title + star). Clicking a favorite
 * navigates to the Templates view (the user can star/unstar from there).
 */
function RecentTemplatesSection({
  recentTemplates,
  favoriteTemplates,
  onOpenTemplate,
  onBrowseAll,
}: {
  recentTemplates: JobTemplate[];
  favoriteTemplates: JobTemplate[];
  onOpenTemplate: (t: JobTemplate) => void;
  onBrowseAll: () => void;
}) {
  const hasRecent = recentTemplates.length > 0;
  const hasFavorites = favoriteTemplates.length > 0;

  return (
    <div className="space-y-3">
      <SectionTitle
        title="Recent templates"
        subtitle={
          hasRecent
            ? 'Pick up where you left off — these open directly in the matching designer.'
            : 'Curated starter specs for every model, ready to apply.'
        }
        right={
          <Button variant="ghost" size="sm" onClick={onBrowseAll}>
            Browse all <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        }
      />

      {hasRecent ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 stagger-children">
          {recentTemplates.map((t) => (
            <RecentTemplateCard
              key={t.id}
              template={t}
              onOpen={() => onOpenTemplate(t)}
            />
          ))}
        </div>
      ) : (
        <Card className="border-dashed bg-card/50">
          <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <LayoutTemplate className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-medium">No recent templates yet</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Browse the gallery to find a starter spec — favoriting & opening
                templates will populate this section.
              </p>
            </div>
            <Button size="sm" onClick={onBrowseAll}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Browse templates
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Favorites mini-row — only when the user has at least one favorite.
          Compact horizontal buttons that navigate to the Templates view. */}
      {hasFavorites && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 px-3 py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> Favorites
          </div>
          {favoriteTemplates.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={onBrowseAll}
              className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/40 btn-press"
              title={`Open Templates view · ${t.title}`}
            >
              <ModelIcon name={t.icon} className="h-3 w-3 text-muted-foreground" />
              <span className="max-w-[160px] truncate">{t.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Compact card for a single recent template. */
function RecentTemplateCard({
  template,
  onOpen,
}: {
  template: JobTemplate;
  onOpen: () => void;
}) {
  return (
    <Card className="hover-lift-16e group flex flex-col overflow-hidden card-hover-lift tilt-card">
      <CardHeader className="pb-2">
        <div className="flex items-start gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md"
            style={{
              backgroundColor: 'color-mix(in oklch, var(--chart-1) 12%, transparent)',
              color: 'var(--chart-1)',
            }}
            aria-hidden
          >
            <ModelIcon name={template.icon} className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="line-clamp-2 text-xs font-semibold leading-snug">
              {template.title}
            </CardTitle>
            <div className="mt-1.5">
              <ModelTypeBadge modelType={template.modelType} />
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 pb-2">
        <p className="line-clamp-2 text-[11px] text-muted-foreground">
          {template.description}
        </p>
      </CardContent>
      <CardFooter className="flex items-center justify-between border-t bg-muted/30 px-3 py-2">
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span className="font-mono">{template.estimatedRuntime}</span>
        </span>
        <Button
          variant="default"
          size="sm"
          className="btn-halo h-7 px-2.5 text-[11px]"
          onClick={onOpen}
          aria-label={`Open ${template.title} in designer`}
        >
          Open <ArrowRight className="ml-1 h-3 w-3" />
        </Button>
      </CardFooter>
    </Card>
  );
}

function SystemHealthCard({
  installedCount,
  totalCount,
}: {
  installedCount: number;
  totalCount: number;
}) {
  const checkpointDir = useAppStore((s) => s.checkpointDir);
  // Derive health from installed/total ratio
  const ratio = totalCount > 0 ? installedCount / totalCount : 0;
  const status = ratio >= 0.5 ? 'healthy' : ratio > 0 ? 'partial' : 'empty';
  const statusMeta = {
    healthy: { label: 'Ready', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500' },
    partial: { label: 'Partial', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', dot: 'bg-amber-500' },
    empty: { label: 'Empty', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', dot: 'bg-rose-500' },
  }[status];

  const checks: { label: string; status: 'ok' | 'warn' | 'err'; detail: string }[] = [
    {
      label: 'Foundry CLI',
      status: 'ok',
      detail: 'simulated · would shell out to foundry/rfd3/rf3/mpnn',
    },
    {
      label: 'Checkpoint dir',
      status: installedCount > 0 ? 'ok' : 'warn',
      detail: checkpointDir,
    },
    {
      label: 'Weights installed',
      status: ratio >= 0.5 ? 'ok' : ratio > 0 ? 'warn' : 'err',
      detail: `${installedCount} / ${totalCount} ready`,
    },
    {
      label: 'CUDA device',
      status: 'ok',
      detail: 'simulated · 1× GPU (NVIDIA)',
    },
    {
      label: 'HBPLUS / PDB mirror',
      status: 'warn',
      detail: 'optional · not configured',
    },
  ];

  return (
    <div>
      <SectionTitle title="System health" subtitle="Pre-flight check" />
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'h-2 w-2 rounded-full animate-pulse-soft',
                  status === 'healthy' && 'badge-pulse-15d',
                  statusMeta.dot,
                )}
              />
              <span className="text-sm font-medium">Foundry runtime</span>
            </div>
            <Badge variant="outline" className={cn('gap-1.5 border', statusMeta.cls)}>
              {statusMeta.label}
            </Badge>
          </div>
          <div className="space-y-1.5">
            {checks.map((c) => {
              const icon = c.status === 'ok' ? CheckCircle2 : c.status === 'warn' ? AlertCircle : XCircle;
              const Icon = icon;
              const color =
                c.status === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : c.status === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400';
              return (
                <div
                  key={c.label}
                  className="flex items-center justify-between gap-2 rounded-md border bg-background/60 px-3 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <Icon className={cn('h-3.5 w-3.5', color)} />
                    <span className="text-xs font-medium">{c.label}</span>
                  </div>
                  <span className="truncate text-[10px] text-muted-foreground">{c.detail}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function avgPlddt(completed: { result: { metrics: { label: string; value: string }[] } | null }[]): string {
  const values = completed
    .map((j) => j.result?.metrics?.find((m) => m.label.toLowerCase().includes('plddt'))?.value)
    .filter((v): v is string => !!v)
    .map((v) => parseFloat(v))
    .filter((n) => !Number.isNaN(n));
  if (values.length === 0) return '—';
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
}

function PipelineStep({
  n,
  icon,
  title,
  model,
  desc,
  onClick,
}: {
  n: number;
  icon: string;
  title: string;
  model: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex w-full items-start gap-3 rounded-lg p-2 text-left transition-colors hover:bg-accent/50 hover-glow"
    >
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <ModelIcon name={icon} className="h-4 w-4" />
        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
          {n}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{title}</span>
          <Badge variant="outline" className="text-[10px]">{model}</Badge>
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{desc}</p>
      </div>
      <ArrowRight className="mt-2 h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

function HelixSVG({ className }: { className?: string }) {
  // Simple stylized DNA double-helix SVG
  const strands = Array.from({ length: 18 }, (_, i) => i);
  return (
    <svg
      viewBox="0 0 200 240"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path
        d="M40 10 C 160 40, 40 80, 160 110 C 40 140, 160 180, 40 210"
        className="opacity-80"
      />
      <path
        d="M160 10 C 40 40, 160 80, 40 110 C 160 140, 40 180, 160 210"
        className="opacity-50"
      />
      {strands.map((i) => {
        const y = 12 + i * 12;
        const t = (i / 17) * Math.PI * 2;
        const x1 = 100 + Math.sin(t) * 55;
        const x2 = 100 - Math.sin(t) * 55;
        return (
          <line
            key={i}
            x1={x1}
            y1={y}
            x2={x2}
            y2={y}
            strokeWidth="1.5"
            className={i % 3 === 0 ? 'opacity-90' : 'opacity-40'}
          />
        );
      })}
    </svg>
  );
}
