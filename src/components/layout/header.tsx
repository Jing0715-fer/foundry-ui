'use client';

import * as React from 'react';
import {
  Bell,
  CircleHelp,
  Command as CommandIcon,
  Github,
  GraduationCap,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useAppStore, type AppView } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useJobs } from '@/components/shared/hooks';
import { StatusBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';

const VIEW_TITLES: Record<AppView, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'Foundry dashboard & quick stats' },
  models: { title: 'Checkpoints', subtitle: 'Install and manage model weights' },
  rfd3: { title: 'RFD3 Designer', subtitle: 'De novo protein & nucleic-acid design with RFdiffusion3' },
  rf3: { title: 'RF3 Folder', subtitle: 'All-atom structure prediction with RosettaFold3' },
  mpnn: { title: 'MPNN Inverse Folder', subtitle: 'Fixed-backbone sequence design (Protein/Ligand/SolubleMPNN)' },
  jobs: { title: 'Jobs', subtitle: 'Queue, history & live logs' },
  compare: { title: 'Compare Jobs', subtitle: 'Side-by-side metrics for completed runs' },
  timeline: { title: 'Activity Timeline', subtitle: 'Gantt view & activity heatmap of all jobs' },
  docs: { title: 'Docs & Examples', subtitle: 'CLI reference, tutorials & example inputs' },
  settings: { title: 'Settings', subtitle: 'Environment variables & checkpoint paths' },
  pipeline: { title: 'Pipeline Builder', subtitle: 'Chain multiple protein-design jobs into a multi-stage pipeline' },
  analytics: { title: 'Analytics', subtitle: 'Trends, distributions and insights across all jobs' },
  lineage: { title: 'Job Lineage', subtitle: 'Visualize dependencies between jobs' },
  templates: { title: 'Templates', subtitle: 'Browse and apply pre-configured job templates' },
  resources: { title: 'Resources', subtitle: 'FAQ, troubleshooting & glossary' },
};

export function Header() {
  const activeView = useAppStore((s) => s.activeView);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const startTour = useAppStore((s) => s.startTour);
  const toggleHelp = useAppStore((s) => s.toggleHelp);
  const info = VIEW_TITLES[activeView];
  const [time, setTime] = React.useState<string>('');

  React.useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="glass-strong sticky top-0 z-20 border-b shadow-[0_1px_0_0_color-mix(in_oklch,var(--border)_60%,transparent),0_4px_16px_-8px_color-mix(in_oklch,var(--primary)_18%,transparent)]">
      {/* Subtle shimmer bar across the very top of the header — a thin
          animated gradient strip that signals "live" / data is flowing. */}
      <span className="shimmer-bar-15d" aria-hidden />
      <div className="flex items-center gap-3 px-4 py-3 lg:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{info.title}</h1>
            <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
              <Terminal className="h-3 w-3" />
              CLI
            </Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{info.subtitle}</p>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="input-focus-glow-16e focus-ring-15d group relative inline-flex h-9 w-56 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/70"
            aria-label="Open command palette"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Search…</span>
            <kbd className="hidden items-center gap-0.5 rounded border bg-background px-1 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
              <CommandIcon className="h-2.5 w-2.5" />K
            </kbd>
          </button>
          <NotificationsButton />
          <Button
            variant="ghost"
            size="sm"
            className="btn-press-16e focus-ring-15d gap-1.5"
            onClick={() => toggleHelp()}
            aria-label="Open Help & Search panel"
            title="Open Help & Search (Shift+?)"
          >
            <CircleHelp className="h-3.5 w-3.5 text-primary" />
            <span className="hidden xl:inline">Help</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="btn-press-16e focus-ring-15d gap-1.5"
            onClick={() => startTour()}
            aria-label="Take the onboarding tour"
            title="Take the onboarding tour"
          >
            <GraduationCap className="h-3.5 w-3.5 text-primary" />
            <span className="hidden xl:inline">Take tour</span>
          </Button>
          <a
            href="https://github.com/RosettaCommons/foundry"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:block"
          >
            <Button variant="outline" size="sm" className="btn-press-16e focus-ring-15d gap-2">
              <Github className="h-3.5 w-3.5" />
              Repo
            </Button>
          </a>
        </div>

        <div className="hidden items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground lg:flex">
          <Sparkles className="h-3 w-3 text-primary" />
          <span className="status-dot-pulse-16e ml-0.5 !h-1.5 !w-1.5 !bg-emerald-500 text-emerald-500" aria-hidden />
          <span className="font-mono tabular-nums">{time}</span>
        </div>
      </div>
    </header>
  );
}

function NotificationsButton() {
  const jobsQ = useJobs();
  const jobs = jobsQ.data ?? [];
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);

  // Build a notification feed from recent jobs (last 8 by createdAt desc)
  const feed = React.useMemo(() => {
    return [...jobs]
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, 8)
      .map((j) => {
        const verb =
          j.status === 'running'
            ? 'is running'
            : j.status === 'completed'
              ? 'completed'
              : j.status === 'failed'
                ? 'failed'
                : j.status === 'cancelled'
                  ? 'was cancelled'
                  : 'was queued';
        return {
          id: j.id,
          title: j.title,
          modelType: j.modelType,
          status: j.status,
          progress: j.progress,
          verb,
          createdAt: j.createdAt,
          completedAt: j.completedAt,
        };
      });
  }, [jobs]);

  const activeCount = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          className="btn-press-16e icon-button-15d focus-ring-15d relative"
        >
          <Bell className="h-4 w-4" />
          {activeCount > 0 && (
            <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Bell className="h-3.5 w-3.5 text-primary" />
            <span className="text-sm font-semibold">Notifications</span>
          </div>
          <Badge variant="outline" className="text-[10px]">
            {feed.length} recent
          </Badge>
        </div>
        <ScrollArea className="max-h-80">
          <div className="divide-y">
            {feed.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                No activity yet — start a job to see updates here.
              </div>
            ) : (
              feed.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setPendingJobId(n.id);
                    setActiveView('jobs');
                  }}
                  className="focus-ring-15d flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/50"
                >
                  <div className="mt-0.5">
                    <StatusBadge status={n.status} progress={n.progress} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{n.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      <span className="font-mono">{n.modelType}</span> {n.verb}
                    </div>
                    <div className="text-[10px] text-muted-foreground/80">
                      {timeAgo(n.completedAt ?? n.createdAt)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </ScrollArea>
        <div className="border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs"
            onClick={() => setActiveView('jobs')}
          >
            View all jobs
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function timeAgo(iso?: string | null): string {
  if (!iso) return 'just now';
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return 'just now';
  const sec = Math.floor((Date.now() - d) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}
