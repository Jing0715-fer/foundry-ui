/**
 * Preferences Bundle — export / import (Task 18-c)
 *
 * Bundles every per-user Foundry UI state that lives in localStorage into a
 * single JSON file so users can back up, share, or migrate their setup
 * between browsers / machines. The bundle is a typed, versioned document:
 *
 *   {
 *     "version": 1,
 *     "exportedAt": "<ISO timestamp>",
 *     "preferences": { ...UserPreferences },
 *     "favorites":   ["template-id", ...],
 *     "recents":     ["template-id", ...],
 *     "savedSearches":[ { ...SavedSearch }, ... ],
 *     "foundryTourCompleted": true
 *   }
 *
 * Sources of truth (all keyed under `foundry:*` in localStorage):
 *   - `foundry:preferences`      → lib/preferences.ts (UserPreferences)
 *   - `foundry:template-usage`   → lib/template-usage.ts (favorites + recents)
 *   - `foundry:saved-searches`   → lib/saved-searches.ts (SavedSearch[])
 *   - `foundry:tour:completed`   → 'true' once the onboarding tour finishes
 *
 * All reads are wrapped in try/catch so this works in private mode / SSR
 * (where `window` is undefined). All writes use the same defensive pattern.
 *
 * Files in this module are EXCLUSIVE to Task 18-c.
 */

import type { SavedSearch } from '@/lib/saved-searches';
import type { UserPreferences } from '@/lib/preferences';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import { exportTimestamp } from '@/lib/export-utils';

/** Current bundle schema version. Bump + add a migration step on breaking change. */
export const BUNDLE_VERSION = 1;

/**
 * Top-level shape of a serialized preferences bundle. The `version` field
 * lets us add forward / backward migration logic later without breaking
 * older exports.
 */
export interface PreferencesBundle {
  version: 1;
  exportedAt: string; // ISO timestamp (new Date().toISOString())
  preferences: UserPreferences;
  favorites: string[];
  recents: string[];
  savedSearches: SavedSearch[];
  foundryTourCompleted: boolean;
}

// ---------------------------------------------------------------------------
// localStorage keys (mirrored here so the bundle layer is the single source
// of truth for which keys belong to "user state" — centralizes reset logic).
// ---------------------------------------------------------------------------

