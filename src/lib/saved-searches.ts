/**
 * Saved Searches / Smart Filters persistence (Task 15-a)
 *
 * Persists user-defined "smart filter" combinations (search query + status +
 * model type + sort) to localStorage so they can be re-applied to the Jobs
 * view with a single click. Mirrors the pattern of `lib/preferences.ts`:
 *
 *   - SSR-safe (returns [] when window is undefined)
 *   - validates each field, dropping corrupt entries rather than throwing
 *   - silently ignores localStorage errors (private mode, quota)
 *
 * Files in this module are EXCLUSIVE to Task 15-a.
 *
 * localStorage key: `foundry:saved-searches`
 */

export type SavedSearchSortDir = 'asc' | 'desc';

/** Allowed sort keys — kept loose (string) for forward-compat, but we validate
 *  against a known set so unknown keys (e.g. from an older schema) are dropped. */
export const SAVED_SEARCH_SORT_KEYS = new Set<string>([
  'createdAt',
  'updatedAt',
  'title',
  'status',
  'modelType',
  'progress',
]);

/** Allowed lucide icon names for the chip icon picker. */
export const SAVED_SEARCH_ICONS = [
  'Star',
  'Heart',
  'Bookmark',
  'Flag',
  'Pin',
] as const;
export type SavedSearchIcon = (typeof SAVED_SEARCH_ICONS)[number];

/** Allowed chart-N color tokens. */
export const SAVED_SEARCH_COLORS = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
] as const;
export type SavedSearchColor = (typeof SAVED_SEARCH_COLORS)[number];

export interface SavedSearch {
  id: string; // uuid
  name: string; // user-friendly name
  query: string; // search text
  status: string; // 'all' | 'completed' | 'failed' | etc.
  modelType: string; // 'all' | 'rfd3' | 'rf3' | etc.
  sortBy: string; // current sort key
  sortDir: SavedSearchSortDir;
  createdAt: string; // ISO timestamp
  icon?: string; // optional lucide icon name (one of SAVED_SEARCH_ICONS)
  color?: string; // optional accent color (chart-1..5)
}

const STORAGE_KEY = 'foundry:saved-searches';

const ICON_SET = new Set<string>(SAVED_SEARCH_ICONS);
const COLOR_SET = new Set<string>(SAVED_SEARCH_COLORS);

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

function isSortDir(v: unknown): v is SavedSearchSortDir {
  return v === 'asc' || v === 'desc';
}

/**
 * Validates a single parsed object as a SavedSearch. Returns null if any
 * required field is missing or has the wrong type; optional fields (icon,
 * color) are dropped if they fail validation.
 */
function validateSearch(v: unknown): SavedSearch | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (
    !isString(o.id) ||
    !isString(o.name) ||
    !isString(o.query) ||
    !isString(o.status) ||
    !isString(o.modelType) ||
    !isString(o.sortBy) ||
    !isSortDir(o.sortDir) ||
    !isString(o.createdAt)
  ) {
    return null;
  }
  // sortBy is permissive — allow any string for forward-compat, but log nothing.
  // (We accept unknown sort keys at load time so a future schema change doesn't
  // wipe user data; the UI just falls back to "createdAt" when applying.)
  const out: SavedSearch = {
    id: o.id,
    name: o.name.trim().slice(0, 80),
    query: o.query,
    status: o.status,
    modelType: o.modelType,
    sortBy: SAVED_SEARCH_SORT_KEYS.has(o.sortBy) ? o.sortBy : 'createdAt',
    sortDir: o.sortDir,
    createdAt: o.createdAt,
  };
  if (isString(o.icon) && ICON_SET.has(o.icon)) out.icon = o.icon;
  if (isString(o.color) && COLOR_SET.has(o.color)) out.color = o.color;
  return out;
}

/**
 * Reads saved searches from localStorage. Returns [] on the server, on any
 * parse error, or if the key is missing. Corrupt entries are silently
 * dropped — the rest are returned.
 */
export function loadSavedSearches(): SavedSearch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedSearch[] = [];
    for (const entry of parsed) {
      const valid = validateSearch(entry);
      if (valid) out.push(valid);
    }
    // De-duplicate by id (last-wins) — protects against accidental dupes from
    // older buggy writes.
    const seen = new Map<string, SavedSearch>();
    for (const s of out) seen.set(s.id, s);
    return Array.from(seen.values()).sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt),
    );
  } catch {
    return [];
  }
}

/**
 * Persists the full list of saved searches. No-op on the server. Silently
 * ignores localStorage errors (private mode, quota).
 */
function persistAll(searches: SavedSearch[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(searches));
  } catch {
    // ignore
  }
}

/**
 * Generates a RFC4122 v4 UUID. Uses crypto.randomUUID when available (all
 * modern browsers + Node 19+), falls back to a Math.random-based impl.
 */
export function generateSavedSearchId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  // Fallback (older browsers / SSR-only test harnesses)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Appends a saved search to localStorage. The caller is responsible for
 * supplying a valid `id` (use `generateSavedSearchId()`) and `createdAt`
 * (use `new Date().toISOString()`). If a search with the same id already
 * exists, it is replaced (upsert). Invalid payloads are silently ignored.
 */
export function saveSavedSearch(search: SavedSearch): void {
  const valid = validateSearch(search);
  if (!valid) return;
  const all = loadSavedSearches();
  const idx = all.findIndex((s) => s.id === valid.id);
  if (idx === -1) {
    all.push(valid);
  } else {
    all[idx] = valid;
  }
  persistAll(all);
}

/**
 * Removes a saved search by id. No-op if not found.
 */
export function deleteSavedSearch(id: string): void {
  const all = loadSavedSearches();
  const next = all.filter((s) => s.id !== id);
  if (next.length === all.length) return;
  persistAll(next);
}

/**
 * Merges a partial patch into an existing saved search (matched by id).
 * No-op if not found. Invalid fields in the patch are ignored.
 */
export function updateSavedSearch(
  id: string,
  patch: Partial<SavedSearch>,
): void {
  const all = loadSavedSearches();
  const idx = all.findIndex((s) => s.id === id);
  if (idx === -1) return;
  const merged: SavedSearch = { ...all[idx], ...patch, id: all[idx].id };
  // Re-validate: drop invalid optional fields, fall back sortDir/sortBy.
  const valid = validateSearch(merged);
  if (!valid) return;
  all[idx] = valid;
  persistAll(all);
}

/**
 * Compares a SavedSearch's filter fields against the current Jobs view filter
 * state. Returns true iff every field matches exactly (query is compared
 * case-insensitively after trim; status/modelType/sortBy/sortDir are strict
 * equality). Used by the SavedSearchesBar to highlight the "active" chip.
 */
export function matchesCurrentFilters(
  search: SavedSearch,
  current: {
    query: string;
    status: string;
    modelType: string;
    sortBy: string;
    sortDir: SavedSearchSortDir;
  },
): boolean {
  return (
    search.query.trim().toLowerCase() === current.query.trim().toLowerCase() &&
    search.status === current.status &&
    search.modelType === current.modelType &&
    search.sortBy === current.sortBy &&
    search.sortDir === current.sortDir
  );
}
