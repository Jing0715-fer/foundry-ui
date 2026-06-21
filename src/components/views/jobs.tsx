'use client';

import * as React from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileJson,
  FileText,
  Filter,
  Loader2,
  PlayCircle,
  ScrollText,
  StopCircle,
  Trash2,
  XCircle,
  TrendingUp,
  Activity,
  Boxes,
} from 'lucide-react';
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

export function JobsView() {
  const jobsQ = useJobs();
  const pendingJobId = useAppStore((s) => s.pendingJobId);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const qc = useQueryClient();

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

  const filtered = jobs.filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (modelFilter !== 'all' && j.modelType !== modelFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      if (!j.title.toLowerCase().includes(q) && !j.outDir.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // Apply the sort saved alongside the smart filter. Defaults preserve the
  // API's natural order (createdAt desc) — the list looks identical until a
  // user applies a saved search with a different sort.
  const sorted = React.useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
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
  }, [filtered, sortBy, sortDir]);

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
    onSuccess: () => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedId(null);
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
          <CardContent className="input-focus-glow-16e space-y-2 rounded-lg border border-transparent p-3">
            <div className="relative">
              <Filter className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search jobs…"
                className="h-9 pl-8"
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
            <ScrollArea className="scrollbar-thin-16e max-h-[70vh]">
              {/* Soft top/bottom scroll shadow indicators — fade in when
                  content overflows above/below the visible region. */}
              <div className="scroll-shadow-top-15d pointer-events-none sticky top-0" aria-hidden />
              <div className="divide-y">
                {sorted.map((job, idx) => (
                  <button
                    key={job.id}
                    onClick={() => setSelectedId(job.id)}
                    className={cn(
                      'stagger-fade-17r focus-ring-15d flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/50',
                      selectedId === job.id && 'table-row-selected-15d',
                    )}
                    style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <ModelTypeBadge modelType={job.modelType} />
                      <StatusBadge status={job.status} progress={job.progress} />
                    </div>
                    <div className="truncate text-sm font-medium">{job.title}</div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {new Date(job.createdAt).toLocaleString()}
                    </div>
                    {job.status === 'running' && (
                      <Progress value={job.progress} className="h-1" />
                    )}
                  </button>
                ))}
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
            isCancelling={cancelMutation.isPending}
            isRerunning={rerunMutation.isPending}
            isDeleting={deleteMutation.isPending}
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
  isCancelling,
  isRerunning,
  isDeleting,
}: {
  job: Job;
  onCancel: () => void;
  onRerun: () => void;
  onDelete: () => void;
  isCancelling: boolean;
  isRerunning: boolean;
  isDeleting: boolean;
}) {
  const isRunning = job.status === 'running';
  const useLiveStream = isRunning || job.status === 'queued';
  const logsQ = useJobPolling(job.id, isRunning);
  const logs = logsQ.data?.logs ?? job.logs;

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
                <span className="font-mono">{job.progress}%</span>
              </div>
              <Progress value={job.progress} />
            </div>
          </CardContent>
        )}
      </Card>

      {/* Tabs: Logs / Input / Result */}
      <Tabs defaultValue="logs">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="logs" className="tab-underline-16e gap-1.5">
            <ScrollText className="h-3.5 w-3.5" /> Logs
          </TabsTrigger>
          <TabsTrigger value="input" className="tab-underline-16e gap-1.5">
            <FileJson className="h-3.5 w-3.5" /> Input
          </TabsTrigger>
          <TabsTrigger value="result" className="tab-underline-16e gap-1.5">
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
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {r.metrics.map((m, i) => {
              // Pull a per-metric sparkline if available
              const trace = r.metricTrace?.[i]?.values;
              return (
                <div
                  key={m.label}
                  className="group relative overflow-hidden rounded-md border bg-muted/30 p-2.5 transition-colors hover:bg-muted/50"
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
