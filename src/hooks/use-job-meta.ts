'use client';

/**
 * use-job-meta.ts (Task 19-c)
 *
 * React hook + zustand store for the per-job "Tags & Notes" feature.
 * Mirrors the `use-preferences.ts` / `use-activity-feed.ts` pattern:
 * a single store created via `create(...)`, with selector hooks for
 * fine-grained subscriptions.
 *
 * The store keeps an in-memory mirror of every job's `JobMeta` so the
 * Tags input autocomplete (`useAllTags`) can recompute on every mutation
 * without re-reading localStorage. Mutations go through the lib helpers
 * (`addTag`, `removeTag`, `setNote`, `deleteJobMeta`), which persist to
 * localStorage; the store then reflects the returned new meta.
 *
 * Files in this module are EXCLUSIVE to Task 19-c.
 */

import * as React from 'react';
import { create } from 'zustand';
import {
  addTag as addTagLib,
  deleteJobMeta,
  getAllTags,
  loadAllJobMeta,
  removeTag as removeTagLib,
  setNote as setNoteLib,
  togglePin as togglePinLib,
  isPinned,
  type JobMeta,
} from '@/lib/job-meta';

interface JobMetaState {
  /** Map<jobId, JobMeta> mirroring everything in localStorage. */
  metaByJobId: Map<string, JobMeta>;
  /** Aggregated tag counts, sorted by count desc then alpha. */
  allTags: { tag: string; count: number }[];
  /** True once `hydrate()` has run, so consumers can skip the first render. */
  hydrated: boolean;

  /** Load all job meta from localStorage + recompute allTags. Safe to call multiple times. */
  hydrate: () => void;
  /** Append a tag to a job (no-op if already present). Persists + updates state. */
  addTag: (jobId: string, tag: string) => void;
  /** Remove a tag from a job (case-insensitive). Persists + updates state. */
  removeTag: (jobId: string, tag: string) => void;
  /** Replace a job's note. Persists + updates state. */
  setNote: (jobId: string, note: string) => void;
  /**
   * Task 20-b — flip a job's `pinned` flag. Persists + updates state.
   * Used by the Pin button in the Jobs list rows + JobDetail header.
   */
  togglePin: (jobId: string) => void;
  /** Delete a job's meta entirely. Persists + updates state. */
  clearMeta: (jobId: string) => void;
}

/** Recompute the allTags aggregation from a meta map. Pure helper. */
function computeAllTags(metaByJobId: Map<string, JobMeta>): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  const displayCasing = new Map<string, string>();
  for (const meta of metaByJobId.values()) {
    for (const tag of meta.tags) {
      const key = tag.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (!displayCasing.has(key)) displayCasing.set(key, tag);
    }
  }
  const rows = Array.from(counts.entries()).map(([key, count]) => ({
    tag: displayCasing.get(key) ?? key,
    count,
  }));
  rows.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag, undefined, { sensitivity: 'base' });
  });
  return rows;
}

export const useJobMetaStore = create<JobMetaState>((set, get) => ({
  metaByJobId: new Map(),
  allTags: [],
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const metaByJobId = loadAllJobMeta();
    set({ metaByJobId, allTags: computeAllTags(metaByJobId), hydrated: true });
  },

  addTag: (jobId, tag) => {
    const next = addTagLib(jobId, tag);
    set((s) => {
      const metaByJobId = new Map(s.metaByJobId);
      metaByJobId.set(jobId, next);
      return { metaByJobId, allTags: computeAllTags(metaByJobId) };
    });
  },

  removeTag: (jobId, tag) => {
    const next = removeTagLib(jobId, tag);
    set((s) => {
      const metaByJobId = new Map(s.metaByJobId);
      metaByJobId.set(jobId, next);
      return { metaByJobId, allTags: computeAllTags(metaByJobId) };
    });
  },

  setNote: (jobId, note) => {
    const next = setNoteLib(jobId, note);
    set((s) => {
      const metaByJobId = new Map(s.metaByJobId);
      metaByJobId.set(jobId, next);
      // Note changes don't affect allTags, but recomputing is cheap
      // (only iterates existing tags) and keeps the code path uniform.
      return { metaByJobId, allTags: computeAllTags(metaByJobId) };
    });
  },

  // Task 20-b — toggle a job's pinned flag. The store update mirrors
  // the addTag/removeTag pattern: persist via the lib helper, then
  // swap the meta entry in the immutable Map copy. allTags doesn't
  // change (pinned isn't a tag), but recomputing is a cheap no-op.
  togglePin: (jobId) => {
    const next = togglePinLib(jobId);
    set((s) => {
      const metaByJobId = new Map(s.metaByJobId);
      metaByJobId.set(jobId, next);
      return { metaByJobId, allTags: computeAllTags(metaByJobId) };
    });
  },

  clearMeta: (jobId) => {
    deleteJobMeta(jobId);
    set((s) => {
      const metaByJobId = new Map(s.metaByJobId);
      metaByJobId.delete(jobId);
      return { metaByJobId, allTags: computeAllTags(metaByJobId) };
    });
  },
}));

