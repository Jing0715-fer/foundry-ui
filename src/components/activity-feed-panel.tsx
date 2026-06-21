'use client';

/**
 * activity-feed-panel.tsx (Task 18-b)
 *
 * The Activity Feed UI rendered inside the Header's Notifications popover.
 * Reads events from the `useActivityFeedStore` (hydrated from localStorage)
 * and the AppStore for navigation. Uses Framer Motion for smooth row
 * add/remove transitions and a ToggleGroup for multi-select filtering.
 */

import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
  XCircle,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ModelTypeBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import {
  formatRelativeTime,
  MAX_EVENTS,
  type ActivityEvent,
  type ActivityEventType,
} from '@/lib/activity-feed';
import {
  useActivityEvents,
  useUnreadCount,
  useActivityFeedActions,
} from '@/hooks/use-activity-feed';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';

/** Maps each event type to its icon + tinted-circle color. */
const EVENT_META: Record<
  ActivityEventType,
  { label: string; icon: LucideIcon; circle: string; iconColor: string }
> = {
  created: {
    label: 'Created',
    icon: Plus,
    circle: 'bg-blue-500/10 border-blue-500/30',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  started: {
    label: 'Started',
    icon: Play,
    circle: 'bg-primary/10 border-primary/30',
    iconColor: 'text-primary',
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle2,
    circle: 'bg-emerald-500/10 border-emerald-500/30',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  failed: {
    label: 'Failed',
    icon: XCircle,
    circle: 'bg-destructive/10 border-destructive/30',
    iconColor: 'text-destructive',
  },
  cancelled: {
    label: 'Cancelled',
    icon: X,
    circle: 'bg-muted border-border',
    iconColor: 'text-muted-foreground',
  },
  progress: {
    label: 'Progress',
    icon: Loader2,
    circle: 'bg-amber-500/10 border-amber-500/30',
    iconColor: 'text-amber-600 dark:text-amber-400',
  },
};

/** Filter chip values shown in the header ToggleGroup. */
type FilterValue = 'all' | 'created' | 'running' | 'completed' | 'failed';

/** Maps a filter to the eventTypes it admits. */
function filterToEventTypes(filter: FilterValue): ActivityEventType[] {
  switch (filter) {
    case 'all':
      return ['created', 'started', 'completed', 'failed', 'cancelled', 'progress'];
    case 'running':
      return ['started', 'progress'];
    case 'failed':
      return ['failed', 'cancelled'];
    case 'created':
      return ['created'];
    case 'completed':
      return ['completed'];
  }
}

/** Returns the events to render after applying the active filter set. */
function applyFilters(
  events: ActivityEvent[],
  filters: Set<FilterValue>,
): ActivityEvent[] {
  if (filters.size === 0) return events;
  const allowed = new Set<ActivityEventType>();
  for (const f of filters) {
    for (const t of filterToEventTypes(f)) allowed.add(t);
  }
  return events.filter((e) => allowed.has(e.eventType));
}

export function ActivityFeedPanel() {
  const events = useActivityEvents();
  const unreadCount = useUnreadCount();
  const { clearAll } = useActivityFeedActions();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);
  const prefersReducedMotion = useReducedMotion();

  const { confirm, dialog } = useConfirmDestructive();

  const [filters, setFilters] = React.useState<Set<FilterValue>>(new Set());

  const visible = React.useMemo(() => applyFilters(events, filters), [events, filters]);

  const handleFilterChange = React.useCallback((value: string[]) => {
    // Filter out anything that isn't a known FilterValue (defensive).
    const next = new Set<FilterValue>();
    for (const v of value) {
      if (v === 'all' || v === 'created' || v === 'running' || v === 'completed' || v === 'failed') {
        // "all" resets the filter set — show everything.
        if (v === 'all') {
          next.clear();
          break;
        }
        next.add(v);
      }
    }
    setFilters(next);
  }, []);

  const handleClearAll = React.useCallback(() => {
    confirm(() => clearAll(), {
      title: 'Clear activity feed?',
      description: `This removes all ${events.length} stored event${events.length === 1 ? '' : 's'} from this browser. Job records in the database are not affected.`,
      confirmText: 'Clear feed',
      cancelText: 'Cancel',
    });
  }, [confirm, clearAll, events.length]);

  const handleEventClick = React.useCallback(
    (event: ActivityEvent) => {
      setPendingJobId(event.jobId);
      setActiveView('jobs');
    },
    [setPendingJobId, setActiveView],
  );

  const activeFilterArr = React.useMemo(
    () => Array.from(filters) as string[],
    [filters],
  );

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="glass-panel-18r !rounded-none !border-x-0 !border-t-0 flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Bell className="h-3.5 w-3.5 text-primary" />
          <span className="text-sm font-semibold">Activity Feed</span>
          {unreadCount > 0 && (
            <Badge
              variant="default"
              className="h-5 min-w-5 justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="elevated-button-18r h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-destructive"
          onClick={handleClearAll}
          disabled={events.length === 0}
          aria-label="Clear all activity events"
        >
          <Trash2 className="h-3 w-3" />
          Clear all
        </Button>
      </div>

      {/* Filter chips */}
      <div className="border-b px-2 py-2">
        <ToggleGroup
          type="multiple"
          value={activeFilterArr}
          onValueChange={handleFilterChange}
          variant="outline"
          size="sm"
          className="flex w-full flex-wrap gap-1"
          aria-label="Filter activity events"
        >
          <ToggleGroupItem
            value="all"
            aria-label="Show all events"
            className={cn(
              'h-6 rounded-md px-2 text-[11px]',
              filters.size === 0 && 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground',
            )}
          >
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="created" aria-label="Created" className="h-6 rounded-md px-2 text-[11px]">
            Created
          </ToggleGroupItem>
          <ToggleGroupItem value="running" aria-label="Running" className="h-6 rounded-md px-2 text-[11px]">
            Running
          </ToggleGroupItem>
          <ToggleGroupItem value="completed" aria-label="Completed" className="h-6 rounded-md px-2 text-[11px]">
            Completed
          </ToggleGroupItem>
          <ToggleGroupItem value="failed" aria-label="Failed" className="h-6 rounded-md px-2 text-[11px]">
            Failed
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Scrollable event list */}
      <div className="max-h-96 overflow-y-auto scrollbar-thin-16e">
        {visible.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="timeline-rail-18r divide-y">
            <AnimatePresence initial={false}>
              {visible.map((event) => (
                <motion.li
                  key={event.id}
                  layout={!prefersReducedMotion}
                  initial={
                    prefersReducedMotion ? false : { opacity: 0, height: 0 }
                  }
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 1, height: 'auto' }
                  }
                  exit={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: 0, height: 0 }
                  }
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="relative"
                >
                  {/* Timeline dot — positioned on the rail line in the ul's
                      left gutter. Inline left/top override the class defaults
                      so the dot straddles the 2px rail line (left: -24px
                      relative to the li, which sits at x=28px from the ul)
                      and vertically centers on the row's icon. */}
                  <span
                    className="timeline-dot-18r"
                    style={{ left: '-24px', top: '18px' }}
                    aria-hidden
                  />
                  <EventRow event={event} onClick={handleEventClick} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-[10px] text-muted-foreground">
        <span>
          Showing last{' '}
          <span className="metric-value-20r font-mono text-foreground/80">{visible.length}</span>{' '}
          event{visible.length === 1 ? '' : 's'}
          {visible.length >= MAX_EVENTS && ' (cap)'}
        </span>
        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
          <span
            className="badge-dot-18r skeleton-shimmer-20r"
            aria-hidden
          />
          <span>Live</span>
        </span>
      </div>

      {dialog}
    </div>
  );
}

/** A single event row in the feed. */
function EventRow({
  event,
  onClick,
}: {
  event: ActivityEvent;
  onClick: (event: ActivityEvent) => void;
}) {
  const meta = EVENT_META[event.eventType];
  const Icon = meta.icon;
  const isProgress = event.eventType === 'progress';

  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className="focus-ring-15d flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/50"
    >
      <span
        className={cn(
          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
          meta.circle,
        )}
        aria-hidden
      >
        <Icon
          className={cn('h-3 w-3', meta.iconColor, isProgress && 'animate-spin')}
        />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-xs font-medium">{event.jobTitle}</span>
          <ModelTypeBadge modelType={event.modelType} />
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {meta.label} · {formatRelativeTime(event.timestamp)}
        </div>
        {event.details && (
          <div className="mt-0.5 truncate text-[10px] text-muted-foreground/80">
            {event.details}
          </div>
        )}
      </div>
    </button>
  );
}

/** Empty state when no events (after filtering) are available. */
function EmptyState() {
  return (
    <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
        <Zap className="h-6 w-6 text-primary" />
      </div>
      <div>
        <div className="flex items-center justify-center gap-1.5 text-sm font-medium">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          No activity yet
        </div>
        <div className="mx-auto mt-1 max-w-[16rem] text-xs text-muted-foreground">
          Run a job to see lifecycle events here. Created, started, completed and failed
          transitions will show up in real time.
        </div>
      </div>
    </div>
  );
}

export default ActivityFeedPanel;
