'use client';

import { create } from 'zustand';
import type { ModelType } from './types';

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
  | 'pipeline';

interface AppState {
  // Navigation
  activeView: AppView;
  activeModel: ModelType; // for the MPNN tab (protein_mpnn/ligand_mpnn/soluble_mpnn)
  setActiveView: (v: AppView) => void;
  setActiveModel: (m: ModelType) => void;

  // Job creation cross-view navigation helper
  pendingJobId: string | null;
  setPendingJobId: (id: string | null) => void;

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

  // Notifications popover (controlled from Header)
  notifOpen: boolean;
  setNotifOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeView: 'overview',
  activeModel: 'protein_mpnn',
  setActiveView: (v) => set({ activeView: v, sidebarOpen: false }),
  setActiveModel: (m) => set({ activeModel: m }),

  pendingJobId: null,
  setPendingJobId: (id) => set({ pendingJobId: id }),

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

  notifOpen: false,
  setNotifOpen: (open) => set({ notifOpen: open }),
}));
