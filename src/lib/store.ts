'use client';

import { create } from 'zustand';
import type { JobStatus, ModelType } from './types';

export type AppView =
  | 'overview'
  | 'models'
  | 'rfd3'
  | 'rf3'
  | 'mpnn'
  | 'jobs'
  | 'compare'
  | 'timeline'
  | 'docs'
  | 'settings'
  | 'pipeline'
  | 'analytics'
  | 'lineage'
  | 'templates'
  | 'resources'
  | 'jobdiff';

/** Cross-view template hand-off payload. Set by the Templates gallery, consumed
 *  by the matching designer (rfd3 / rf3 / mpnn) on mount. */
export interface PendingTemplate {
  modelType: string;
  inputPayload: string;
  cliArgs: string;
  title: string;
}

interface AppState {
  // Navigation
  activeView: AppView;
  activeModel: ModelType; // for the MPNN tab (protein_mpnn/ligand_mpnn/soluble_mpnn)
  setActiveView: (v: AppView) => void;
  setActiveModel: (m: ModelType) => void;

  // Job creation cross-view navigation helper
  pendingJobId: string | null;
  setPendingJobId: (id: string | null) => void;

  // Cross-view template hand-off (Templates → designer)
  pendingTemplate: PendingTemplate | null;
  setPendingTemplate: (t: PendingTemplate | null) => void;

  // Sidebar collapse (mobile)
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Refresh token to trigger data refetch (jobs, checkpoints)
  refreshTick: number;
  bumpRefresh: () => void;

  // Theme accent override
  checkpointDir: string;
  setCheckpointDir: (dir: string) => void;

  // Command palette (Cmd+K)
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;

  // Keyboard shortcut hints overlay (? key)
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  toggleShortcuts: () => void;

  // Help & Search overlay (Shift+? or Help button in header)
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  toggleHelp: () => void;

  // Notifications popover (controlled from Header)
  notifOpen: boolean;
  setNotifOpen: (open: boolean) => void;
  toggleNotif: () => void;

  // Cross-view Jobs filter hand-off (e.g., Smart Recommendations → Jobs).
  // When non-null, the Jobs view consumes this on mount/next render and
  // immediately clears it (one-shot). Used to auto-filter to 'failed',
  // 'queued', or 'running' from a Smart Recs CTA.
  jobsStatusFilter: JobStatus | null;
  setJobsStatusFilter: (s: JobStatus | null) => void;

  // Onboarding tour
  tourActive: boolean;
  tourStep: number;
  setTourActive: (active: boolean) => void;
  setTourStep: (step: number) => void;
  nextTourStep: () => void;
  prevTourStep: () => void;
  startTour: () => void;
  endTour: () => void;

  // Templates view — "Favorites only" filter toggle (Task 16-b). When true,
  // the Templates grid shows only templates whose id is in the user's
  // favoriteIds (sourced from `foundry:template-usage` localStorage).
  favoritesFilter: boolean;
  setFavoritesFilter: (v: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeView: 'overview',
  activeModel: 'protein_mpnn',
  setActiveView: (v) => set({ activeView: v, sidebarOpen: false }),
  setActiveModel: (m) => set({ activeModel: m }),

  pendingJobId: null,
  setPendingJobId: (id) => set({ pendingJobId: id }),

  pendingTemplate: null,
  setPendingTemplate: (t) => set({ pendingTemplate: t }),

  sidebarOpen: false,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  refreshTick: 0,
  bumpRefresh: () => set((s) => ({ refreshTick: s.refreshTick + 1 })),

  checkpointDir: '~/.foundry/checkpoints',
  setCheckpointDir: (dir) => set({ checkpointDir: dir }),

  commandOpen: false,
  setCommandOpen: (open) => set({ commandOpen: open }),
  toggleCommand: () => set((s) => ({ commandOpen: !s.commandOpen })),

  shortcutsOpen: false,
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  toggleShortcuts: () => set((s) => ({ shortcutsOpen: !s.shortcutsOpen })),

  helpOpen: false,
  setHelpOpen: (open) => set({ helpOpen: open }),
  toggleHelp: () => set((s) => ({ helpOpen: !s.helpOpen })),

  notifOpen: false,
  setNotifOpen: (open) => set({ notifOpen: open }),
  toggleNotif: () => set((s) => ({ notifOpen: !s.notifOpen })),

  jobsStatusFilter: null,
  setJobsStatusFilter: (s) => set({ jobsStatusFilter: s }),

  // Onboarding tour — see src/lib/tour-steps.ts and
  // src/components/onboarding-tour.tsx for the UI. localStorage key
  // 'foundry:tour:completed' is set to 'true' once the user finishes or skips
  // so the auto-start in page.tsx only fires on the very first visit.
  tourActive: false,
  tourStep: 0,
  setTourActive: (active) => set({ tourActive: active }),
  setTourStep: (step) => set({ tourStep: step }),
  nextTourStep: () =>
    set((s) => {
      // Cap at last step — clamped in UI as well, but guard here too.
      const next = Math.min(s.tourStep + 1, Number.MAX_SAFE_INTEGER);
      return { tourStep: next };
    }),
  prevTourStep: () => set((s) => ({ tourStep: Math.max(0, s.tourStep - 1) })),
  startTour: () => set({ tourActive: true, tourStep: 0 }),
  endTour: () => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('foundry:tour:completed', 'true');
      } catch {
        // localStorage may be unavailable (private mode / SSR) — fail silently.
      }
    }
    set({ tourActive: false, tourStep: 0 });
  },

  favoritesFilter: false,
  setFavoritesFilter: (v) => set({ favoritesFilter: v }),
}));
