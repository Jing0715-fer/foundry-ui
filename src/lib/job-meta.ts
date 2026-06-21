/**
 * job-meta.ts (Task 19-c)
 *
 * Pure storage + validation helpers for per-job user annotations
 * (tags + a free-text note). No React, no zustand — those live in
 * `src/hooks/use-job-meta.ts`. Mirrors the `lib/preferences.ts` ↔
 * `hooks/use-preferences.ts` and `lib/activity-feed.ts` ↔
 * `hooks/use-activity-feed.ts` split established in earlier rounds.
 *
 * localStorage key layout: one entry per job, keyed
 *   `foundry:job-meta:${jobId}`
 * Each entry is a JSON-serialized `JobMeta` object.
 *
 * Files in this module are EXCLUSIVE to Task 19-c.
 */

/** Maximum number of tags a user can attach to a single job. */
export const MAX_TAGS_PER_JOB = 8;

/** Maximum length (in characters) of any single tag string. */
export const MAX_TAG_LENGTH = 30;

/** Maximum length (in characters) of the free-text note. */
export const MAX_NOTE_LENGTH = 1000;

const KEY_PREFIX = 'foundry:job-meta:';

/**
 * Per-job user annotation. `updatedAt` is a Unix epoch millisecond
 * timestamp (matches the convention used by `activity-feed.ts`).
 *
 * `pinned` is optional for backward compatibility with entries written
 * by Task 19-c (which didn't have the field). Missing/undefined `pinned`
 * is treated as `false` everywhere it's consumed — see `isPinned()` below.
 * Task 20-b added the field + the pin toggle UI in the Jobs view.
 */
export interface JobMeta {
  jobId: string;
  tags: string[];
  note: string;
  updatedAt: number;
  /** True when the user has pinned this job (promotes it to the top of the Jobs list). */
  pinned?: boolean;
}

/**
 * Normalize a possibly-absent `pinned` field to a strict boolean.
 * Missing / undefined / non-boolean values are treated as `false`
 * (preserves backward compat with Task 19-c entries that lack the field).
 */
export function isPinned(meta: JobMeta | null | undefined): boolean {
  return !!meta && meta.pinned === true;
}

/** Type-narrowing guard. Filters malformed localStorage entries. */
function isValidJobMeta(value: unknown): value is JobMeta {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.jobId === 'string' &&
    v.jobId.length > 0 &&
    Array.isArray(v.tags) &&
    v.tags.every((t) => typeof t === 'string') &&
    typeof v.note === 'string' &&
    typeof v.updatedAt === 'number' &&
    Number.isFinite(v.updatedAt) &&
    // `pinned` is optional, but if present it must be a boolean. This
    // rejects malformed entries that somehow got a string/number there.
    (v.pinned === undefined || typeof v.pinned === 'boolean')
  );
}

/**
 * Normalize a candidate tag string. Trims whitespace, collapses
 * internal whitespace runs, strips a leading "#" (so users can paste
 * "#PD-L1" and get "PD-L1"), and caps at MAX_TAG_LENGTH.
 */
function normalizeTag(input: string): string {
  let s = input.trim();
  if (s.startsWith('#')) s = s.slice(1).trim();
  // Collapse internal whitespace runs to a single space.
  s = s.replace(/\s+/g, ' ');
  if (s.length > MAX_TAG_LENGTH) s = s.slice(0, MAX_TAG_LENGTH);
  return s;
}

/**
 * Read + validate a single job's meta from localStorage. Returns null
 * if the entry is missing or malformed. SSR-safe.
 */
export function loadJobMeta(jobId: string): JobMeta | null {
  if (typeof window === 'undefined') return null;
  if (!jobId) return null;
  try {
    const raw = window.localStorage.getItem(KEY_PREFIX + jobId);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidJobMeta(parsed)) return null;
    // Defensive: ensure the stored jobId matches the requested one.
    if (parsed.jobId !== jobId) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Persist a JobMeta entry to localStorage. Wrapped in try/catch —
 * localStorage may be unavailable (private mode, quota exceeded).
 */
export function saveJobMeta(meta: JobMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY_PREFIX + meta.jobId, JSON.stringify(meta));
  } catch {
    /* fail silently — see comment above */
  }
}

/** Remove a job's meta entry from localStorage. SSR-safe. */
export function deleteJobMeta(jobId: string): void {
  if (typeof window === 'undefined') return;
  if (!jobId) return;
  try {
    window.localStorage.removeItem(KEY_PREFIX + jobId);
  } catch {
    /* noop */
  }
}

/**
 * Scan all `foundry:job-meta:*` keys in localStorage and return a
 * Map keyed by jobId. Malformed entries are silently skipped (they
 * remain in storage but are not surfaced). SSR-safe (returns an
 * empty Map on the server).
 */
