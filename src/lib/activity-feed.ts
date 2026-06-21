/**
 * activity-feed.ts (Task 18-b)
 *
 * Pure storage + validation helpers for the Activity Feed. No React, no
 * zustand — those live in `src/hooks/use-activity-feed.ts`. Keeping the
 * storage layer framework-agnostic mirrors the `lib/preferences.ts` ↔
 * `hooks/use-preferences.ts` split established in Task 14-d.
 *
 * localStorage key: `foundry:activity-feed`
 * Events are persisted most-recent-first and capped at MAX_EVENTS.
 */

import type { ModelType } from '@/lib/types';

/** The lifecycle events surfaced in the Activity Feed. */
export type ActivityEventType =
  | 'created'
  | 'started'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'progress';

export interface ActivityEvent {
  /** Stable unique id (jobId + eventType + timestamp is a good default). */
  id: string;
  jobId: string;
  jobTitle: string;
  modelType: ModelType;
  eventType: ActivityEventType;
  /** Unix epoch milliseconds. */
  timestamp: number;
  /** Optional one-line detail (e.g. "12.4s · pLDDT 87.2" or error tail). */
  details?: string;
}

/** Maximum number of events retained in localStorage + memory. */
export const MAX_EVENTS = 100;

const STORAGE_KEY = 'foundry:activity-feed';

const VALID_EVENT_TYPES: ReadonlySet<ActivityEventType> = new Set([
  'created',
  'started',
  'completed',
  'failed',
  'cancelled',
  'progress',
]);

const VALID_MODEL_TYPES: ReadonlySet<ModelType> = new Set([
  'rfd3',
  'rfd3na',
  'rf3',
  'protein_mpnn',
  'ligand_mpnn',
  'soluble_mpnn',
]);

/** Type-narrowing guard for a single event. Filters malformed localStorage entries. */
function isValidActivityEvent(value: unknown): value is ActivityEvent {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.jobId === 'string' &&
    typeof v.jobTitle === 'string' &&
    typeof v.modelType === 'string' &&
    VALID_MODEL_TYPES.has(v.modelType as ModelType) &&
    typeof v.eventType === 'string' &&
    VALID_EVENT_TYPES.has(v.eventType as ActivityEventType) &&
    typeof v.timestamp === 'number' &&
    Number.isFinite(v.timestamp) &&
    (v.details === undefined || typeof v.details === 'string')
  );
}

/**
 * Read + validate events from localStorage. Returns most-recent-first,
 * capped at MAX_EVENTS. SSR-safe (returns [] on the server).
 */
export function loadActivityEvents(): ActivityEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ActivityEvent[] = [];
    for (const entry of parsed) {
      if (isValidActivityEvent(entry)) valid.push(entry);
    }
    // Sort by timestamp descending (most recent first).
    valid.sort((a, b) => b.timestamp - a.timestamp);
    return valid.length > MAX_EVENTS ? valid.slice(0, MAX_EVENTS) : valid;
  } catch {
    return [];
  }
}

/** Persist events to localStorage. Wrapped in try/catch (quota / privacy mode). */
export function saveActivityEvents(events: ActivityEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    const toStore = events.length > MAX_EVENTS ? events.slice(0, MAX_EVENTS) : events;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    /* localStorage may be unavailable (private mode, quota exceeded) — fail silently. */
  }
}

/**
 * Prepend a new event, cap at MAX_EVENTS, persist, and return the new array.
 * The caller is responsible for setting the timestamp + id.
 */
export function addActivityEvent(event: ActivityEvent): ActivityEvent[] {
  const current = loadActivityEvents();
  // Drop any duplicate id (defensive — pushEvent in the hook generates
  // deterministic ids, but a hot reload / double-fire could duplicate).
  const deduped = current.filter((e) => e.id !== event.id);
  const next = [event, ...deduped];
  const capped = next.length > MAX_EVENTS ? next.slice(0, MAX_EVENTS) : next;
  saveActivityEvents(capped);
  return capped;
}

/** Empty localStorage + return an empty array (for store state reset). */
export function clearActivityEvents(): ActivityEvent[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* noop */
    }
  }
  return [];
}

/**
 * Human-friendly "time ago" formatter.
 *   - < 5s       → "just now"
 *   - < 60s      → "12s ago"
 *   - < 60m      → "5m ago"
 *   - < 24h      → "2h ago"
 *   - < 7d       → "3d ago"
 *   - otherwise  → "5d ago" / "2w ago" / localized date
 */
export function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = Math.max(0, now - timestamp);
  const sec = Math.floor(diff / 1000);
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  const week = Math.floor(day / 7);
  if (week < 5) return `${week}w ago`;
  // Beyond ~5 weeks, fall back to a short localized date.
  try {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return `${day}d ago`;
  }
}
