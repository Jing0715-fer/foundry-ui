'use client';

/**
 * React hooks + Zustand store for saved searches / smart filters (Task 15-a).
 *
 * Mirrors the pattern of `hooks/use-preferences.ts`:
 *   - store is initialized lazily from localStorage via `loadSavedSearches`
 *   - every mutation re-persists the full list to localStorage
 *   - `hydrated` flag guards against a flash of empty state on first mount
 *
 * In addition to the standard CRUD surface, the store tracks the most
 * recently *applied* search via `appliedSearch` + `appliedNonce`. The Jobs
 * view subscribes to `appliedNonce` via `useAppliedSavedSearchNonce()` and
 * updates its local filter state in a ref-guarded effect when the nonce
 * changes — this is how `useApplySavedSearch()` can "set jobs view filters"
 * without the hook knowing about the Jobs view's local state.
 *
 * Files in this module are EXCLUSIVE to Task 15-a.
 */

import * as React from 'react';
import { create } from 'zustand';
import {
  deleteSavedSearch,
  generateSavedSearchId,
  loadSavedSearches,
  saveSavedSearch,
  updateSavedSearch,
  type SavedSearch,
} from '@/lib/saved-searches';

interface SavedSearchesState {
  searches: SavedSearch[];
  hydrated: boolean;
  /** The most recently applied search (set via `apply`). */
  appliedSearch: SavedSearch | null;
  /** A monotonically increasing counter bumped every time `apply` is called.
   *  The Jobs view watches this number (via a ref) to detect new applies
   *  without false-firing when the same search is re-applied. */
  appliedNonce: number;
  /** Hydrate from localStorage. Safe to call multiple times; only the first
   *  call applies. */
  hydrate: () => void;
  /** Add a new saved search (generates id + createdAt). */
  add: (input: Omit<SavedSearch, 'id' | 'createdAt'>) => void;
  /** Delete a saved search by id. */
  remove: (id: string) => void;
  /** Merge a partial patch into an existing saved search. */
  update: (id: string, patch: Partial<SavedSearch>) => void;
  /** Mark a search as applied (bumps appliedNonce). */
  apply: (search: SavedSearch) => void;
}

export const useSavedSearchesStore = create<SavedSearchesState>((set, get) => ({
  searches: [],
  hydrated: false,
  appliedSearch: null,
  appliedNonce: 0,
  hydrate: () => {
    if (get().hydrated) return;
    set({ searches: loadSavedSearches(), hydrated: true });
  },
  add: (input) => {
    const next: SavedSearch = {
      ...input,
      id: generateSavedSearchId(),
      createdAt: new Date().toISOString(),
    };
    saveSavedSearch(next);
    set((s) => ({ searches: [...s.searches, next], hydrated: true }));
  },
  remove: (id) => {
    deleteSavedSearch(id);
    set((s) => ({
      searches: s.searches.filter((x) => x.id !== id),
      hydrated: true,
      // Clear the applied pointer if the applied search was just deleted.
      appliedSearch: s.appliedSearch?.id === id ? null : s.appliedSearch,
    }));
  },
  update: (id, patch) => {
    updateSavedSearch(id, patch);
    set((s) => ({
      searches: s.searches.map((x) =>
        x.id === id ? { ...x, ...patch, id: x.id } : x,
      ),
      hydrated: true,
    }));
  },
  apply: (search) => {
    set((s) => ({
      appliedSearch: search,
      appliedNonce: s.appliedNonce + 1,
    }));
  },
}));

/** Returns the current list of saved searches. Re-renders on any change. */
export function useSavedSearches(): SavedSearch[] {
  const hydrated = useSavedSearchesStore((s) => s.hydrated);
  const searches = useSavedSearchesStore((s) => s.searches);
  // Hydrate on first client render. Safe to call repeatedly — the store
  // short-circuits after the first successful hydration.
  React.useEffect(() => {
    useSavedSearchesStore.getState().hydrate();
  }, []);
  // Until hydrated, return [] so SSR + first paint match (avoids a flash of
  // stale chips when the user has cleared their localStorage from another tab).
  return hydrated ? searches : [];
}

/** Returns a stable callback that adds a new saved search. */
export function useAddSavedSearch(): (
  search: Omit<SavedSearch, 'id' | 'createdAt'>,
) => void {
  return useSavedSearchesStore((s) => s.add);
}

/** Returns a stable callback that deletes a saved search by id. */
export function useDeleteSavedSearch(): (id: string) => void {
  return useSavedSearchesStore((s) => s.remove);
}

/** Returns a stable callback that merges a partial patch into a saved search. */
export function useUpdateSavedSearch(): (
  id: string,
  patch: Partial<SavedSearch>,
) => void {
  return useSavedSearchesStore((s) => s.update);
}

/**
 * Returns a stable callback that marks a saved search as "applied". The
 * Jobs view subscribes to `useAppliedSavedSearchNonce()` + `useAppliedSearch()`
 * and updates its local filter state when the nonce bumps.
 */
export function useApplySavedSearch(): (search: SavedSearch) => void {
  return useSavedSearchesStore((s) => s.apply);
}

/**
 * Returns the current applied-search nonce. Bumps every time a saved search
 * is applied (even if it's the same one). The Jobs view uses this to detect
 * new applies without false-firing on re-renders.
 */
export function useAppliedSavedSearchNonce(): number {
  return useSavedSearchesStore((s) => s.appliedNonce);
}

/** Returns the most recently applied saved search (or null). */
export function useAppliedSearch(): SavedSearch | null {
  return useSavedSearchesStore((s) => s.appliedSearch);
}

/** Returns true once the store has been hydrated from localStorage. */
export function useSavedSearchesHydrated(): boolean {
  return useSavedSearchesStore((s) => s.hydrated);
}
