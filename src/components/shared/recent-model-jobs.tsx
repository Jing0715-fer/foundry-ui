'use client';

/**
 * RecentModelJobs — Round 26-main
 *
 * A compact, collapsible "Recent jobs for this model" panel shown directly
 * below the gradient hero on each model designer page (RFD3 / RF3 / MPNN).
 *
 * Why: previously, once a user launched a job from a designer, they had to
 * navigate away to the Jobs view to see what they'd just run. This panel
 * surfaces the 3 most recent jobs for the active model family inline, each
 * with a status badge, relative timestamp, and a click-to-view action that
 * jumps to the Jobs view with the specific job pre-selected (via the
 * `pendingJobId` store hand-off).
 *
 * Layout:
 *  - Collapsible Card (collapsed by default when there are 0 jobs; expanded
 *    by default when there is at least 1 recent job).
 *  - Header row: model-scoped title + count Badge + chevron toggle.
 *  - Body: up to 3 job rows. Each row = StatusBadge + title + relative time
 *    + a "View" affordance (the whole row is clickable).
 *  - Empty state: muted hint pointing the user to the composer below.
 *
 * Styling: uses existing `focus-ring-15d`, `hover-lift-16e`, `btn-press`
 * utilities plus a new `recent-jobs-row-26r` utility for the row hover
 * treatment. No new dependencies.
 */

import * as React from 'react';
import { ChevronDown, History, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import { StatusBadge } from '@/components/shared/ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ModelType } from '@/lib/types';

interface RecentModelJobsProps {
  /** The model type(s) this designer covers. RFD3 → ['rfd3','rfd3na'];
   *  RF3 → ['rf3']; MPNN → ['protein_mpnn','ligand_mpnn','soluble_mpnn']. */
  modelTypes: ModelType[];
  /** Short label for the model family, e.g. "RFD3", "RF3", "MPNN". */
  modelLabel: string;
}

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  // Beyond a week, show the date.
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function RecentModelJobs({ modelTypes, modelLabel }: RecentModelJobsProps) {
  const { data: jobs } = useJobs();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);

  // Filter to this model family, sort newest-first, take 3.
  const recent = React.useMemo(() => {
    if (!jobs) return [];
    return jobs
      .filter((j) => modelTypes.includes(j.modelType))
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 3);
  }, [jobs, modelTypes]);

  // Expand by default if there's at least 1 recent job; collapse if empty.
  const [open, setOpen] = React.useState(recent.length > 0);
  // Re-sync the default-open state if the set flips from empty → non-empty
  // (e.g. after the first job is run from this designer).
  const prevCount = React.useRef(recent.length);
  React.useEffect(() => {
    if (recent.length > 0 && prevCount.current === 0) setOpen(true);
    prevCount.current = recent.length;
  }, [recent.length]);

  function viewJob(id: string) {
    setPendingJobId(id);
    setActiveView('jobs');
  }

  const count = recent.length;

  return (
    <Card className="recent-jobs-card-26r overflow-hidden">
      <CardHeader className="pb-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={`recent-jobs-body-${modelLabel}`}
          className="focus-ring-15d flex w-full items-center justify-between gap-2 rounded-md py-0.5 text-left"
        >
          <CardTitle className="flex items-center gap-2 text-xs font-medium">
            <History className="h-3.5 w-3.5 text-muted-foreground" />
            Recent {modelLabel} jobs
            {count > 0 && (
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {count}
              </Badge>
            )}
          </CardTitle>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      </CardHeader>
      {open && (
        <CardContent
          id={`recent-jobs-body-${modelLabel}`}
          className="recent-jobs-body-26r pt-0"
        >
          {count === 0 ? (
            <div className="recent-jobs-empty-26r rounded-md border border-dashed px-3 py-4 text-center">
              <p className="text-xs text-muted-foreground">
                No {modelLabel} jobs yet — compose a job below and hit{' '}
                <span className="font-medium text-foreground">Run</span>.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {recent.map((job) => (
                <li key={job.id}>
                  <button
                    type="button"
                    onClick={() => viewJob(job.id)}
                    className="recent-jobs-row-26r focus-ring-15d hover-lift-16e group flex w-full items-center gap-2.5 rounded-md border border-transparent px-2.5 py-1.5 text-left transition-colors btn-press hover:border-border hover:bg-muted/40"
                  >
                    <StatusBadge status={job.status} progress={job.progress} />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">
                      {job.title || <span className="text-muted-foreground italic">untitled</span>}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {relativeTime(job.createdAt)}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {count > 0 && (
            <div className="mt-2 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-[11px] focus-ring-15d"
                onClick={() => setActiveView('jobs')}
              >
                View all jobs
                <ExternalLink className="ml-1 h-3 w-3" />
              </Button>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