const TEMPLATE_USAGE_KEY = 'foundry:template-usage';
const SAVED_SEARCHES_KEY = 'foundry:saved-searches';
const TOUR_COMPLETED_KEY = 'foundry:tour:completed';
/** Every localStorage key that participates in the bundle / reset-everything. */
export const BUNDLE_LOCALSTORAGE_KEYS = [
  'foundry:preferences',
  TEMPLATE_USAGE_KEY,
  SAVED_SEARCHES_KEY,
  TOUR_COMPLETED_KEY,
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function safeReadJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJSON(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function isStringArray(v: unknown): v is string[] {
  if (!Array.isArray(v)) return false;
  return v.every((x) => typeof x === 'string');
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

/**
 * Collects every per-user piece of state from localStorage into a single
 * PreferencesBundle. Never throws — missing / corrupt entries fall back to
 * empty / default values. Safe to call on the server (returns a bundle with
 * defaults + empty arrays).
 */
export function buildPreferencesBundle(): PreferencesBundle {
  const preferences = loadPreferences();

  const usage = safeReadJSON<{
    favoriteIds?: unknown;
    recentIds?: unknown;
  }>(TEMPLATE_USAGE_KEY, { favoriteIds: [], recentIds: [] });
  const favorites = isStringArray(usage.favoriteIds) ? usage.favoriteIds : [];
  const recents = isStringArray(usage.recentIds) ? usage.recentIds : [];

  const savedRaw = safeReadJSON<unknown>(SAVED_SEARCHES_KEY, []);
  const savedSearches: SavedSearch[] = Array.isArray(savedRaw)
    ? savedRaw.filter(
        (s): s is SavedSearch =>
          isObject(s) &&
          typeof s.id === 'string' &&
          typeof s.name === 'string',
      )
    : [];

  let foundryTourCompleted = false;
  if (typeof window !== 'undefined') {
    try {
      foundryTourCompleted = window.localStorage.getItem(TOUR_COMPLETED_KEY) === 'true';
    } catch {
      foundryTourCompleted = false;
    }
  }

  return {
    version: BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    preferences,
    favorites,
    recents,
    savedSearches,
    foundryTourCompleted,
  };
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

/**
 * Builds the current bundle and triggers a JSON download in the browser.
 * Filename format: `foundry-preferences-YYYY-MM-DD-HHmm.json`. Throws on
 * failure (e.g. browser blocked the download) so the caller can surface a
 * toast. No-op on the server.
 */
export function downloadPreferencesBundle(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Downloads are only available in the browser.');
  }
  try {
    const bundle = buildPreferencesBundle();
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `foundry-preferences-${exportTimestamp()}.json`;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Defer revoke so the browser has time to actually dispatch the download.
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }, 0);
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Failed to export preferences: ${err.message}`
        : 'Failed to export preferences.',
    );
  }
}

// ---------------------------------------------------------------------------
// Validate
// ---------------------------------------------------------------------------

/**
 * Type guard that confirms a parsed value matches the PreferencesBundle
 * shape. Used by `importPreferencesBundle` and exposed for callers that
 * want to validate without writing (e.g. a preview dialog).
 */
export function validateBundleStructure(parsed: unknown): parsed is PreferencesBundle {
  if (!isObject(parsed)) return false;
  if (parsed.version !== BUNDLE_VERSION) return false;
  if (typeof parsed.exportedAt !== 'string') return false;
  if (!isObject(parsed.preferences)) return false;
  if (!isStringArray(parsed.favorites)) return false;
  if (!isStringArray(parsed.recents)) return false;
  if (!Array.isArray(parsed.savedSearches)) return false;
  if (typeof parsed.foundryTourCompleted !== 'boolean') return false;
  return parsed.savedSearches.every(
    (s) => isObject(s) && typeof s.id === 'string' && typeof s.name === 'string',
  );
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface ImportResult {
  success: boolean;
  error?: string;
  summary?: {
    preferences: boolean;
    favorites: number;
    recents: number;
    savedSearches: number;
  };
}

/**
 * Parses + validates + applies a previously-exported bundle JSON string.
 *
 * Merge semantics (matches the Settings UI copy):
 *   - preferences   → REPLACED wholesale (then re-applied to the DOM)
 *   - favorites     → MERGED with existing favorites (union, de-duped,
 *                     bundle order comes last so existing stars stay first)
 *   - recents       → MERGED with existing recents (union, de-duped,
 *                     capped at MAX_RECENT entries from `template-usage`)
 *   - savedSearches → REPLACED if the bundle contains ANY (an empty array
 *                     in the bundle leaves existing searches untouched so
 *                     users don't accidentally nuke their saved searches
 *                     by importing a near-empty bundle)
 *   - tour flag     → set to `true` if the bundle says so; left untouched
 *                     otherwise (never re-arms the tour on import)
 *
 * Returns a summary with counts on success, or `{ success: false, error }`
 * on failure (never throws — caller surfaces the toast).
 */
export function importPreferencesBundle(jsonString: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { success: false, error: 'File is not valid JSON.' };
  }

  if (!validateBundleStructure(parsed)) {
    return {
      success: false,
      error:
        'File does not match the expected preferences bundle shape (version, preferences, favorites, recents, savedSearches).',
    };
  }

  try {
    // --- preferences (replace wholesale) ---
    // `loadPreferences` already merges with defaults + validates each field,
    // so passing the bundle's preferences through it strips any unknown keys.
    const cleaned = loadPreferencesFromObject(parsed.preferences);
    savePreferences(cleaned);

    // --- favorites + recents (merge) ---
    const existing = safeReadJSON<{
      favoriteIds?: unknown;
      recentIds?: unknown;
    }>(TEMPLATE_USAGE_KEY, { favoriteIds: [], recentIds: [] });
    const existingFav = isStringArray(existing.favoriteIds) ? existing.favoriteIds : [];
    const existingRec = isStringArray(existing.recentIds) ? existing.recentIds : [];

    const mergedFav = dedupe([...existingFav, ...parsed.favorites]);
    const mergedRec = dedupe([...existingRec, ...parsed.recents]).slice(0, 8);
    safeWriteJSON(TEMPLATE_USAGE_KEY, {
      favoriteIds: mergedFav,
      recentIds: mergedRec,
    });

    // --- saved searches (replace only if bundle has any) ---
    let savedSearchCount = 0;
    if (parsed.savedSearches.length > 0) {
      safeWriteJSON(SAVED_SEARCHES_KEY, parsed.savedSearches);
      savedSearchCount = parsed.savedSearches.length;
    } else if (typeof window !== 'undefined') {
      // Preserve existing count for the summary even when we don't overwrite.
      const existingSearches = safeReadJSON<unknown[]>(SAVED_SEARCHES_KEY, []);
      savedSearchCount = Array.isArray(existingSearches) ? existingSearches.length : 0;
    }

    // --- tour flag (set true, never re-arm) ---
    if (parsed.foundryTourCompleted && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(TOUR_COMPLETED_KEY, 'true');
      } catch {
        // ignore
      }
    }

    return {
      success: true,
      summary: {
        preferences: true,
        favorites: mergedFav.length,
        recents: mergedRec.length,
        savedSearches: savedSearchCount,
      },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? `Import failed: ${err.message}`
          : 'Import failed unexpectedly.',
    };
  }
}

/** Re-uses `loadPreferences`'s validation by round-tripping through JSON. */
function loadPreferencesFromObject(obj: unknown): UserPreferences {
  if (typeof window === 'undefined') {
    // On the server we can't re-read via localStorage; fall back to defaults.
    return loadPreferences();
  }
  try {
    const key = 'foundry:preferences';
    const prev = window.localStorage.getItem(key) ?? '';
    window.localStorage.setItem(key, JSON.stringify(obj));
    const out = loadPreferences();
    // Restore the original so savePreferences() can write the cleaned version.
    window.localStorage.setItem(key, prev);
    return out;
  } catch {
    return loadPreferences();
  }
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of arr) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Reset everything
// ---------------------------------------------------------------------------

/**
 * Clears every `foundry:*` key that participates in the bundle. Used by the
 * "Reset everything" button in the Settings UI. No-op on the server.
 */
export function clearAllFoundryLocalStorage(): void {
  if (typeof window === 'undefined') return;
  for (const key of BUNDLE_LOCALSTORAGE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}

/**
 * Convenience: returns the current counts shown in the export section's
 * "Includes: ..." summary line. SSR-safe (returns zeros on the server).
 */
export function getCurrentBundleCounts(): {
  favorites: number;
  recents: number;
  savedSearches: number;
} {
  const usage = safeReadJSON<{
    favoriteIds?: unknown;
    recentIds?: unknown;
  }>(TEMPLATE_USAGE_KEY, { favoriteIds: [], recentIds: [] });
  const favorites = isStringArray(usage.favoriteIds) ? usage.favoriteIds.length : 0;
  const recents = isStringArray(usage.recentIds) ? usage.recentIds.length : 0;
  const savedRaw = safeReadJSON<unknown[]>(SAVED_SEARCHES_KEY, []);
  const savedSearches = Array.isArray(savedRaw) ? savedRaw.length : 0;
  return { favorites, recents, savedSearches };
}
