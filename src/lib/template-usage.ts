/**
 * Template usage persistence — favorites + recent (Task 16-b)
 *
 * Persists two related pieces of per-user state to localStorage so the
 * Templates view can show recently opened templates and let users star
 * favorites for quick access. Mirrors the pattern of `lib/saved-searches.ts`
 * and `lib/preferences.ts`:
 *
 *   - SSR-safe (returns empty state when `window` is undefined)
 *   - validates every id (must be a string), dropping corrupt entries
 *   - silently ignores localStorage errors (private mode, quota)
 *   - de-duplicates both arrays so a buggy write can't grow forever
 *
 * Files in this module are EXCLUSIVE to Task 16-b.
 *
 * localStorage key: `foundry:template-usage`
 */

export interface TemplateUsage {
  /** Template IDs the user has starred. Order is insertion order (oldest first). */
  favoriteIds: string[];
  /** Template IDs the user has recently opened, most-recent first. */
  recentIds: string[];
}

/** Maximum number of recent template IDs to retain. Older entries are dropped. */
export const MAX_RECENT = 8;

const STORAGE_KEY = 'foundry:template-usage';

const EMPTY_USAGE: TemplateUsage = { favoriteIds: [], recentIds: [] };

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

/** De-duplicates a string array in place, preserving first-seen order. */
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

/**
 * Reads template usage from localStorage. Returns `{ favoriteIds: [],
 * recentIds: [] }` on the server, on any parse error, or if the key is
 * missing. Non-string entries are silently dropped; both arrays are
 * de-duplicated before returning.
 */
export function loadTemplateUsage(): TemplateUsage {
  if (typeof window === 'undefined') return { ...EMPTY_USAGE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_USAGE };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_USAGE };
    const o = parsed as Record<string, unknown>;
    let favoriteIds: string[] = [];
    let recentIds: string[] = [];
    if (Array.isArray(o.favoriteIds)) {
      favoriteIds = dedupe(o.favoriteIds.filter(isString));
    }
    if (Array.isArray(o.recentIds)) {
      recentIds = dedupe(o.recentIds.filter(isString));
    }
    return { favoriteIds, recentIds };
  } catch {
    return { ...EMPTY_USAGE };
  }
}

/**
 * Persists the full usage object to localStorage. No-op on the server.
 * Silently ignores localStorage errors (private mode, quota). Both arrays
 * are de-duplicated before writing so the on-disk shape is always clean.
 */
export function saveTemplateUsage(usage: TemplateUsage): void {
  if (typeof window === 'undefined') return;
  try {
    const clean: TemplateUsage = {
      favoriteIds: dedupe(usage.favoriteIds.filter(isString)),
      recentIds: dedupe(usage.recentIds.filter(isString)).slice(0, MAX_RECENT),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
}

/**
 * Returns a new `TemplateUsage` with the given id moved to the front of
 * `recentIds`. The list is capped at `MAX_RECENT` entries (oldest dropped).
 * Does not mutate the input.
 */
export function bumpRecent(usage: TemplateUsage, id: string): TemplateUsage {
  if (!isString(id) || id === '') return usage;
  const recentIds = [id, ...usage.recentIds.filter((x) => x !== id)].slice(
    0,
    MAX_RECENT,
  );
  return { favoriteIds: usage.favoriteIds, recentIds };
}

/**
 * Returns a new `TemplateUsage` with the given id removed from `recentIds`
 * (no-op if it wasn't present). Does not mutate the input. (Task 20-a)
 */
export function removeRecent(usage: TemplateUsage, id: string): TemplateUsage {
  if (!isString(id) || id === '') return usage;
  if (!usage.recentIds.includes(id)) return usage;
  return {
    favoriteIds: usage.favoriteIds,
    recentIds: usage.recentIds.filter((x) => x !== id),
  };
}

/**
 * Returns a new `TemplateUsage` with the given id toggled in `favoriteIds`.
 * Does not mutate the input.
 */
export function toggleFavorite(
  usage: TemplateUsage,
  id: string,
): TemplateUsage {
  if (!isString(id) || id === '') return usage;
  const has = usage.favoriteIds.includes(id);
  const favoriteIds = has
    ? usage.favoriteIds.filter((x) => x !== id)
    : [...usage.favoriteIds, id];
  return { favoriteIds, recentIds: usage.recentIds };
}
