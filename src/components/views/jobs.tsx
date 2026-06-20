'use client';

import * as React from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  FileText,
  Filter,
  ListChecks,
  Loader2,
  PlayCircle,
  ScrollText,
  StopCircle,
  Trash2,
  XCircle,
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
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ModelTypeBadge,
  StatusBadge,
  EmptyState,
  SectionTitle,
} from '@/components/shared/ui';
import { JsonEditor } from '@/components/json-editor';
import { toast } from 'sonner';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';

export function JobsView() {
  const jobsQ = useJobs();
  const pendingJobId = useAppStore((s) => s.pendingJobId);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const qc = useQueryClient();

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [modelFilter, setModelFilter] = React.useState<string>('all');
  const [query, setQuery] = React.useState('');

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

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      {/* Left: jobs list */}
      <div className="space-y-3">
        <Card>
          <CardContent className="space-y-2 p-3">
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
            </div>
          </CardContent>
        </Card>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No jobs"
            description="Submit a job from the RFD3, RF3 or MPNN designer."
          />
        ) : (
          <Card className="overflow-hidden">
            <ScrollArea className="max-h-[70vh]">
              <div className="divide-y">
                {filtered.map((job) => (
                  <button
                    key={job.id}
                    onClick={() => setSelectedId(job.id)}
                    className={cn(
                      'flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/50',
                      selectedId === job.id && 'bg-accent',
                    )}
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
            onCancel={() => cancelMutation.mutate(selected.id)}
            onRerun={() => rerunMutation.mutate(selected.id)}
            onDelete={() => deleteMutation.mutate(selected.id)}
            isCancelling={cancelMutation.isPending}
            isRerunning={rerunMutation.isPending}
            isDeleting={deleteMutation.isPending}
          />
        )}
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
  const logsQ = useJobPolling(job.id, isRunning);
  const logs = logsQ.data?.logs ?? job.logs;

  return (
    <div className="space-y-4">
      {/* Header card */}
      <Card>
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
                  className="text-destructive"
                >
                  <StopCircle className="mr-1.5 h-3.5 w-3.5" />
                  Cancel
                </Button>
              )}
              {(job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') && (
                <Button variant="outline" size="sm" onClick={onRerun} disabled={isRerunning}>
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
                className="text-destructive hover:bg-destructive/10"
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
          <TabsTrigger value="logs" className="gap-1.5">
            <ScrollText className="h-3.5 w-3.5" /> Logs
          </TabsTrigger>
          <TabsTrigger value="input" className="gap-1.5">
            <FileJson className="h-3.5 w-3.5" /> Input
          </TabsTrigger>
          <TabsTrigger value="result" className="gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" /> Result
          </TabsTrigger>
        </TabsList>

        {/* Logs */}
        <TabsContent value="logs">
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
              <ScrollArea className="h-[420px]">
                <pre className="whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-foreground/90">
                  {logs || '(no logs yet)'}
                </pre>
              </ScrollArea>
            </CardContent>
          </Card>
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
    </div>
  );
}

function JobResultPanel({ job }: { job: Job }) {
  const r = job.result!;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{r.summary}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {r.metrics.map((m) => (
              <div key={m.label} className="rounded-md border bg-muted/30 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {m.label}
                </div>
                <div className="mt-0.5 text-lg font-semibold tabular-nums">{m.value}</div>
                {m.hint && <div className="text-[10px] text-muted-foreground">{m.hint}</div>}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>Duration: <span className="font-mono">{r.durationSec.toFixed(1)}s</span></span>
            {typeof r.seed === 'number' && <span>Seed: <span className="font-mono">{r.seed}</span></span>}
            {typeof r.sampleCount === 'number' && <span>Samples: <span className="font-mono">{r.sampleCount}</span></span>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Output files</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {r.outputFiles.map((f) => (
            <div
              key={f.name}
              className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2"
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

      {job.outputStructure && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Structure preview (simulated)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-64 items-center justify-center rounded-md border bg-gradient-to-br from-muted/40 to-background">
              <div className="text-center">
                <FileText className="mx-auto mb-2 h-12 w-12 text-muted-foreground/60" />
                <div className="font-mono text-xs text-muted-foreground">{job.outputStructure}</div>
                <p className="mt-2 max-w-md text-[11px] text-muted-foreground">
                  In a production deployment, this panel renders the produced CIF/PDB with 3Dmol.js.
                </p>
              </div>
            </div>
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