/**
 * Returns the JobMeta for a specific job (or null if the user hasn't
 * added any tags/notes yet). Re-renders whenever that job's meta
 * changes. Also triggers `hydrate()` on mount so the value is fresh.
 */
export function useJobMeta(jobId: string): JobMeta | null {
  const meta = useJobMetaStore((s) => s.metaByJobId.get(jobId));
  const hydrate = useJobMetaStore((s) => s.hydrate);
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);
  return meta ?? null;
}

/** Returns the aggregated tag list (sorted by count desc, then alpha). */
export function useAllTags(): { tag: string; count: number }[] {
  const allTags = useJobMetaStore((s) => s.allTags);
  const hydrate = useJobMetaStore((s) => s.hydrate);
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);
  return allTags;
}

/**
 * Returns a stable actions object with the mutation methods.
 * Drop-in for child components that need to dispatch changes without
 * subscribing to the meta state itself.
 */
export function useJobMetaActions(): Pick<
  JobMetaState,
  'addTag' | 'removeTag' | 'setNote' | 'togglePin' | 'clearMeta' | 'hydrate'
> {
  const addTag = useJobMetaStore((s) => s.addTag);
  const removeTag = useJobMetaStore((s) => s.removeTag);
  const setNote = useJobMetaStore((s) => s.setNote);
  const togglePin = useJobMetaStore((s) => s.togglePin);
  const clearMeta = useJobMetaStore((s) => s.clearMeta);
  const hydrate = useJobMetaStore((s) => s.hydrate);
  return React.useMemo(
    () => ({ addTag, removeTag, setNote, togglePin, clearMeta, hydrate }),
    [addTag, removeTag, setNote, togglePin, clearMeta, hydrate],
  );
}

/**
 * Task 20-b — selector hook returning whether a specific job is
 * pinned. Returns `false` when there's no meta entry or when the
 * `pinned` field is missing/falsy (preserves backward compat with
 * Task 19-c entries that don't have the field). Triggers `hydrate()`
 * on mount so the value is fresh after a page reload.
 */
export function useJobMetaPinned(jobId: string): boolean {
  const pinned = useJobMetaStore((s) => isPinned(s.metaByJobId.get(jobId)));
  const hydrate = useJobMetaStore((s) => s.hydrate);
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);
  return pinned;
}

/**
 * Task 20-b — selector hook returning the set of jobIds that are
 * currently pinned. The Set is rebuilt (via useMemo) only when the
 * `metaByJobId` Map reference changes — which happens exactly when a
 * meta mutation occurs (each mutation swaps the Map for an immutable
 * copy). Subscribing directly to the Map (rather than computing the
 * Set inside the selector) avoids the "getSnapshot should be cached"
 * infinite-loop trap: returning a fresh `new Set()` from a zustand
 * selector on every read breaks `useSyncExternalStore`'s referential-
 * equality check, which React treats as a state change and re-renders
 * forever. Triggers `hydrate()` on mount.
 *
 * Used by the Jobs view to drive the pinned-first sort comparator
 * without subscribing each individual list row to the store.
 */
export function usePinnedJobIds(): Set<string> {
  const metaByJobId = useJobMetaStore((s) => s.metaByJobId);
  const hydrate = useJobMetaStore((s) => s.hydrate);
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);
  return React.useMemo(() => {
    const out = new Set<string>();
    for (const [id, meta] of metaByJobId) {
      if (isPinned(meta)) out.add(id);
    }
    return out;
  }, [metaByJobId]);
}

/**
 * Convenience helper for tests / non-React consumers: read the latest
 * aggregated tag list directly from localStorage. Mirrors the lib-level
 * `getAllTags()` (kept here so callers don't have to import two modules).
 */
export function readAllTagsFromStorage(): { tag: string; count: number }[] {
  return getAllTags();
}