export function loadAllJobMeta(): Map<string, JobMeta> {
  const out = new Map<string, JobMeta>();
  if (typeof window === 'undefined') return out;
  try {
    // Guard against older Safari where localStorage is iterable but
    // returns weird keys; we filter strictly by prefix below.
    const n = window.localStorage.length;
    for (let i = 0; i < n; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(KEY_PREFIX)) continue;
      const jobId = key.slice(KEY_PREFIX.length);
      if (!jobId) continue;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed: unknown = JSON.parse(raw);
        if (isValidJobMeta(parsed) && parsed.jobId === jobId) {
          out.set(jobId, parsed);
        }
      } catch {
        /* skip malformed entry */
      }
    }
  } catch {
    /* localStorage unavailable — return empty Map */
  }
  return out;
}

/**
 * Apply a partial patch to a job's meta (creating the entry if it
 * doesn't exist yet). Validates tags + note, dedupes tags
 * case-insensitively, caps counts/lengths, and stamps `updatedAt`.
 * Persists the result and returns it.
 *
 * Task 20-b: also accepts an optional `pinned` boolean in the patch.
 */
export function updateJobMeta(
  jobId: string,
  patch: Partial<Pick<JobMeta, 'tags' | 'note' | 'pinned'>>,
): JobMeta {
  const existing = loadJobMeta(jobId);
  const base: JobMeta = existing ?? {
    jobId,
    tags: [],
    note: '',
    updatedAt: Date.now(),
  };

  let nextTags = base.tags;
  if (Array.isArray(patch.tags)) {
    // Normalize + dedupe case-insensitively, preserving first-seen
    // ordering and original casing.
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const raw of patch.tags) {
      if (typeof raw !== 'string') continue;
      const t = normalizeTag(raw);
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(t);
      if (cleaned.length >= MAX_TAGS_PER_JOB) break;
    }
    nextTags = cleaned;
  }

  let nextNote = base.note;
  if (typeof patch.note === 'string') {
    nextNote =
      patch.note.length > MAX_NOTE_LENGTH
        ? patch.note.slice(0, MAX_NOTE_LENGTH)
        : patch.note;
  }

  // Task 20-b — pin toggle. Only update when the patch explicitly carries
  // a boolean; an absent `pinned` key preserves the existing value (so a
  // tags/note edit doesn't accidentally unpin a pinned job).
  let nextPinned = base.pinned === true;
  if (typeof patch.pinned === 'boolean') {
    nextPinned = patch.pinned;
  }

  const next: JobMeta = {
    jobId,
    tags: nextTags,
    note: nextNote,
    updatedAt: Date.now(),
    pinned: nextPinned,
  };
  saveJobMeta(next);
  return next;
}

/** Convenience wrapper: append a tag (no-op if already present). */
export function addTag(jobId: string, tag: string): JobMeta {
  const existing = loadJobMeta(jobId);
  const current = existing?.tags ?? [];
  const normalized = normalizeTag(tag);
  if (!normalized) {
    // Nothing to add — still return the current meta (or a fresh empty one).
    return existing ?? updateJobMeta(jobId, {});
  }
  const already = current.some((t) => t.toLowerCase() === normalized.toLowerCase());
  if (already) {
    return existing!;
  }
  return updateJobMeta(jobId, { tags: [...current, normalized] });
}

/** Convenience wrapper: remove a tag (case-insensitive match). */
export function removeTag(jobId: string, tag: string): JobMeta {
  const existing = loadJobMeta(jobId);
  if (!existing) {
    return updateJobMeta(jobId, {});
  }
  const lower = tag.toLowerCase();
  const nextTags = existing.tags.filter((t) => t.toLowerCase() !== lower);
  if (nextTags.length === existing.tags.length) return existing;
  return updateJobMeta(jobId, { tags: nextTags });
}

/** Convenience wrapper: set the note (validated + capped in updateJobMeta). */
export function setNote(jobId: string, note: string): JobMeta {
  return updateJobMeta(jobId, { note });
}

/**
 * Task 20-b — set a job's `pinned` flag to an explicit value. Persists
 * + returns the updated meta. Use `togglePin` for the more common
 * "flip the current state" call site (e.g. a Pin button).
 */
export function setPinned(jobId: string, pinned: boolean): JobMeta {
  return updateJobMeta(jobId, { pinned });
}

/**
 * Task 20-b — flip a job's `pinned` flag. If the job has no meta entry
 * yet, one is created with `pinned: true` and empty tags/note.
 */
export function togglePin(jobId: string): JobMeta {
  const existing = loadJobMeta(jobId);
  const current = isPinned(existing);
  return updateJobMeta(jobId, { pinned: !current });
}

/**
 * Aggregate all tags across all jobs. Returns `{ tag, count }[]`
 * sorted by count desc, then tag asc. Used for the autocomplete
 * suggestion list in the Tags input.
 */
export function getAllTags(): { tag: string; count: number }[] {
  const all = loadAllJobMeta();
  const counts = new Map<string, number>();
  for (const meta of all.values()) {
    for (const tag of meta.tags) {
      const key = tag.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // Preserve the first-seen display casing for each tag.
  const displayCasing = new Map<string, string>();
  for (const meta of all.values()) {
    for (const tag of meta.tags) {
      const key = tag.toLowerCase();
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
