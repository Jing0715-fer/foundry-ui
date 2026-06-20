'use client';

import * as React from 'react';
import { useAppStore } from '@/lib/store';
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
import { CommandPalette } from '@/components/command-palette';
import { ShortcutsOverlay } from '@/components/shortcuts-overlay';
import { PageSkeleton } from '@/components/skeletons';

export default function Home() {
  const activeView = useAppStore((s) => s.activeView);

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
                `page-enter` entrance animation fires fresh each time.
              */}
              <div key={activeView} className="page-enter">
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
              </div>
            </React.Suspense>
          </main>
          <Footer />
        </div>
      </div>
      <CommandPalette />
      <ShortcutsOverlay />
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
