'use client';

import * as React from 'react';
import { useAppStore, type AppView } from '@/lib/store';
import { loadPreferences, type LandingView } from '@/lib/preferences';
import { Sidebar, MobileTopBar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { OverviewView } from '@/components/views/overview';
import { ModelsView } from '@/components/views/models';
import { Rfd3Designer } from '@/components/views/rfd3-designer';
import { Rf3Folder } from '@/components/views/rf3-folder';
import { MpnnDesigner } from '@/components/views/mpnn-designer';
import { JobsView } from '@/components/views/jobs';
import { CompareView } from '@/components/views/compare';
import { TimelineView } from '@/components/views/timeline';
import { DocsView } from '@/components/views/docs';
import { SettingsView } from '@/components/views/settings';
import { PipelineBuilderView } from '@/components/views/pipeline-builder';
import { AnalyticsView } from '@/components/views/analytics';
import { LineageView } from '@/components/views/lineage';
import { TemplatesView } from '@/components/views/templates';
import { ResourcesView } from '@/components/views/resources';
import { JobDiffView } from '@/components/views/job-diff';
import { CommandPalette } from '@/components/command-palette';
import { ShortcutsOverlay } from '@/components/shortcuts-overlay';
import { HelpOverlay } from '@/components/help-overlay';
import { OnboardingTour } from '@/components/onboarding-tour';
import { ActivityFeedWatcher } from '@/components/activity-feed-watcher';
import { PageSkeleton } from '@/components/skeletons';
import { PageTransition } from '@/components/page-transition';

export default function Home() {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);

  // On first mount only (tracked via ref so re-renders don't re-fire), apply
  // the user's preferred landing view. Filters out values like 'analytics'
  // or 'lineage' that aren't yet wired into the AppView union — falls back
  // to 'overview' (the store default) silently in that case.
  const landingApplied = React.useRef(false);
  React.useEffect(() => {
    if (landingApplied.current) return;
    landingApplied.current = true;
    const prefs = loadPreferences();
    const VALID_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
      'overview',
      'models',
      'rfd3',
      'rf3',
      'mpnn',
      'jobs',
      'compare',
      'timeline',
      'docs',
      'settings',
      'pipeline',
      'analytics',
      'lineage',
      'templates',
      'resources',
      'jobdiff',
    ]);
    const target = prefs.landingView as AppView | LandingView;
    if (VALID_VIEWS.has(target as AppView) && target !== 'overview') {
      setActiveView(target as AppView);
    }
  }, [setActiveView]);

  // Auto-start the onboarding tour on the very first visit (only if the user
  // hasn't already completed/skipped it). The 1500 ms delay lets the initial
  // view paint first so the tour's first spotlight has a target.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let completed: string | null = null;
    try {
      completed = window.localStorage.getItem('foundry:tour:completed');
    } catch {
      // localStorage may be unavailable — treat as "not completed".
    }
    if (completed === 'true') return;

    const id = window.setTimeout(() => {
      // Bail if the user has already started the tour manually in the meantime.
      if (useAppStore.getState().tourActive) return;
      useAppStore.getState().startTour();
    }, 1500);

    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background bg-helix">
      <MobileTopBar />
      <div className="flex flex-1">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <main className="flex-1 overflow-x-hidden px-4 py-5 lg:px-6 lg:py-6">
            <React.Suspense fallback={<PageSkeleton />}>
              {/*
                key={activeView} forces a remount on every view switch so the
                directional slide entrance animation fires fresh each time.
                PageTransition picks `.page-transition-slide-left-15d` for
                forward nav and `.page-transition-slide-right-15d` for
                backward nav, based on the NAV_ORDER in the sidebar.
              */}
              <PageTransition viewKey={activeView}>
                {activeView === 'overview' && <OverviewView />}
                {activeView === 'models' && <ModelsView />}
                {activeView === 'rfd3' && <Rfd3Designer />}
                {activeView === 'rf3' && <Rf3Folder />}
                {activeView === 'mpnn' && <MpnnDesigner />}
                {activeView === 'jobs' && <JobsView />}
                {activeView === 'compare' && <CompareView />}
                {activeView === 'timeline' && <TimelineView />}
                {activeView === 'docs' && <DocsView />}
                {activeView === 'settings' && <SettingsView />}
                {activeView === 'pipeline' && <PipelineBuilderView />}
                {activeView === 'analytics' && <AnalyticsView />}
                {activeView === 'lineage' && <LineageView />}
                {activeView === 'templates' && <TemplatesView />}
                {activeView === 'resources' && <ResourcesView />}
                {activeView === 'jobdiff' && <JobDiffView />}
              </PageTransition>
            </React.Suspense>
          </main>
          <Footer />
        </div>
      </div>
      <CommandPalette />
      <ShortcutsOverlay />
      <HelpOverlay />
      <OnboardingTour />
      <ActivityFeedWatcher />
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-auto border-t bg-background/60 px-4 py-3 text-[11px] text-muted-foreground lg:px-6">
      <div className="flex flex-col items-center justify-between gap-1 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground/80">Foundry UI</span>
          <span>·</span>
          <span>Unofficial frontend for RosettaCommons/foundry</span>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="https://rosettacommons.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            RosettaCommons
          </a>
          <a
            href="https://rosettacommons.github.io/foundry/"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            Docs
          </a>
          <a
            href="https://github.com/RosettaCommons/foundry"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
