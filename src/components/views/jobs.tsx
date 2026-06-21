'use client';

import * as React from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  FileJson,
  FileText,
  Filter,
  Loader2,
  Pin,
  PinOff,
  PlayCircle,
  RotateCw,
  ScrollText,
  StopCircle,
  Tag,
  Trash2,
  X,
  XCircle,
  TrendingUp,
  Activity,
  Boxes,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useJobs, useJobPolling } from '@/components/shared/hooks';
import { jobsApi } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import type { Job, JobResult, JobStatus, ModelType } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ModelTypeBadge,
  StatusBadge,
  EmptyState,
  SectionTitle,
} from '@/components/shared/ui';
import { JsonEditor } from '@/components/json-editor';
import { StructureViewer } from '@/components/structure-viewer';
import { SequenceViewer } from '@/components/sequence-viewer';
import { Sparkline } from '@/components/charts';
import { LiveLogStream } from '@/components/live-log-stream';
import { SAMPLE_CIF } from '@/lib/foundry-data';
import { JobListSkeleton, LogsSkeleton } from '@/components/skeletons';
import { NoJobsEmptyState, NoSearchResultsEmptyState } from '@/components/empty-states';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';
import { SavedSearchesBar } from '@/components/saved-searches-bar';
import {
  useAppliedSavedSearchNonce,
  useAppliedSearch,
} from '@/hooks/use-saved-searches';
import type { SavedSearchSortDir } from '@/lib/saved-searches';
import { downloadCSV, downloadJSON, exportFilename } from '@/lib/export-utils';
import { JobTagsNotes } from '@/components/job-tags-notes';
import { JobReportExport } from '@/components/job-report-export';
import {
  useAllTags,
  useJobMetaActions,
  useJobMetaPinned,
  useJobMetaStore,
  usePinnedJobIds,
} from '@/hooks/use-job-meta';
import { consumePendingJobDetail } from '@/lib/pending-job-detail';

