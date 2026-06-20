'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Atom,
  Beaker,
  Boxes,
  CheckCircle2,
  Clock,
  Dna,
  Download,
  FlaskConical,
  ListChecks,
  PlayCircle,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { useJobs, useCheckpoints } from '@/components/shared/hooks';
import { MODELS } from '@/lib/foundry-data';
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
import { cn } from '@/lib/utils';

const MODEL_ICON_NAMES: Record<string, string> = {
  Atom: 'Atom',
  Dna: 'Dna',
  Boxes: 'Boxes',
  Workflow: 'Workflow',
  Beaker: 'Beaker',
  FlaskConical: 'FlaskConical',
};

export function OverviewView() {
  const { setActiveView } = useAppStore();
  const jobsQ = useJobs();
  const ckptsQ = useCheckpoints();

  const jobs = jobsQ.data ?? [];
  const ckpts = ckptsQ.data ?? [];
  const installed = ckpts.filter((c) => c.installed);
  const running = jobs.filter((j) => j.status === 'running');
  const completed = jobs.filter((j) => j.status === 'completed');
  const queued = jobs.filter((j) => j.status === 'queued');
  const recent = jobs.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="overflow-hidden border-none bg-gradient-to-br from-primary/95 via-primary to-chart-2/90 text-primary-foreground shadow-lg">
        <div className="relative bg-grid">
          <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <Badge className="mb-3 border-white/20 bg-white/15 text-primary-foreground backdrop-blur">
                <Sparkles className="mr-1 h-3 w-3" /> Foundry UI
              </Badge>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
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
                <Button
                  variant="secondary"
                  className="bg-white text-primary hover:bg-white/90"
                  onClick={() => setActiveView('rfd3')}
                >
                  <Atom className="mr-2 h-4 w-4" />
                  Design with RFD3
                </Button>
                <Button
                  variant="outline"
                  className="border-white/30 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground"
                  onClick={() => setActiveView('rf3')}
                >
                  <Boxes className="mr-2 h-4 w-4" />
                  Fold with RF3
                </Button>
                <Button
                  variant="outline"
                  className="border-white/30 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground"
                  onClick={() => setActiveView('mpnn')}
                >
                  <Workflow className="mr-2 h-4 w-4" />
                  Run MPNN
                </Button>
              </div>
            </div>

            {/* Helix SVG illustration */}
            <div className="relative hidden items-center justify-center lg:flex">
              <HelixSVG className="h-56 w-56 opacity-90" />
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
        />
        <Stat
          label="Running jobs"
          value={running.length}
          hint={`${queued.length} queued`}
          icon={Activity}
        />
        <Stat
          label="Completed jobs"
          value={completed.length}
          icon={CheckCircle2}
          trend={completed.length > 0 ? { value: 'this session', positive: true } : undefined}
        />
        <Stat
          label="Avg. pLDDT (sim.)"
          value="83.4"
          hint="across recent RF3 runs"
          icon={Zap}
        />
      </div>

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
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {MODELS.map((m) => {
            const ckpt = ckpts.find((c) => c.modelType === m.type);
            const isInstalled = ckpts.some((c) => c.modelType === m.type && c.installed);
            return (
              <Card
                key={m.type}
                className="group relative overflow-hidden transition-shadow hover:shadow-md"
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

        {/* Pipeline panel */}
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
      </div>
    </div>
  );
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
      className="group flex w-full items-start gap-3 rounded-lg p-2 text-left transition-colors hover:bg-accent/50"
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
