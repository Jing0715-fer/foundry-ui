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
import { useJobs } from '@/components/shared/hooks';
import { ActivityFeedPanel } from '@/components/activity-feed-panel';
import {
  useActivityFeedStore,
  useUnreadCount,
} from '@/hooks/use-activity-feed';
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
  jobdiff: { title: 'Job Diff', subtitle: 'Field-by-field comparison of two jobs\u2019 config' },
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
            <h1 className="tab-active-glow-20r truncate text-lg font-semibold tracking-tight sm:text-xl">{info.title}</h1>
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
            className="focus-ring-bright-23r input-focus-glow-16e focus-ring-15d group relative inline-flex h-9 w-56 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/70"
            aria-label="Open command palette"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Search…</span>
            <kbd className="kbd-hint-24r kbd-key-20r hidden items-center gap-0.5 sm:inline-flex">
              <CommandIcon className="h-2.5 w-2.5" />K
            </kbd>
          </button>
          <NotificationsButton />
          <Button
            variant="ghost"
            size="sm"
            className="btn-press-16e elevated-button-18r focus-ring-15d gap-1.5"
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
            className="btn-press-16e elevated-button-18r focus-ring-15d gap-1.5"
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

  // Activity feed wiring — the Popover open state is mirrored into the
  // global `notifOpen` flag so the watcher / hook can decide whether to
  // increment the unread counter. When the popover opens we mark all
  // currently-buffered events as read.
  const notifOpen = useAppStore((s) => s.notifOpen);
  const setNotifOpen = useAppStore((s) => s.setNotifOpen);
  const unreadCount = useUnreadCount();
  const markAllRead = useActivityFeedStore((s) => s.markAllRead);

  React.useEffect(() => {
    if (notifOpen) markAllRead();
  }, [notifOpen, markAllRead]);

  // The active-jobs count badge is computed from the live jobs query so the
  // bell icon continues to surface "N jobs running right now" at a glance,
  // independent of the activity-feed unread counter below.
  const activeCount = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;

  return (
    <Popover open={notifOpen} onOpenChange={setNotifOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          className="btn-press-16e elevated-button-18r icon-button-15d focus-ring-15d relative"
        >
          <Bell className="h-4 w-4" />
          {activeCount > 0 && (
            <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          )}
          {unreadCount > 0 && (
            <span
              className="absolute bottom-1 left-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-background"
              aria-label={`${unreadCount} unread activity event${unreadCount === 1 ? '' : 's'}`}
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <ActivityFeedPanel />
      </PopoverContent>
    </Popover>
  );
}
