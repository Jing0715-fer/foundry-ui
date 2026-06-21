'use client';

/**
 * use-activity-feed.ts (Task 18-b)
 *
 * React hook + zustand store for the Activity Feed. Mirrors the
 * `use-preferences.ts` pattern: a single store created via `create(...)`,
 * with selector hooks (`useActivityEvents`, `useUnreadCount`, etc.) for
 * fine-grained subscriptions.
 *
 * The store reads the Notifications popover open-state from `useAppStore`
 * (in `getState()` form, so we don't subscribe to it here) to decide
 * whether `pushEvent` should increment the unread counter.
 */

import * as React from 'react';
import { create } from 'zustand';
import {
  addActivityEvent,
  clearActivityEvents,
  loadActivityEvents,
  type ActivityEvent,
} from '@/lib/activity-feed';
import { useAppStore } from '@/lib/store';

interface ActivityFeedState {
  /** Most-recent-first event list (capped at MAX_EVENTS). */
  events: ActivityEvent[];
  /** Number of events pushed since the popover was last opened. */
  unreadCount: number;
  /** Job ids the watcher should surface socket.io `progress` events for. */
  subscribedJobIds: Set<string>;
  /** True once `hydrate()` has run, so consumers can skip the first render. */
  hydrated: boolean;

  /** Load events from localStorage. Safe to call multiple times. */
  hydrate: () => void;
  /** Prepend a new event; bumps unread unless the popover is open. */
  pushEvent: (event: ActivityEvent) => void;
  /** Reset the unread counter (called when the popover opens). */
  markAllRead: () => void;
  /** Empty both state and localStorage. */
  clearAll: () => void;
  /** Subscribe to per-job progress events. */
  subscribeToJob: (jobId: string) => void;
  /** Stop surfacing per-job progress events. */
  unsubscribeFromJob: (jobId: string) => void;
}

export const useActivityFeedStore = create<ActivityFeedState>((set, get) => ({
  events: [],
  unreadCount: 0,
  subscribedJobIds: new Set<string>(),
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const events = loadActivityEvents();
    set({ events, hydrated: true });
  },

  pushEvent: (event) => {
    const next = addActivityEvent(event);
    // Only count as "unread" if the Notifications popover is currently closed.
    // Reading `useAppStore.getState()` (not the hook) keeps this store decoupled
    // from the AppStore subscription graph.
    const notifOpen = useAppStore.getState().notifOpen;
    set((s) => ({
      events: next,
      unreadCount: notifOpen ? s.unreadCount : s.unreadCount + 1,
    }));
  },

  markAllRead: () => set({ unreadCount: 0 }),

  clearAll: () => {
    clearActivityEvents();
    set({ events: [], unreadCount: 0 });
  },

  subscribeToJob: (jobId) => {
    if (!jobId) return;
    set((s) => {
      if (s.subscribedJobIds.has(jobId)) return s;
      const next = new Set(s.subscribedJobIds);
      next.add(jobId);
      return { subscribedJobIds: next };
    });
  },

  unsubscribeFromJob: (jobId) => {
    set((s) => {
      if (!s.subscribedJobIds.has(jobId)) return s;
      const next = new Set(s.subscribedJobIds);
      next.delete(jobId);
      return { subscribedJobIds: next };
    });
  },
}));

/** Returns the full event list (most-recent-first). Re-renders on any change. */
export function useActivityEvents(): ActivityEvent[] {
  return useActivityFeedStore((s) => s.events);
}

/** Returns the current unread count. */
export function useUnreadCount(): number {
  return useActivityFeedStore((s) => s.unreadCount);
}

/** Returns the set of job ids the feed is subscribed to for progress events. */
export function useSubscribedJobIds(): Set<string> {
  return useActivityFeedStore((s) => s.subscribedJobIds);
}

/**
 * Returns a stable actions object with the four mutation methods. Useful for
 * passing to a child component without re-creating callbacks each render.
 */
export function useActivityFeedActions(): Pick<
  ActivityFeedState,
  'pushEvent' | 'markAllRead' | 'clearAll' | 'subscribeToJob' | 'unsubscribeFromJob' | 'hydrate'
> {
  const pushEvent = useActivityFeedStore((s) => s.pushEvent);
  const markAllRead = useActivityFeedStore((s) => s.markAllRead);
  const clearAll = useActivityFeedStore((s) => s.clearAll);
  const subscribeToJob = useActivityFeedStore((s) => s.subscribeToJob);
  const unsubscribeFromJob = useActivityFeedStore((s) => s.unsubscribeFromJob);
  const hydrate = useActivityFeedStore((s) => s.hydrate);
  return React.useMemo(
    () => ({ pushEvent, markAllRead, clearAll, subscribeToJob, unsubscribeFromJob, hydrate }),
    [pushEvent, markAllRead, clearAll, subscribeToJob, unsubscribeFromJob, hydrate],
  );
}

/**
 * Convenience hook: hydrates the store on mount and returns the events.
 * Drop-in for components that just want to read.
 */
export function useHydratedActivityFeed(): ActivityEvent[] {
  const events = useActivityEvents();
  const hydrate = useActivityFeedStore((s) => s.hydrate);
  React.useEffect(() => {
    hydrate();
  }, [hydrate]);
  return events;
}
