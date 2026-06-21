'use client';

/**
 * React hook + Zustand store for user preferences (Task 14-d).
 *
 * The store is initialized lazily from localStorage (via `loadPreferences`).
 * On every update, it persists to localStorage and re-applies the DOM CSS
 * variables / body classes (so accent / density / font-size changes are
 * reflected instantly without a re-render of the provider).
 */

import * as React from 'react';
import { create } from 'zustand';
import {
  DEFAULT_PREFERENCES,
  applyPreferencesToDOM,
  loadPreferences,
  savePreferences,
  type UserPreferences,
} from '@/lib/preferences';

interface PreferencesState {
  preferences: UserPreferences;
  hydrated: boolean;
  /** Hydrate from localStorage. Safe to call multiple times; only first call applies. */
  hydrate: () => void;
  /** Merge a partial patch into the current preferences, persist, and apply to DOM. */
  update: (patch: Partial<UserPreferences>) => void;
  /** Replace all preferences with defaults, persist, and apply to DOM. */
  reset: () => void;
  /** Replace all preferences (used by the provider on mount). */
  setAll: (prefs: UserPreferences) => void;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: { ...DEFAULT_PREFERENCES },
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    const loaded = loadPreferences();
    applyPreferencesToDOM(loaded);
    set({ preferences: loaded, hydrated: true });
  },
  update: (patch) => {
    const next = { ...get().preferences, ...patch };
    savePreferences(next);
    applyPreferencesToDOM(next);
    set({ preferences: next, hydrated: true });
  },
  reset: () => {
    const next = { ...DEFAULT_PREFERENCES };
    savePreferences(next);
    applyPreferencesToDOM(next);
    set({ preferences: next, hydrated: true });
  },
  setAll: (prefs) => {
    savePreferences(prefs);
    applyPreferencesToDOM(prefs);
    set({ preferences: prefs, hydrated: true });
  },
}));

/** Returns the current user preferences. Re-renders on any change. */
export function usePreferences(): UserPreferences {
  return usePreferencesStore((s) => s.preferences);
}

/**
 * Returns a stable callback that merges a partial patch into the current
 * preferences. Automatically persists and re-applies the DOM.
 */
export function useUpdatePreferences(): (patch: Partial<UserPreferences>) => void {
  return usePreferencesStore((s) => s.update);
}

/** Returns a stable callback that resets preferences to defaults. */
export function useResetPreferences(): () => void {
  return usePreferencesStore((s) => s.reset);
}

/**
 * Returns `true` once the store has been hydrated from localStorage. Useful
 * for the provider / settings page to avoid a flash of default values.
 */
export function usePreferencesHydrated(): boolean {
  return usePreferencesStore((s) => s.hydrated);
}
