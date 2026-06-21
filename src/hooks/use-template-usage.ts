'use client';

/**
 * React hooks + Zustand store for template usage — favorites + recent
 * (Task 16-b).
 *
 * Mirrors the pattern of `hooks/use-saved-searches.ts`:
 *   - store is initialized lazily from localStorage via `loadTemplateUsage`
 *   - every mutation re-persists the full usage object to localStorage
 *   - `hydrated` flag guards against a flash of empty state on first mount
 *
 * Two cross-cutting concerns are surfaced via the store:
 *   - `toggleFavorite(id)` — add/remove a template id from `favoriteIds`
 *   - `addRecent(id)` — push a template id to the front of `recentIds`
 *     (capped at MAX_RECENT). Calling this with an id already at the front
 *     is a no-op.
 *
 * Files in this module are EXCLUSIVE to Task 16-b.
 */

import * as React from 'react';
import { create } from 'zustand';
import {
  bumpRecent,
  loadTemplateUsage,
  removeRecent as removeRecentLib,
  saveTemplateUsage,
  toggleFavorite,
  type TemplateUsage,
} from '@/lib/template-usage';
import { JOB_TEMPLATES, type JobTemplate } from '@/lib/foundry-data';

/** Look up a template by id (returns undefined if not found). */
function findTemplate(id: string): JobTemplate | undefined {
  return JOB_TEMPLATES.find((t) => t.id === id);
}

interface TemplateUsageState {
  usage: TemplateUsage;
  hydrated: boolean;
  /** Hydrate from localStorage. Safe to call multiple times; only the first
   *  call applies. */
  hydrate: () => void;
  /** Toggle a template id in/out of favorites. */
  toggleFavorite: (id: string) => void;
  /** Push a template id to the front of the recent list (capped). */
  addRecent: (id: string) => void;
  /** Remove a template id from the recent list (no-op if not present). (Task 20-a) */
  removeRecent: (id: string) => void;
}

export const useTemplateUsageStore = create<TemplateUsageState>((set, get) => ({
  usage: { favoriteIds: [], recentIds: [] },
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    set({ usage: loadTemplateUsage(), hydrated: true });
  },
  toggleFavorite: (id) => {
    const next = toggleFavorite(get().usage, id);
    saveTemplateUsage(next);
    set({ usage: next, hydrated: true });
  },
  addRecent: (id) => {
    const prev = get().usage;
    const next = bumpRecent(prev, id);
    // Skip the set() if nothing changed — avoids a needless re-render when
    // the same template is opened twice in a row.
    if (next.recentIds === prev.recentIds && next.favoriteIds === prev.favoriteIds) {
      return;
    }
    saveTemplateUsage(next);
    set({ usage: next, hydrated: true });
  },
  removeRecent: (id) => {
    const prev = get().usage;
    const next = removeRecentLib(prev, id);
    // removeRecent returns the same reference if nothing changed.
    if (next === prev) return;
    saveTemplateUsage(next);
    set({ usage: next, hydrated: true });
  },
}));

/**
 * Returns the raw `{ favoriteIds, recentIds }` state. Re-renders on any
 * change. Returns `{ favoriteIds: [], recentIds: [] }` until hydrated so
 * SSR + first paint match (avoids a flash of stale chips when the user has
 * cleared localStorage from another tab).
 */
export function useTemplateUsage(): TemplateUsage {
  const hydrated = useTemplateUsageStore((s) => s.hydrated);
  const usage = useTemplateUsageStore((s) => s.usage);
  React.useEffect(() => {
    useTemplateUsageStore.getState().hydrate();
  }, []);
  return hydrated ? usage : { favoriteIds: [], recentIds: [] };
}

/** Returns a stable callback that toggles a template id in favorites. */
export function useToggleFavorite(): (id: string) => void {
  return useTemplateUsageStore((s) => s.toggleFavorite);
}

/**
 * Returns a memoized predicate `isFavorite(id)` that returns true iff the
 * given id is in the user's favorites. Re-renders when the favorite set
 * changes (not on every recent bump).
 */
export function useIsFavorite(): (id: string) => boolean {
  const favoriteIds = useTemplateUsageStore((s) => s.usage.favoriteIds);
  const hydrated = useTemplateUsageStore((s) => s.hydrated);
  React.useEffect(() => {
    useTemplateUsageStore.getState().hydrate();
  }, []);
  return React.useCallback(
    (id: string) => hydrated && favoriteIds.includes(id),
    [favoriteIds, hydrated],
  );
}

/**
 * Returns a stable callback that records a recent template usage. Safe to
 * call repeatedly with the same id (no-op after the first).
 */
export function useAddRecent(): (id: string) => void {
  return useTemplateUsageStore((s) => s.addRecent);
}

/**
 * Returns a stable callback that removes a template id from the recent list.
 * No-op if the id wasn't in the list. (Task 20-a)
 */
export function useRemoveRecent(): (id: string) => void {
  return useTemplateUsageStore((s) => s.removeRecent);
}

/**
 * Returns the array of favorited `JobTemplate` objects (looked up from
 * `JOB_TEMPLATES` by id). Templates that no longer exist (stale id in
 * localStorage) are silently dropped. Re-renders when the favorite set
 * changes (not on every recent bump).
 */
export function useFavoriteTemplates(): JobTemplate[] {
  const favoriteIds = useTemplateUsageStore((s) => s.usage.favoriteIds);
  const hydrated = useTemplateUsageStore((s) => s.hydrated);
  React.useEffect(() => {
    useTemplateUsageStore.getState().hydrate();
  }, []);
  return React.useMemo(() => {
    if (!hydrated) return [];
    const out: JobTemplate[] = [];
    for (const id of favoriteIds) {
      const t = findTemplate(id);
      if (t) out.push(t);
    }
    return out;
  }, [favoriteIds, hydrated]);
}

/**
 * Returns the array of recently-used `JobTemplate` objects in
 * most-recent-first order. Templates that no longer exist are silently
 * dropped. Re-renders when the recent list changes.
 */
export function useRecentTemplates(): JobTemplate[] {
  const recentIds = useTemplateUsageStore((s) => s.usage.recentIds);
  const hydrated = useTemplateUsageStore((s) => s.hydrated);
  React.useEffect(() => {
    useTemplateUsageStore.getState().hydrate();
  }, []);
  return React.useMemo(() => {
    if (!hydrated) return [];
    const out: JobTemplate[] = [];
    for (const id of recentIds) {
      const t = findTemplate(id);
      if (t) out.push(t);
    }
    return out;
  }, [recentIds, hydrated]);
}