export function JobsView() {
  const jobsQ = useJobs();
  const pendingJobId = useAppStore((s) => s.pendingJobId);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const qc = useQueryClient();
  // Task 20-a — clear a job's tags/notes meta when the job is deleted so
  // localStorage doesn't accumulate stale `foundry:job-meta:*` entries.
  const {
    addTag: addJobTag,
    removeTag: removeJobTag,
    clearMeta: clearJobMeta,
    togglePin: toggleJobPin,
  } = useJobMetaActions();

  // Task 20-b — Tags multi-select filter + per-job pinning.
  // `selectedTags` is local React state (a Set<string>) because the
  // filter is transient UI state — it doesn't need to persist across
  // reloads the way the meta entries themselves do. `allTags` comes
  // from the zustand store so the dropdown re-renders when tags are
  // added/removed from any job. `pinnedIds` drives the pinned-first
  // sort comparator + the per-row visual accent.
  const allTags = useAllTags();
  const pinnedIds = usePinnedJobIds();
  const [selectedTags, setSelectedTags] = React.useState<Set<string>>(() => new Set());
  const toggleSelectedTag = React.useCallback((tag: string) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }, []);
  const clearSelectedTags = React.useCallback(() => {
    setSelectedTags(new Set());
  }, []);

  // Task 24-a Feature 1 — Tags filter AND/OR semantics toggle. Default
  // 'or' preserves the historical behavior (a job passes if it has ANY
  // of the selected tags). Switching to 'and' requires the job to have
  // ALL selected tags. The toggle UI only renders when 2+ tags are
  // selected (with 0 or 1 tags AND/OR is meaningless). State is kept
  // as-is when the toggle is hidden so re-selecting down to 1 tag and
  // back up to 2+ preserves the user's last mode choice.
  const [tagFilterMode, setTagFilterMode] = React.useState<'or' | 'and'>('or');

  // Task 24-a Feature 2 — Bulk-select state. Drives the checkbox column
  // in each job row + the sticky bulk-action toolbar. Cleared on any
  // filter/sort change (see useEffect below) to avoid acting on jobs
  // that are no longer visible.
  const [selectedJobIds, setSelectedJobIds] = React.useState<Set<string>>(
    () => new Set(),
  );
  const toggleJobSelection = React.useCallback((id: string) => {
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const clearSelection = React.useCallback(() => {
    setSelectedJobIds(new Set());
  }, []);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [modelFilter, setModelFilter] = React.useState<string>('all');
  const [query, setQuery] = React.useState('');
  // Sort state — surfaced to SavedSearchesBar so a saved smart filter can
  // restore not just the query/status/model but also the sort. There's no
  // sort UI in this view (yet); defaults match the API's natural order.
  const [sortBy, setSortBy] = React.useState<string>('createdAt');
  const [sortDir, setSortDir] = React.useState<SavedSearchSortDir>('desc');

  // Task 19-a — one-shot cross-view status filter hand-off. Smart
  // Recommendations (e.g. "Review failed jobs") drops a `jobsStatusFilter`
  // value into the store before navigating here. We consume it on arrival
  // (or whenever it changes from null → non-null), apply it to the local
  // statusFilter state, and immediately clear the store field so it doesn't
  // re-apply on every render. Mirrors the pendingJobId hand-off pattern.
  const jobsStatusFilter = useAppStore((s) => s.jobsStatusFilter);
  const setJobsStatusFilter = useAppStore((s) => s.setJobsStatusFilter);
  React.useEffect(() => {
    if (!jobsStatusFilter) return;
    setStatusFilter(jobsStatusFilter);
    setJobsStatusFilter(null);
  }, [jobsStatusFilter, setJobsStatusFilter]);

  // Task 15-a — apply a saved search when the user clicks a chip. The
  // SavedSearchesBar calls `useApplySavedSearch`, which bumps `appliedNonce`
  // + stores the search in the saved-searches Zustand store. We watch the
  // nonce (via a ref) and sync the local filter state on change. The toast
  // confirmation is fired from the SavedSearchesBar (avoids duplicate toasts).
  const appliedNonce = useAppliedSavedSearchNonce();
  const appliedSearch = useAppliedSearch();
  const lastAppliedNonceRef = React.useRef(appliedNonce);
  React.useEffect(() => {
    if (!appliedSearch) return;
    if (appliedNonce === lastAppliedNonceRef.current) return;
    lastAppliedNonceRef.current = appliedNonce;
    setQuery(appliedSearch.query);
    setStatusFilter(appliedSearch.status);
    setModelFilter(appliedSearch.modelType);
    setSortBy(appliedSearch.sortBy);
    setSortDir(appliedSearch.sortDir);
  }, [appliedSearch, appliedNonce]);

  // Task 24-a Feature 2 — clear the bulk-selection whenever the user
  // changes the search query, status/model filter, selected tags, or
  // tag filter mode. Acting on hidden jobs (filtered out of view) is
  // surprising, so we wipe the selection. Sort changes don't change
  // which jobs are visible, so they don't trigger a wipe.
  React.useEffect(() => {
    setSelectedJobIds(new Set());
  }, [query, statusFilter, modelFilter, selectedTags, tagFilterMode]);

  const jobs = jobsQ.data ?? [];

  // Auto-select pending job or first job
  React.useEffect(() => {
    if (pendingJobId) {
      setSelectedId(pendingJobId);
      useAppStore.getState().setPendingJobId(null);
    } else if (!selectedId && jobs.length > 0) {
      setSelectedId(jobs[0].id);
    }
  }, [pendingJobId, jobs, selectedId]);

  // Task 23-a — auto-open a job's detail panel from the Pipeline Builder's
  // "View job" link (Task 22-b). The Pipeline Builder calls
  // setPendingJobDetail(jobId) BEFORE calling setActiveView('jobs'), so we
  // consume that pending id on mount and open the detail panel for it.
  // Because the Pipeline Builder may have JUST created the job (milliseconds
  // ago), the jobs query might not have refetched yet — we stash the id in a
  // ref and retry once the query resolves successfully. We also listen for
  // the 'foundry:open-job-detail' window event so an in-page "View job"
  // click (user is already on the Jobs view) re-targets the detail panel
  // without a navigation.
  const pendingDetailIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const consumed = consumePendingJobDetail();
    if (consumed) {
      pendingDetailIdRef.current = consumed;
      // If the jobs query already has data containing this id (cached from
      // a prior visit), apply it right away so the user lands on the right
      // detail without a flash of the first-job selection.
      const cached = jobsQ.data;
      if (cached && cached.some((j) => j.id === consumed)) {
        pendingDetailIdRef.current = null;
        setSelectedId(consumed);
      }
    }
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ jobId?: string }>).detail;
      if (detail && typeof detail.jobId === 'string') {
        pendingDetailIdRef.current = null;
        setSelectedId(detail.jobId);
      }
    };
    window.addEventListener('foundry:open-job-detail', handler);
    return () => window.removeEventListener('foundry:open-job-detail', handler);
    // Mount-only: consumePendingJobDetail() is module-state and must run
    // exactly once on mount; setSelectedId is a stable useState setter.
    // jobsQ.data is read defensively on mount only (the retry effect below
    // handles subsequent query resolutions).
  }, []);

  // Retry-once: if the pending detail id was consumed before the jobs query
  // had the new job in its cache, apply it as soon as the query resolves.
  React.useEffect(() => {
    const pendingId = pendingDetailIdRef.current;
    if (!pendingId || !jobsQ.isSuccess) return;
    const list = jobsQ.data ?? [];
    if (list.some((j) => j.id === pendingId)) {
      pendingDetailIdRef.current = null;
      setSelectedId(pendingId);
    }
  }, [jobsQ.isSuccess, jobsQ.data, setSelectedId]);

  const filtered = jobs.filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (modelFilter !== 'all' && j.modelType !== modelFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      if (!j.title.toLowerCase().includes(q) && !j.outDir.toLowerCase().includes(q)) return false;
    }
    // Task 20-b — tags filter. Task 24-a Feature 1 added an AND/OR mode
    // toggle. Empty `selectedTags` means no filtering by tags (all jobs
    // pass). We read the meta via the store's getState() rather than
    // `useJobMeta(j.id)` so we don't subscribe each list row to the
    // store — this filter runs in a useMemo inside the parent component,
    // and subscribing N rows would cause N re-renders on any meta
    // mutation.
    //
    // OR semantics (default): job passes if it has ANY of the selected
    //   tags. `jobTags.some(t => selectedTags.has(t))`.
    // AND semantics: job passes only if it has ALL of the selected
    //   tags. We require `jobTags.length >= selectedTags.size` as a
    //   fast-fail (fewer tags on the job than selected → can't have
    //   them all), then verify each selected tag is present (case-
    //   insensitive match, mirroring the lib's `removeTag` casing
    //   behavior).
    if (selectedTags.size > 0) {
      const meta = useJobMetaStore.getState().metaByJobId.get(j.id);
      const jobTags = meta?.tags ?? [];
      if (tagFilterMode === 'and') {
        const selectedArr = Array.from(selectedTags);
        if (jobTags.length < selectedArr.length) return false;
        const lowerJobTags = new Set(jobTags.map((t) => t.toLowerCase()));
        const hasAll = selectedArr.every((t) => lowerJobTags.has(t.toLowerCase()));
        if (!hasAll) return false;
      } else {
        if (jobTags.length === 0) return false;
        const hasAny = jobTags.some((t) => selectedTags.has(t));
        if (!hasAny) return false;
      }
    }
    return true;
  });

  // Apply the sort saved alongside the smart filter. Defaults preserve the
  // API's natural order (createdAt desc) — the list looks identical until a
  // user applies a saved search with a different sort.
  //
  // Task 20-b — pinned jobs always sort first, regardless of the
  // user's chosen sort key/dir. The pinned comparator is the primary
  // key; the user's sort applies within each (pinned / unpinned) group.
  const sorted = React.useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      // Pinned-first: pinned jobs (true) sort before unpinned (false).
      const aPinned = pinnedIds.has(a.id);
      const bPinned = pinnedIds.has(b.id);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;

      let av: string | number;
      let bv: string | number;
      switch (sortBy) {
        case 'title':
          av = a.title.toLowerCase();
          bv = b.title.toLowerCase();
          break;
        case 'status':
          av = a.status;
          bv = b.status;
          break;
        case 'modelType':
          av = a.modelType;
          bv = b.modelType;
          break;
        case 'progress':
          av = a.progress;
          bv = b.progress;
          break;
        case 'updatedAt':
          av = a.updatedAt;
          bv = b.updatedAt;
          break;
        case 'createdAt':
        default:
          av = a.createdAt;
          bv = b.createdAt;
          break;
      }
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
    return arr;
  }, [filtered, sortBy, sortDir, pinnedIds]);

  const selected = jobs.find((j) => j.id === selectedId) ?? null;

  const cancelMutation = useMutation({
    mutationFn: (id: string) => jobsApi.cancel(id),
    onSuccess: () => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Job cancelled');
    },
  });
  const rerunMutation = useMutation({
    mutationFn: (id: string) => jobsApi.run(id),
    onSuccess: () => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Job re-run started');
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => jobsApi.remove(id),
    onSuccess: (_data, deletedId) => {
      // Task 20-a — clean up the deleted job's tags/notes from localStorage
      // + the in-memory store. Harmless no-op if the job had no meta.
      clearJobMeta(deletedId);
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedId(null);
      // Task 24-a Feature 2 — if the deleted job was part of the bulk
      // selection, drop it from the set so subsequent bulk actions don't
      // act on a stale id.
      setSelectedJobIds((prev) => {
        if (!prev.has(deletedId)) return prev;
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      toast.success('Job deleted');
    },
  });

  // Task 15-e — wire the `confirmDestructive` preference flag into delete and
  // cancel operations. The dialog element is rendered at the end of this
  // component. When the flag is off, `confirm` calls the action immediately.
  const { confirm: confirmDestructive, dialog: confirmDestructiveDialog } =
    useConfirmDestructive();

  const handleCancel = () =>
    confirmDestructive(() => cancelMutation.mutate(selected?.id ?? ''), {
      title: 'Cancel running job?',
      description:
        'The job will be marked as cancelled. This cannot be undone — partial outputs (if any) remain on disk.',
      confirmText: 'Cancel job',
      cancelText: 'Keep running',
    });

  const handleDelete = () =>
    confirmDestructive(() => deleteMutation.mutate(selected?.id ?? ''), {
      title: 'Delete this job?',
      description:
        'The job record, logs and output reference will be permanently removed from the UI. Files on disk are not touched.',
      confirmText: 'Delete',
      cancelText: 'Keep',
    });

  // Task 16-c — export the currently filtered + sorted job list. Empty
  // results surface a `toast.error` so the user understands why nothing
  // downloaded. Both CSV and JSON use the same filtered/sorted snapshot,
  // so what you see in the list is exactly what lands in the file.
  const handleExport = (format: 'csv' | 'json') => {
    if (sorted.length === 0) {
      toast.error('No jobs to export — adjust your filters and try again.');
      return;
    }
    if (format === 'csv') {
      const rows: Record<string, unknown>[] = sorted.map((j) => ({
        id: j.id,
        modelType: j.modelType,
        title: j.title,
        status: j.status,
        progress: j.progress,
        createdAt: j.createdAt,
        completedAt: j.completedAt ?? '',
        outDir: j.outDir,
        cliArgs: j.cliArgs,
        inputPayload: j.inputPayload,
      }));
      downloadCSV(exportFilename('foundry-jobs', 'csv'), rows);
    } else {
      downloadJSON(exportFilename('foundry-jobs', 'json'), sorted);
    }
    toast.success(
      `Exported ${sorted.length} job${sorted.length === 1 ? '' : 's'} as ${format.toUpperCase()}`,
    );
  };

  // Task 24-a Feature 3 — Duplicate job mutation. POSTs to /api/jobs with
  // a payload cloned from the source job's inputPayload/cliArgs/outDir but
  // a new title (`<original> (copy)`) + same modelType. On success: toast,
  // refresh, and auto-open the new job's detail panel. On error: toast.
  const duplicateMutation = useMutation({
    mutationFn: (job: Job) =>
      jobsApi.create({
        modelType: job.modelType,
        title: `${job.title} (copy)`,
        inputPayload: job.inputPayload,
        cliArgs: job.cliArgs,
        outDir: job.outDir,
      }),
    onSuccess: (newJob) => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      toast.success(`Duplicated as '${newJob.title}'`);
      setSelectedId(newJob.id);
    },
    onError: (err: unknown) => {
      toast.error(
        `Failed to duplicate: ${err instanceof Error ? err.message : String(err)}`,
      );
    },
  });

  // Task 24-a Feature 2 — bulk-action handlers. Each iterates over the
  // currently-selected job ids (a Set<string>). Tag add/remove go through
  // the existing useJobMetaActions store methods (synchronous, persists to
  // localStorage). Re-run/delete use direct jobsApi calls wrapped in
  // Promise.allSettled so one failure doesn't abort the others; a single
  // summary toast fires at the end. Delete goes through confirmDestructive
  // to respect the user's "confirm before destructive" preference.
  const handleBulkAddTag = (tag: string) => {
    const ids = Array.from(selectedJobIds);
    if (ids.length === 0) return;
    ids.forEach((id) => addJobTag(id, tag));
    toast.success(`Added tag '${tag}' to ${ids.length} job${ids.length === 1 ? '' : 's'}`);
  };

  const handleBulkRemoveTag = (tag: string) => {
    const ids = Array.from(selectedJobIds);
    if (ids.length === 0) return;
    let removedCount = 0;
    ids.forEach((id) => {
      const meta = useJobMetaStore.getState().metaByJobId.get(id);
      const has = (meta?.tags ?? []).some(
        (t) => t.toLowerCase() === tag.toLowerCase(),
      );
      if (has) {
        removeJobTag(id, tag);
        removedCount++;
      }
    });
    toast.success(
      `Removed tag '${tag}' from ${removedCount} job${removedCount === 1 ? '' : 's'}`,
    );
  };

  const handleBulkRerun = async () => {
    const ids = Array.from(selectedJobIds);
    if (ids.length === 0) return;
    const results = await Promise.allSettled(ids.map((id) => jobsApi.run(id)));
    bumpRefresh();
    qc.invalidateQueries({ queryKey: ['jobs'] });
    const started = results.filter((r) => r.status === 'fulfilled').length;
    if (started === ids.length) {
      toast.success(`Started ${started} re-runs`);
    } else {
      toast.warning(
        `Started ${started} of ${ids.length} re-runs (${ids.length - started} failed)`,
      );
    }
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selectedJobIds);
    if (ids.length === 0) return;
    confirmDestructive(async () => {
      const results = await Promise.allSettled(
        ids.map((id) => jobsApi.remove(id)),
      );
      // Clean up meta for each deleted job (harmless no-op if no meta).
      ids.forEach((id) => clearJobMeta(id));
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedJobIds(new Set());
      // If the currently-open detail panel was in the deleted set, close it.
      if (selectedId && ids.includes(selectedId)) {
        setSelectedId(null);
      }
      const deleted = results.filter((r) => r.status === 'fulfilled').length;
      if (deleted === ids.length) {
        toast.success(`Deleted ${deleted} job${deleted === 1 ? '' : 's'}`);
      } else {
        toast.warning(
          `Deleted ${deleted} of ${ids.length} job${ids.length === 1 ? '' : 's'} (${ids.length - deleted} failed)`,
        );
      }
    }, {
      title: `Delete ${ids.length} job${ids.length === 1 ? '' : 's'}?`,
      description:
        'The job records, logs and output references will be permanently removed from the UI. Files on disk are not touched.',
      confirmText: 'Delete',
      cancelText: 'Keep',
    });
  };

  // Task 24-a Feature 2 — derived values for the select-all checkbox
  // + the "Remove tag" dropdown (only shows tags present on ≥1 selected job).
  const sortedIds = React.useMemo(() => sorted.map((j) => j.id), [sorted]);
  const selectAllChecked: boolean | 'indeterminate' =
    selectedJobIds.size === 0
      ? false
      : selectedJobIds.size === sortedIds.length && sortedIds.length > 0
        ? true
        : 'indeterminate';
  const toggleSelectAll = React.useCallback(() => {
    setSelectedJobIds((prev) => {
      if (prev.size === sortedIds.length && sortedIds.length > 0) {
        return new Set();
      }
      return new Set(sortedIds);
    });
  }, [sortedIds]);

  const removableTags = React.useMemo(() => {
    if (selectedJobIds.size === 0) return [] as { tag: string; count: number }[];
    const counts = new Map<string, number>();
    const displayCasing = new Map<string, string>();
    for (const row of allTags) {
      displayCasing.set(row.tag.toLowerCase(), row.tag);
    }
    for (const id of selectedJobIds) {
      const meta = useJobMetaStore.getState().metaByJobId.get(id);
      const seen = new Set<string>();
      for (const tag of meta?.tags ?? []) {
        const key = tag.toLowerCase();
        if (seen.has(key)) continue; // dedupe within a single job
        seen.add(key);
        counts.set(key, (counts.get(key) ?? 0) + 1);
        if (!displayCasing.has(key)) displayCasing.set(key, tag);
      }
    }
    return Array.from(counts.entries())
      .map(([key, count]) => ({
        tag: displayCasing.get(key) ?? key,
        count,
      }))
      .sort((a, b) => a.tag.localeCompare(b.tag, undefined, { sensitivity: 'base' }));
  }, [selectedJobIds, allTags]);

  return (
    <div className="space-y-3">
      <SavedSearchesBar
        currentQuery={query}
        currentStatus={statusFilter}
        currentModelType={modelFilter}
        currentSortBy={sortBy}
        currentSortDir={sortDir}
      />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      {/* Left: jobs list */}
      <div className="space-y-3">
        <Card>
          <CardContent className="focus-ring-21r input-focus-glow-16e space-y-2 rounded-lg border border-transparent p-3">
            <div className="relative">
              <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search jobs…"
                className="focus-ring-bright-23r h-9 pl-8"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 flex-1 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="queued">Queued</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={modelFilter} onValueChange={setModelFilter}>
                <SelectTrigger className="h-8 flex-1 text-xs">
                  <SelectValue placeholder="Model" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All models</SelectItem>
                  <SelectItem value="rfd3">RFD3</SelectItem>
                  <SelectItem value="rfd3na">RFD3NA</SelectItem>
                  <SelectItem value="rf3">RF3</SelectItem>
                  <SelectItem value="protein_mpnn">ProteinMPNN</SelectItem>
                  <SelectItem value="ligand_mpnn">LigandMPNN</SelectItem>
                  <SelectItem value="soluble_mpnn">SolubleMPNN</SelectItem>
                </SelectContent>
              </Select>
              {/*
                Task 20-b — Tags multi-select dropdown filter. Lives between
                the Model Select and the Export dropdown. Open the menu to
                see a checkbox per known tag (with usage count). Selecting
                tags filters the list to jobs that have ANY of the selected
                tags (OR semantics). Empty selection = no tag filtering.
              */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="btn-press-16e h-8 shrink-0 gap-1 px-2.5 text-xs"
                    aria-label="Filter jobs by tag"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Tags</span>
                    {selectedTags.size > 0 ? (
                      <Badge
                        variant="secondary"
                        className="ml-0.5 h-4 min-w-4 px-1 text-[10px] tabular-nums"
                      >
                        {selectedTags.size}
                      </Badge>
                    ) : null}
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Filter by tag
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {allTags.length === 0 ? (
                    <DropdownMenuItem disabled>
                      <Tag className="h-3.5 w-3.5" />
                      <span className="text-muted-foreground">
                        No tags yet — add tags from a job&apos;s detail panel.
                      </span>
                    </DropdownMenuItem>
                  ) : (
                    allTags.map((row) => (
                      <DropdownMenuCheckboxItem
                        key={row.tag}
                        checked={selectedTags.has(row.tag)}
                        onCheckedChange={() => toggleSelectedTag(row.tag)}
                        onSelect={(e) => {
                          // Prevent the menu from closing when a checkbox
                          // item is toggled — the user expects to be able
                          // to multi-select without re-opening the menu.
                          e.preventDefault();
                        }}
                        className="gap-1.5 text-xs"
                      >
                        <span className="truncate">{row.tag}</span>
                        <span className="ml-auto pl-2 text-[10px] tabular-nums text-muted-foreground">
                          {row.count}
                        </span>
                      </DropdownMenuCheckboxItem>
                    ))
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={clearSelectedTags}
                    disabled={selectedTags.size === 0}
                    className="text-xs"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Clear tags
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {/*
                Task 24-a Feature 1 — AND/OR semantics toggle for the tags
                filter. Only renders when 2+ tags are selected (with 0 or
                1 tag, AND/OR is meaningless). The active button gets
                `bg-primary/10 text-primary` Tailwind utilities; both
                buttons use real <Button> elements so they're keyboard
                accessible (Tab to focus, Enter/Space to activate). The
                title attribute explains each mode on hover. State is
                kept as-is when the toggle is hidden (no reset).
              */}
              {selectedTags.size >= 2 && (
                <div
                  className="flex shrink-0 items-center"
                  role="group"
                  aria-label="Tag filter mode"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTagFilterMode('or')}
                    aria-pressed={tagFilterMode === 'or'}
                    title="Match jobs with ANY selected tag"
                    className={cn(
                      'btn-press-16e h-8 shrink-0 rounded-r-none border-r-0 px-2.5 text-xs',
                      tagFilterMode === 'or'
                        ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    OR
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTagFilterMode('and')}
                    aria-pressed={tagFilterMode === 'and'}
                    title="Match jobs with ALL selected tags"
                    className={cn(
                      'btn-press-16e h-8 shrink-0 rounded-l-none px-2.5 text-xs',
                      tagFilterMode === 'and'
                        ? 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    AND
                  </Button>
                </div>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="btn-press-16e h-8 shrink-0 gap-1 px-2.5 text-xs"
                    aria-label="Export jobs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Export {sorted.length} job{sorted.length === 1 ? '' : 's'}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => handleExport('csv')}
                    disabled={sorted.length === 0}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Export as CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => handleExport('json')}
                    disabled={sorted.length === 0}
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    Export as JSON
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </CardContent>
        </Card>

        {/* Section divider — subtle visual separation between filter card
            and the jobs list (Task 16-e polish). */}
        <div className="section-divider-16e text-[10px] uppercase tracking-wider text-muted-foreground">
          Jobs
        </div>

        {/*
          Task 24-a Feature 2 — sticky bulk-action toolbar. Renders above
          the jobs list Card only when 1+ jobs are selected. Uses
          bg-card/95 backdrop-blur for a frosted-glass effect when the
          list scrolls underneath. Buttons wrap to a second row on small
          screens (flex-wrap). Each action iterates over the
          selectedJobIds Set; tag operations go through the existing
          useJobMetaActions store methods, re-run/delete use direct
          jobsApi calls wrapped in Promise.allSettled.
        */}
        {selectedJobIds.size > 0 && (
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-card/95 p-2 shadow-sm backdrop-blur motion-safe:transition-colors">
            <span className="text-sm font-medium">
              {selectedJobIds.size} selected
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={clearSelection}
              title="Clear selection"
              aria-label="Clear selection"
              className="btn-press-16e h-7 gap-1 px-2 text-xs"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  title="Add a tag to all selected jobs"
                  aria-label="Add a tag to all selected jobs"
                  className="btn-press-16e h-7 gap-1 px-2 text-xs"
                >
                  <Tag className="h-3.5 w-3.5" />
                  Add tag…
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Add tag to {selectedJobIds.size} job{selectedJobIds.size === 1 ? '' : 's'}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {allTags.length === 0 ? (
                  <DropdownMenuItem disabled>
                    <Tag className="h-3.5 w-3.5" />
                    <span className="text-muted-foreground">
                      No tags yet — add tags from a job&apos;s detail panel.
                    </span>
                  </DropdownMenuItem>
                ) : (
                  allTags.map((row) => (
                    <DropdownMenuItem
                      key={row.tag}
                      onSelect={() => handleBulkAddTag(row.tag)}
                      className="gap-1.5 text-xs"
                    >
                      <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate">{row.tag}</span>
                      <span className="ml-auto pl-2 text-[10px] tabular-nums text-muted-foreground">
                        {row.count}
                      </span>
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  title="Remove a tag from all selected jobs"
                  aria-label="Remove a tag from all selected jobs"
                  disabled={removableTags.length === 0}
                  className="btn-press-16e h-7 gap-1 px-2 text-xs"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Remove tag…
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Remove tag from {selectedJobIds.size} job{selectedJobIds.size === 1 ? '' : 's'}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {removableTags.length === 0 ? (
                  <DropdownMenuItem disabled>
                    <span className="text-muted-foreground">
                      None of the selected jobs have tags.
                    </span>
                  </DropdownMenuItem>
                ) : (
                  removableTags.map((row) => (
                    <DropdownMenuItem
                      key={row.tag}
                      onSelect={() => handleBulkRemoveTag(row.tag)}
                      className="gap-1.5 text-xs"
                    >
                      <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate">{row.tag}</span>
                      <span className="ml-auto pl-2 text-[10px] tabular-nums text-muted-foreground">
                        {row.count}
                      </span>
                    </DropdownMenuItem>
                  ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="default"
              size="sm"
              onClick={handleBulkRerun}
              title={`Re-run ${selectedJobIds.size} job${selectedJobIds.size === 1 ? '' : 's'}`}
              className="btn-press-16e h-7 gap-1 px-2 text-xs"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Re-run {selectedJobIds.size}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              title={`Delete ${selectedJobIds.size} job${selectedJobIds.size === 1 ? '' : 's'}`}
              className="btn-press-16e h-7 gap-1 px-2 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete {selectedJobIds.size}
            </Button>
          </div>
        )}

        {jobsQ.isLoading ? (
          <JobListSkeleton />
        ) : sorted.length === 0 ? (
          query ? (
            <NoSearchResultsEmptyState query={query} onClear={() => setQuery('')} />
          ) : (
            <NoJobsEmptyState />
          )
        ) : (
          <Card className="overflow-hidden">
            {/*
              Task 24-a Feature 2 — select-all header row. Sits above the
              ScrollArea so it stays visible while the list scrolls. The
              Checkbox's `checked` prop accepts boolean | 'indeterminate';
              Radix renders a minus icon for the indeterminate state. The
              count label shows either "N of M selected" or "M jobs" when
              nothing is selected.
            */}
            <div className="flex items-center gap-2 border-b bg-muted/20 px-3 py-1.5">
              <Checkbox
                checked={selectAllChecked}
                onCheckedChange={toggleSelectAll}
                aria-label="Select all visible jobs"
                className="data-[state-checked]:bg-primary data-[state-checked]:border-primary data-[state-indeterminate]:bg-primary data-[state-indeterminate]:border-primary data-[state-indeterminate]:text-primary-foreground"
              />
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {selectedJobIds.size > 0
                  ? `${selectedJobIds.size} of ${sorted.length} selected`
                  : `${sorted.length} job${sorted.length === 1 ? '' : 's'}`}
              </span>
            </div>
            <ScrollArea className="scrollbar-thin-16e max-h-[70vh]">
              {/* Soft top/bottom scroll shadow indicators — fade in when
                  content overflows above/below the visible region. */}
              <div className="scroll-shadow-top-15d pointer-events-none sticky top-0" aria-hidden />
              <div className="divide-y">
                {sorted.map((job, idx) => {
                  // Task 20-b — per-row pin state, sourced from the parent's
                  // `pinnedIds` Set (a single subscription to the store, not
                  // one per row). Drives the left-border accent, the
                  // "Pinned" badge in the metadata row, and the filled Pin
                  // icon in the action button.
                  const isPinned = pinnedIds.has(job.id);
                  const isBulkSelected = selectedJobIds.has(job.id);
                  return (
                    <div
                      key={job.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(job.id)}
                      onKeyDown={(e) => {
                        // Keyboard a11y for the role="button" row. Enter or
                        // Space selects the job. The Pin button + checkbox
                        // cell below have their own stopPropagation so this
                        // row handler doesn't double-fire when Space is
                        // pressed on them.
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(job.id);
                        }
                      }}
                      aria-pressed={selectedId === job.id}
                      className={cn(
                        'stagger-fade-17r focus-ring-15d group relative flex w-full cursor-pointer items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-accent/50',
                        selectedId === job.id && 'table-row-selected-15d',
                        // Task 20-b — pinned rows get a subtle primary
                        // left-border accent. Combined with the "Pinned"
                        // badge in the metadata row, this gives users an
                        // at-a-glance indicator of why the row is at the
                        // top of the list.
                        // Task 20-d — toast-accent-20r adds a gradient
                        // left stripe (primary → chart-2) for extra polish.
                        isPinned && 'border-l-2 border-l-primary toast-accent-20r',
                      )}
                      style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
                    >
                      {/*
                        Task 24-a Feature 2 — per-row checkbox cell.
                        stopPropagation on both click + keydown so
                        interacting with the checkbox doesn't bubble to
                        the row's role="button" handler (which would open
                        the detail panel). pt-1 nudges the 16px checkbox
                        down 4px so it visually centers with the
                        ModelTypeBadge + StatusBadge in the first content
                        row (whose own row is ~28px tall due to the Pin
                        button).
                      */}
                      <div
                        className="flex shrink-0 items-center pt-1"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={isBulkSelected}
                          onCheckedChange={() => toggleJobSelection(job.id)}
                          aria-label={`Select ${job.title}`}
                          className="data-[state-checked]:bg-primary data-[state-checked]:border-primary"
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <ModelTypeBadge modelType={job.modelType} />
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={job.status} progress={job.progress} />
                            {/*
                              Task 20-b — Pin button. Sibling-positioned at
                              the end of the top row. `e.stopPropagation()`
                              is critical: without it, the click bubbles to
                              the role="button" row wrapper and selects the
                              job, which is not what the user intended by
                              clicking the pin icon.
                            */}
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={isPinned ? `Unpin ${job.title}` : `Pin ${job.title}`}
                              aria-pressed={isPinned}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleJobPin(job.id);
                              }}
                              className={cn(
                                'h-7 w-7 p-0 transition-colors',
                                // Always visible when pinned; otherwise only
                                // on hover/focus so the row stays calm.
                                isPinned
                                  ? 'text-primary hover:bg-primary/10 hover:text-primary'
                                  : 'text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100',
                              )}
                            >
                              {isPinned ? (
                                <Pin className="h-3.5 w-3.5 fill-primary" />
                              ) : (
                                <Pin className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </div>
                        </div>
                        <div className="truncate text-sm font-medium">{job.title}</div>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {new Date(job.createdAt).toLocaleString()}
                          {isPinned && (
                            <Badge
                              variant="outline"
                              className="border-primary/30 bg-primary/10 text-[10px] text-primary"
                            >
                              <Pin className="h-2.5 w-2.5 fill-primary" />
                              Pinned
                            </Badge>
                          )}
                        </div>
                        {job.status === 'running' && (
                          // Task 23-c Fix B — wrap Progress in a progress-track-22r
                          // div so the gradient fill selector applies.
                          <div className="progress-track-22r">
                            <Progress value={job.progress} className="h-1" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="scroll-shadow-bottom-15d pointer-events-none sticky bottom-0" aria-hidden />
            </ScrollArea>
          </Card>
        )}
      </div>

      {/* Right: detail */}
      <div>
        {!selected ? (
          <EmptyState
            icon={ScrollText}
            title="No job selected"
            description="Pick a job from the list to see its inputs, live logs, and results."
          />
        ) : (
          <JobDetail
            job={selected}
            onCancel={handleCancel}
            onRerun={() => rerunMutation.mutate(selected.id)}
            onDelete={handleDelete}
            onDuplicate={() => duplicateMutation.mutate(selected)}
            isCancelling={cancelMutation.isPending}
            isRerunning={rerunMutation.isPending}
            isDeleting={deleteMutation.isPending}
            isDuplicating={duplicateMutation.isPending}
          />
        )}
      </div>
      {confirmDestructiveDialog}
      </div>
    </div>
  );
}

function JobDetail({
  job,
  onCancel,
  onRerun,
  onDelete,
  onDuplicate,
  isCancelling,
  isRerunning,
  isDeleting,
  isDuplicating,
}: {
  job: Job;
  onCancel: () => void;
  onRerun: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  isCancelling: boolean;
  isRerunning: boolean;
  isDeleting: boolean;
  isDuplicating: boolean;
}) {
  const isRunning = job.status === 'running';
  const useLiveStream = isRunning || job.status === 'queued';
  const logsQ = useJobPolling(job.id, isRunning);
  const logs = logsQ.data?.logs ?? job.logs;

  // Task 20-b — Pin toggle in the JobDetail header. Mirrors the pin
  // button on each list row. `useJobMetaPinned` subscribes to just
  // this job's pinned state, so re-renders are scoped to changes on
  // this job only (not every meta mutation across all jobs).
  const isPinned = useJobMetaPinned(job.id);
  const { togglePin: toggleJobPin } = useJobMetaActions();

  return (
    <div className="space-y-4">
      {/* Header card */}
      <Card className="card-sheen-19r">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <ModelTypeBadge modelType={job.modelType} />
                <StatusBadge status={job.status} progress={job.progress} />
                {isPinned && (
                  <Badge
                    variant="outline"
                    className="gap-1 border-primary/30 bg-primary/10 text-primary"
                  >
                    <Pin className="h-3 w-3 fill-primary" />
                    Pinned
                  </Badge>
                )}
                <span className="text-[11px] text-muted-foreground">
                  created {timeAgo(job.createdAt)}
                </span>
              </div>
              <CardTitle className="mt-2 text-lg">{job.title}</CardTitle>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono">{job.outDir}</span>
                {job.startedAt && (
                  <span>· started {timeAgo(job.startedAt)}</span>
                )}
                {job.completedAt && (
                  <span>· finished {timeAgo(job.completedAt)}</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {/*
                Task 20-b — Pin toggle button. Sits first in the action
                cluster (before Cancel / Re-run / Delete) so it's the
                leftmost quick-action. Filled icon + primary tint when
                pinned; outline icon + ghost styling when not.
              */}
              <Button
                variant={isPinned ? 'outline' : 'ghost'}
                size="sm"
                onClick={() => toggleJobPin(job.id)}
                aria-pressed={isPinned}
                aria-label={isPinned ? `Unpin ${job.title}` : `Pin ${job.title}`}
                className={cn(
                  'btn-press-16e',
                  isPinned
                    ? 'border-primary/30 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {isPinned ? (
                  <>
                    <PinOff className="mr-1.5 h-3.5 w-3.5" />
                    Unpin
                  </>
                ) : (
                  <>
                    <Pin className="mr-1.5 h-3.5 w-3.5" />
                    Pin
                  </>
                )}
              </Button>
              {isRunning && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onCancel}
                  disabled={isCancelling}
                  className="btn-press-16e text-destructive"
                >
                  <StopCircle className="mr-1.5 h-3.5 w-3.5" />
                  Cancel
                </Button>
              )}
              {(job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') && (
                <Button variant="outline" size="sm" onClick={onRerun} disabled={isRerunning} className="btn-press-16e">
                  {isRerunning ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Re-run
                </Button>
              )}
              {/*
                Task 24-a Feature 3 — Duplicate job. POSTs to /api/jobs
                with a payload cloned from the current job's inputPayload
                (+ cliArgs + outDir, which the API requires) but with a
                new title (`<original> (copy)`) and the same modelType.
                On success the parent's duplicateMutation.onSuccess
                toasts "Duplicated as '<new title>'" and calls
                setSelectedId(newJob.id) so the new job's detail panel
                opens immediately. Always available (any job state) so
                users can clone queued/running jobs to tweak inputs.
                Disabled while the request is in flight to prevent
                double-submits.
              */}
              <Button
                variant="outline"
                size="sm"
                onClick={onDuplicate}
                disabled={isDuplicating}
                title="Create a copy of this job"
                aria-label={`Duplicate ${job.title}`}
                className="btn-press-16e"
              >
                {isDuplicating ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                Duplicate
              </Button>
              {/*
                Task 20-c — Markdown report export. Sits between Re-run and
                Delete. Generates a {job.id}-report.md download with the job's
                full metadata, CLI args, input payload, result metrics,
                output files, sequences, and logs. Always available (even for
                running jobs) so users can snapshot the current state.
              */}
              <JobReportExport job={job} />
              <Button
                variant="ghost"
                size="sm"
                onClick={onDelete}
                disabled={isDeleting}
                className="btn-press-16e text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </CardHeader>
        {isRunning && (
          <CardContent className="pt-0">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Progress</span>
                <span className="metric-value-20r font-mono text-sm">{job.progress}%</span>
              </div>
              <div className="progress-track-22r">
                <Progress value={job.progress} />
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Tabs: Logs / Input / Result */}
      <Tabs defaultValue="logs">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="logs" className="tab-underline-16e tab-active-glow-20r gap-1.5">
            <ScrollText className="h-3.5 w-3.5" /> Logs
          </TabsTrigger>
          <TabsTrigger value="input" className="tab-underline-16e tab-active-glow-20r gap-1.5">
            <FileJson className="h-3.5 w-3.5" /> Input
          </TabsTrigger>
          <TabsTrigger value="result" className="tab-underline-16e tab-active-glow-20r gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Result
          </TabsTrigger>
        </TabsList>

        {/* Logs */}
        <TabsContent value="logs">
          {useLiveStream ? (
            <LiveLogStream
              jobId={job.id}
              modelType={job.modelType}
              initialLogs={logs}
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="flex items-center justify-between border-b px-4 py-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono">$ {job.modelType} design</span>
                    {isRunning && (
                      <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/10 text-primary">
                        <Loader2 className="h-3 w-3 animate-spin" /> streaming
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      navigator.clipboard.writeText(logs);
                      toast.success('Logs copied');
                    }}
                  >
                    <ArrowDownToLine className="mr-1 h-3 w-3" /> Copy
                  </Button>
                </div>
                <ScrollArea className="h-[420px] scrollbar-thin">
                  {logs ? (
                    <pre className="relative whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-foreground/90 scanlines">
                      {logs}
                    </pre>
                  ) : (
                    <div className="p-4">
                      <LogsSkeleton />
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Input */}
        <TabsContent value="input">
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Input payload</CardTitle>
              </CardHeader>
              <CardContent>
                <JsonEditor
                  value={prettyJson(job.inputPayload)}
                  onChange={() => {}}
                  readOnly
                  minHeight={280}
                  ariaLabel="job input payload"
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">CLI invocation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Hydra overrides
                  </div>
                  <JsonEditor
                    value={job.cliArgs || '(none)'}
                    onChange={() => {}}
                    language="bash"
                    readOnly
                    minHeight={120}
                    ariaLabel="job cli args"
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                    Full command
                  </div>
                  <pre className="overflow-x-auto rounded-md border bg-muted/30 p-3 font-mono text-xs">
                    {buildFullCommand(job)}
                  </pre>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md border p-2">
                    <div className="text-[10px] uppercase text-muted-foreground">Out dir</div>
                    <div className="truncate font-mono">{job.outDir}</div>
                  </div>
                  <div className="rounded-md border p-2">
                    <div className="text-[10px] uppercase text-muted-foreground">Model</div>
                    <div className="font-mono">{job.modelType}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Result */}
        <TabsContent value="result">
          {!job.result ? (
            <EmptyState
              icon={CheckCircle2}
              title="No result yet"
              description={isRunning ? 'Job is still running…' : 'Run the job to see results.'}
            />
          ) : (
            <JobResultPanel job={job} />
          )}
        </TabsContent>
      </Tabs>

      {/* Task 19-d — dotted divider between the logs/metrics Tabs section
          and the Tags & Notes annotation surface. */}
      <hr className="divider-dots-19r" aria-hidden />

      {/* Task 19-c — Tags & Notes panel. Sits AFTER the logs/metrics
          (Tabs) section and BEFORE the outer JobDetail wrapper closes
          so the action buttons in the header card remain visually
          separated from the annotation surface. */}
      <JobTagsNotes jobId={job.id} className="mt-4" />
    </div>
  );
}

function JobResultPanel({ job }: { job: Job }) {
  const r = job.result!;
  const isMpnn =
    job.modelType === 'protein_mpnn' ||
    job.modelType === 'ligand_mpnn' ||
    job.modelType === 'soluble_mpnn';
  return (
    <div className="space-y-4">
      {/* Summary card with metrics + sparklines */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-primary" />
              Summary
            </CardTitle>
            <Badge variant="outline" className="text-[10px]">
              {r.durationSec.toFixed(1)}s
              {typeof r.seed === 'number' && r.seed > 0 && ` · seed ${r.seed}`}
              {typeof r.sampleCount === 'number' && ` · ${r.sampleCount} samples`}
            </Badge>
          </div>
          <CardDescription className="text-xs text-muted-foreground">{r.summary}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="stat-grid-22r grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {r.metrics.map((m, i) => {
              // Pull a per-metric sparkline if available
              const trace = r.metricTrace?.[i]?.values;
              return (
                <div
                  key={m.label}
                  className="stat-card-23r group relative overflow-hidden rounded-md border bg-muted/30 p-2.5 transition-colors hover:bg-muted/50"
                >
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {m.label}
                  </div>
                  <div className="metric-value-glow-15d mt-0.5 text-lg font-semibold tabular-nums">{m.value}</div>
                  {m.hint && <div className="text-[10px] text-muted-foreground">{m.hint}</div>}
                  {trace && trace.length > 1 && (
                    <div className="mt-1.5 h-7 opacity-80">
                      <Sparkline
                        data={trace}
                        height={28}
                        color="var(--primary)"
                        showDots
                        strokeWidth={1.2}
                        ariaLabel={`${m.label} trace`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" /> Duration:{' '}
              <span className="font-mono">{r.durationSec.toFixed(1)}s</span>
            </span>
            {typeof r.seed === 'number' && (
              <span>Seed: <span className="font-mono">{r.seed}</span></span>
            )}
            {typeof r.sampleCount === 'number' && (
              <span>Samples: <span className="font-mono">{r.sampleCount}</span></span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Per-residue confidence trace for RF3 */}
      {r.confidenceTrace && r.confidenceTrace.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <TrendingUp className="h-4 w-4 text-primary" />
                Per-residue pLDDT trace
              </CardTitle>
              <Badge variant="outline" className="text-[10px]">
                {r.confidenceTrace.length} residues · mean{' '}
                {(
                  r.confidenceTrace.reduce((a, b) => a + b, 0) / r.confidenceTrace.length
                ).toFixed(1)}
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Per-residue confidence (0–100). Higher = more confident. Hover for value.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-28 w-full">
              <Sparkline
                data={r.confidenceTrace}
                height={112}
                color="var(--primary)"
                showGrid
                strokeWidth={1.4}
                ariaLabel="per-residue pLDDT"
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
              <span>N-term</span>
              <span>residue index</span>
              <span>C-term</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sequences for MPNN-family jobs */}
      {isMpnn && r.sequences && r.sequences.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Boxes className="h-4 w-4 text-primary" />
              Designed sequences
            </CardTitle>
            <CardDescription className="text-xs">
              {r.sequences.length} sequences sampled at T=0.1. Hover any residue for its
              classification.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SequenceViewer
              rows={r.sequences.map((s, i) => ({
                id: s.label + i,
                label: s.label,
                sequence: s.sequence,
                description: s.description,
              }))}
              title="Sampled sequences"
              wrapWidth={50}
              rulerEvery={10}
            />
          </CardContent>
        </Card>
      )}

      {/* Output files */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Output files</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {r.outputFiles.map((f) => (
            <div
              key={f.name}
              className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 transition-colors hover:bg-muted/50"
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileIcon kind={f.kind} />
                <span className="truncate font-mono text-xs">{f.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[10px] uppercase">{f.kind}</Badge>
                <span className="text-[10px] text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
                <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Download">
                  <Download className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Real 3D structure viewer */}
      {job.outputStructure && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Boxes className="h-4 w-4 text-primary" />
                  3D structure preview
                </CardTitle>
                <CardDescription className="mt-0.5 text-[11px]">
                  Rendered with 3Dmol.js. Drag to rotate, scroll to zoom, shift+drag to pan.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-[10px]">
                {job.outputStructure.split('.').pop()?.toUpperCase() ?? 'CIF'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <StructureViewer
              data={SAMPLE_CIF}
              format="cif"
              style="cartoon"
              colorBy="spectrum"
              height={380}
              filename={job.outputStructure.split('/').pop() ?? 'model.cif'}
            />
            <p className="mt-2 text-[11px] text-muted-foreground">
              <span className="font-medium">Note:</span> In a production deployment, the
              CIF/PDB bytes are streamed from <code className="font-mono">{job.outputStructure}</code>{' '}
              on disk. This preview uses a representative sample structure.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function FileIcon({ kind }: { kind: 'cif' | 'csv' | 'json' | 'pdb' | 'log' | 'txt' }) {
  if (kind === 'cif' || kind === 'pdb') return <FileText className="h-3.5 w-3.5 text-primary" />;
  if (kind === 'csv') return <FileText className="h-3.5 w-3.5 text-chart-2" />;
  if (kind === 'json') return <FileJson className="h-3.5 w-3.5 text-chart-3" />;
  return <FileText className="h-3.5 w-3.5 text-muted-foreground" />;
}

function buildFullCommand(job: Job): string {
  const base =
    job.modelType === 'rf3'
      ? 'rf3 fold'
      : job.modelType === 'rfd3' || job.modelType === 'rfd3na'
        ? 'rfd3 design'
        : job.modelType === 'ligand_mpnn'
          ? 'ligandmpnn'
          : 'mpnn';
  const args = job.cliArgs
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ');
  return `${base} out_dir=${job.outDir}${args ? ' ' + args : ''}`;
}

function prettyJson(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}

function timeAgo(iso: string): string {
  const d = new Date(iso).getTime();
  const sec = Math.floor((Date.now() - d) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
