'use client';

/**
 * PreferencesProvider (Task 14-d)
 *
 * Client-only provider that:
 * - on mount (useLayoutEffect, before paint to avoid FOUC) hydrates the
 *   preferences store from localStorage and applies the DOM custom properties
 *   + body classes.
 * - listens for cross-tab `storage` events so changes in one tab propagate
 *   to all others.
 * - listens for `prefers-reduced-motion` changes and folds the OS setting
 *   into the `reduceMotion` flag (only if the user hasn't explicitly opted
 *   out by enabling animations manually — we just reflect the OS here).
 *
 * Wraps children unchanged — no DOM output.
 */

import * as React from 'react';
import { usePreferencesStore } from '@/hooks/use-preferences';
import { applyPreferencesToDOM, loadPreferences, savePreferences } from '@/lib/preferences';

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const hydrate = usePreferencesStore((s) => s.hydrate);
  const setAll = usePreferencesStore((s) => s.setAll);
  const preferences = usePreferencesStore((s) => s.preferences);

  // Initial hydration — runs before paint so accent / density don't flash.
  React.useLayoutEffect(() => {
    hydrate();
  }, [hydrate]);

  // Cross-tab sync: if another tab updates localStorage, re-hydrate.
  React.useEffect(() => {
    function onStorage(ev: StorageEvent) {
      if (ev.key !== 'foundry:preferences') return;
      const next = loadPreferences();
      setAll(next);
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setAll]);

  // Reflect OS prefers-reduced-motion into the `reduceMotion` flag.
  // We don't overwrite the user's explicit setting — only when the OS
  // signals reduce, we set it true; when OS signals no-reduce, we leave
  // the user's choice intact (don't force it false).
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      const osReduce = mql.matches;
      const current = loadPreferences();
      if (osReduce && !current.reduceMotion) {
        const next = { ...current, reduceMotion: true };
        savePreferences(next);
        applyPreferencesToDOM(next);
        setAll(next);
      }
    };
    onChange();
    if (mql.addEventListener) {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    // Safari < 14 fallback
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, [setAll]);

  // Re-apply DOM whenever preferences change (covers programmatic updates
  // that bypass the store's update path — defensive, normally a no-op).
  React.useEffect(() => {
    applyPreferencesToDOM(preferences);
  }, [preferences]);

  return <>{children}</>;
}
