'use client';

/**
 * activity-feed-watcher.tsx (Task 18-b)
 *
 * Invisible component mounted once at the app root (in `src/app/page.tsx`).
 * Subscribes to the `useJobs()` polling query and diffs successive snapshots
 * to surface job lifecycle transitions into the Activity Feed:
 *
 *   - new id (after the first snapshot)                  → 'created'
 *   - queued → running                                   → 'started'
 *   - * → completed                                      → 'completed' (+details)
 *   - * → failed                                         → 'failed'    (+details)
 *   - * → cancelled                                      → 'cancelled'
 *   - running → running, progress delta ≥ 25 percentage  → 'progress'
 *
 * The first snapshot seeds the previous-state ref WITHOUT firing 'created'
 * events (otherwise every pre-existing job would be reported as just-created
 * on every page load). Only transitions observed AFTER mount are emitted.
 *
 * The component renders nothing visible.
 */

import * as React from 'react';
import { useJobs } from '@/components/shared/hooks';
import type { Job, JobStatus } from '@/lib/types';
import { useActivityFeedActions } from '@/hooks/use-activity-feed';
import type { ActivityEventType } from '@/lib/activity-feed';

/** Minimum delta (percentage points) between two polling snapshots to fire a 'progress' event. */
const PROGRESS_DELTA_THRESHOLD = 25;

/** Build a deterministic event id — addActivityEvent dedupes on this. */
function eventId(jobId: string, eventType: ActivityEventType, timestamp: number): string {
  return `${jobId}:${eventType}:${timestamp}`;
}

/**
 * Build the optional details string for a completed job:
 *   "{durationSec}s · {pLDDT or first metric}"
 * Returns undefined if no metrics are available.
 */
function completedDetails(job: Job): string | undefined {
  const parts: string[] = [];
  if (job.result) {
    if (typeof job.result.durationSec === 'number' && job.result.durationSec > 0) {
      parts.push(`${job.result.durationSec.toFixed(1)}s`);
    }
    // Find a pLDDT metric (case-insensitive) or fall back to the first metric.
    const metrics = job.result.metrics ?? [];
    const plddt = metrics.find((m) =>
      /plddt/i.test(m.label ?? ''),
    );
    const picked = plddt ?? metrics[0];
    if (picked && picked.value) {
      parts.push(`${plddt ? 'pLDDT' : picked.label} ${picked.value}`);
    }
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/**
 * Build the optional details string for a failed job: the last non-empty log
 * line (truncated). Returns undefined if logs are empty.
 */
function failedDetails(job: Job): string | undefined {
  if (!job.logs) return undefined;
  const lines = job.logs.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return undefined;
  const last = lines[lines.length - 1];
  return last.length > 120 ? `${last.slice(0, 117)}…` : last;
}

export function ActivityFeedWatcher() {
  const jobsQ = useJobs();
  const jobs = jobsQ.data ?? [];
  const { pushEvent, hydrate } = useActivityFeedActions();

  // Snapshot of jobs by id from the previous render. `null` until the first
  // successful jobs response — the first non-null snapshot seeds the ref
  // without firing 'created' events.
  const prevJobsRef = React.useRef<Map<string, Job> | null>(null);
  // Track the last progress value we emitted an event for, per job id, so we
  // only fire when the delta crosses the threshold.
  const lastProgressRef = React.useRef<Map<string, number>>(new Map());
  // Track (jobId, eventType) pairs already emitted for terminal transitions,
  // so a completed→completed re-poll doesn't double-fire. Cleared when the
  // job transitions to a non-terminal state again (shouldn't happen, but safe).
  const emittedRef = React.useRef<Set<string>>(new Set());

  // Hydrate the store on mount (safe to call multiple times).
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);

  React.useEffect(() => {
    if (!jobsQ.data) return;
    const prev = prevJobsRef.current;
    // First snapshot: seed and bail (no events fired).
    if (prev === null) {
      prevJobsRef.current = new Map(jobs.map((j) => [j.id, j]));
      // Seed lastProgressRef so the first running → running delta is measured
      // from the observed value rather than 0.
      for (const j of jobs) {
        if (j.status === 'running') lastProgressRef.current.set(j.id, j.progress);
      }
      return;
    }

    const now = Date.now();
    const next: Map<string, Job> = new Map();
    // Iterate the current jobs and diff against `prev`.
    for (const job of jobs) {
      next.set(job.id, job);
      const prevJob = prev.get(job.id);

      if (!prevJob) {
        // New job since last snapshot → 'created' event.
        // (Defensive: skip if a 'created' for this job was already emitted
        // — happens when the query refetches but the job hasn't changed.)
        if (!emittedRef.current.has(`${job.id}:created`)) {
          emittedRef.current.add(`${job.id}:created`);
          pushEvent({
            id: eventId(job.id, 'created', now),
            jobId: job.id,
            jobTitle: job.title,
            modelType: job.modelType,
            eventType: 'created',
            timestamp: now,
          });
        }
        // Also seed progress tracking for the new job.
        if (job.status === 'running') {
          lastProgressRef.current.set(job.id, job.progress);
        }
        continue;
      }

      // Job existed before — diff status + progress.
      const prevStatus: JobStatus = prevJob.status;
      const currStatus: JobStatus = job.status;

      if (prevStatus !== currStatus) {
        // Status transitioned — emit the matching event (once per transition).
        const terminalEventType = statusToEventType(currStatus);
        if (terminalEventType) {
          const key = `${job.id}:${terminalEventType}`;
          if (!emittedRef.current.has(key)) {
            emittedRef.current.add(key);
            // Clear the 'created' dedupe so a future re-creation (same id)
            // would re-fire. (Unlikely but defensive.)
            emittedRef.current.delete(`${job.id}:created`);
            const details =
              currStatus === 'completed'
                ? completedDetails(job)
                : currStatus === 'failed'
                  ? failedDetails(job)
                  : undefined;
            pushEvent({
              id: eventId(job.id, terminalEventType, now),
              jobId: job.id,
              jobTitle: job.title,
              modelType: job.modelType,
              eventType: terminalEventType,
              timestamp: now,
              details,
            });
          }
        }
      } else if (currStatus === 'running') {
        // Same status, running — fire 'progress' on a significant delta.
        const last = lastProgressRef.current.get(job.id) ?? 0;
        const delta = job.progress - last;
        if (Math.abs(delta) >= PROGRESS_DELTA_THRESHOLD && job.progress > 0) {
          lastProgressRef.current.set(job.id, job.progress);
          pushEvent({
            id: eventId(job.id, 'progress', now),
            jobId: job.id,
            jobTitle: job.title,
            modelType: job.modelType,
            eventType: 'progress',
            timestamp: now,
            details: `${job.progress}% complete`,
          });
        }
      }
    }

    // Also handle jobs that disappeared from the snapshot (deleted). We don't
    // emit anything for those — the existing events stay in the feed.

    prevJobsRef.current = next;
  }, [jobs, jobsQ.data, pushEvent]);

  // No visible output.
  return null;
}

/** Map a (potentially terminal) status to the event type to emit, or null. */
function statusToEventType(status: JobStatus): ActivityEventType | null {
  switch (status) {
    case 'running':
      return 'started';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case 'queued':
      // queued → queued is a no-op; queued → running is handled by the
      // 'running' branch above. A transition INTO queued (e.g., from running
      // back to queued) would be unusual — treat as no event.
      return null;
  }
}

export default ActivityFeedWatcher;
