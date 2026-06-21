'use client';

import * as React from 'react';
import {
  Check,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCheckpoints } from '@/components/shared/hooks';
import { checkpointsApi } from '@/lib/api';
import { MODELS, getModel } from '@/lib/foundry-data';
import type { ModelType } from '@/lib/types';
import { useAppStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ModelIcon, ModelTypeBadge, Stat, EmptyState } from '@/components/shared/ui';
import { ModelsGridSkeleton } from '@/components/skeletons';
import { ComingSoonState, NoSearchResultsEmptyState } from '@/components/empty-states';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';
import { SmartTooltip } from '@/components/ui/smart-tooltip';

export function ModelsView() {
  const ckptsQ = useCheckpoints();
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const checkpointDir = useAppStore((s) => s.checkpointDir);
  const [filter, setFilter] = React.useState<'all' | 'installed' | 'available'>('all');
  const [modelFilter, setModelFilter] = React.useState<string>('all');
  const [query, setQuery] = React.useState('');
  const [installing, setInstalling] = React.useState<Record<string, boolean>>({});
  const qc = useQueryClient();

  // Task 15-e — wire `confirmDestructive` preference into the Remove-checkpoint
  // (uninstall) action. The dialog is rendered at the bottom of this view.
  const { confirm: confirmDestructive, dialog: confirmDestructiveDialog } =
    useConfirmDestructive();

  const handleUninstall = (id: string, name: string) =>
    confirmDestructive(() => uninstallMutation.mutate(id), {
      title: `Remove checkpoint "${name}"?`,
      description:
        'The checkpoint file will be deleted from disk. Jobs that reference this checkpoint will fail until you re-install it. Equivalent to deleting the file from the checkpoint directory.',
      confirmText: 'Remove',
      cancelText: 'Cancel',
    });

  const ckpts = ckptsQ.data ?? [];

  const filtered = ckpts.filter((c) => {
    if (filter === 'installed' && !c.installed) return false;
    if (filter === 'available' && c.installed) return false;
    if (modelFilter !== 'all' && c.modelType !== modelFilter) return false;
    if (query) {
      const q = query.toLowerCase();
      if (
        !c.name.toLowerCase().includes(q) &&
        !c.variant?.toLowerCase().includes(q) &&
        !c.description?.toLowerCase().includes(q)
      )
        return false;
    }
    return true;
  });

  const grouped = (() => {
    const map = new Map<ModelType, typeof ckpts>();
    for (const c of filtered) {
      const arr = map.get(c.modelType) ?? [];
      arr.push(c);
      map.set(c.modelType, arr);
    }
    return Array.from(map.entries());
  })();

  const installedCount = ckpts.filter((c) => c.installed).length;
  const totalSize = ckpts
    .filter((c) => c.installed)
    .reduce((acc, c) => acc + parseSize(c.size), 0);

  const installMutation = useMutation({
    mutationFn: ({ name, modelType }: { name: string; modelType: ModelType }) =>
      checkpointsApi.install(name, modelType),
    onMutate: ({ name }) => {
      setInstalling((s) => ({ ...s, [name]: true }));
    },
    onSuccess: (_d, vars) => {
      setInstalling((s) => {
        const next = { ...s };
        delete next[vars.name];
        return next;
      });
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['checkpoints'] });
      toast.success(`Installed ${vars.name}`, {
        description: `Available at ${checkpointDir}`,
      });
    },
    onError: (e: Error, vars) => {
      setInstalling((s) => {
        const next = { ...s };
        delete next[vars.name];
        return next;
      });
      toast.error(`Install failed: ${e.message}`);
    },
  });

  const uninstallMutation = useMutation({
    mutationFn: (id: string) => checkpointsApi.uninstall(id),
    onSuccess: () => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['checkpoints'] });
      toast.success('Checkpoint removed');
    },
  });

  const installBaseModels = useMutation({
    mutationFn: async () => {
      // Install the default recommended checkpoint for each model
      const targets = [
        { modelType: 'rfd3' as ModelType, name: 'rfd3-latest' },
        { modelType: 'rfd3na' as ModelType, name: 'rfd3na-latest' },
        { modelType: 'rf3' as ModelType, name: 'rf3-foundry-01-24-latest' },
        { modelType: 'protein_mpnn' as ModelType, name: 'proteinmpnn-v_48_020' },
        { modelType: 'ligand_mpnn' as ModelType, name: 'ligandmpnn-v_32_010_25' },
        { modelType: 'soluble_mpnn' as ModelType, name: 'solublempnn-v_48_020' },
      ];
      for (const t of targets) {
        await checkpointsApi.install(t.name, t.modelType);
      }
    },
    onSuccess: () => {
      bumpRefresh();
      qc.invalidateQueries({ queryKey: ['checkpoints'] });
      toast.success('Base models installed', {
        description: 'RFD3, RF3, and MPNN family weights are ready.',
      });
    },
  });

  return (
    <div className="space-y-6">
      {/* Stats row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Available" value={ckpts.length} icon={Package} />
        <Stat label="Installed" value={installedCount} icon={Check} hint={`${ckpts.length - installedCount} pending`} />
        <Stat label="Disk used (sim.)" value={formatSize(totalSize)} icon={HardDrive} />
        <Stat label="Checkpoint dir" value={<span className="font-mono text-xs">{checkpointDir}</span>} icon={Download} />
      </div>

      {/* Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search checkpoints…"
                className="focus-ring-soft-24r h-9 pl-8 pr-8 focus-ring-14e"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search checkpoints by name, variant or description"
              />
              {query && (
                <SmartTooltip
                  content="Clear search"
                  contentClassName="tooltip-content-14e"
                >
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="focus-ring-14e absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </SmartTooltip>
              )}
            </div>
            <Select value={modelFilter} onValueChange={setModelFilter}>
              <SelectTrigger className="h-9 w-full sm:w-44">
                <SelectValue placeholder="Model" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All models</SelectItem>
                {MODELS.map((m) => (
                  <SelectItem key={m.type} value={m.type}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border p-0.5">
              {(['all', 'installed', 'available'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    'rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                    filter === f
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => ckptsQ.refetch()}
              disabled={ckptsQ.isFetching}
              aria-label="Refresh checkpoint list"
              className="focus-ring-soft-24r focus-ring-14e"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', ckptsQ.isFetching && 'animate-spin')} aria-hidden />
              <span className="sr-only">Refresh</span>
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  onClick={() => installBaseModels.mutate()}
                  disabled={installBaseModels.isPending}
                  className="focus-ring-14e"
                  aria-label="Install base models (RFD3, RF3, MPNN family)"
                >
                  {installBaseModels.isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  )}
                  Install base-models
                </Button>
              </TooltipTrigger>
              <TooltipContent className="tooltip-content-14e">
                Installs the recommended default checkpoint for every model family (RFD3, RFD3NA,
                RF3, ProteinMPNN, LigandMPNN, SolubleMPNN) in one go. Equivalent to
                <code className="font-mono"> foundry install base-models</code>.
              </TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      {/* Checkpoint groups */}
      {ckptsQ.isLoading ? (
        <ModelsGridSkeleton />
      ) : filtered.length === 0 ? (
        query ? (
          <NoSearchResultsEmptyState query={query} onClear={() => setQuery('')} />
        ) : (
          <EmptyState
            icon={Package}
            title="No checkpoints match"
            description="Try clearing filters or installing the base models."
          />
        )
      ) : (
        <div className="space-y-6">
          {grouped.map(([modelType, items]) => {
            const model = getModel(modelType);
            if (!model) return null;
            return (
              <div key={modelType}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ModelIcon name={model.icon} className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-semibold">{model.name}</h3>
                    <Badge variant="outline" className="text-[10px]">{model.category}</Badge>
                  </div>
                  <span className="stat-pill-21r text-[11px] text-muted-foreground">
                    {items.filter((c) => c.installed).length}/{items.length} installed
                  </span>
                </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((c) => {
                    const isInstalling = installing[c.name];
                    return (
                      <Card key={c.id} className={cn('card-hover-21r card-hover-lift flex flex-col', c.installed && 'border-primary/30')}>
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <CardTitle className="flex items-center gap-2 text-sm">
                                <span className="truncate font-mono">{c.name}</span>
                              </CardTitle>
                              <CardDescription className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                {c.variant && <Badge variant="secondary" className="text-[10px]">{c.variant}</Badge>}
                                {c.size && <span className="text-[10px]">{c.size}</span>}
                              </CardDescription>
                            </div>
                            {c.installed ? (
                              <SmartTooltip
                                content="This checkpoint is on disk and ready to use by RFD3 / RF3 / MPNN runs."
                                contentClassName="tooltip-content-14e"
                              >
                                <span className="inline-flex">
                                  <Badge variant="outline" className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600">
                                    <Check className="h-3 w-3" /> Installed
                                  </Badge>
                                </span>
                              </SmartTooltip>
                            ) : (
                              <SmartTooltip
                                content="Not yet installed. Click Install below to download."
                                contentClassName="tooltip-content-14e"
                              >
                                <span className="inline-flex">
                                  <Badge variant="outline" className="gap-1">
                                    <span className="status-dot-21r is-queued h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                                    Available
                                  </Badge>
                                </span>
                              </SmartTooltip>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent className="flex-1 pb-3">
                          <p className="text-xs text-muted-foreground">
                            {c.description ?? 'No description.'}
                          </p>
                          {c.url && (
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Direct download
                            </a>
                          )}
                        </CardContent>
                        {/* Installing progress bar — shown above the action row
                            while the install mutation is in flight. Uses the
                            .installing-pulse-14e animated stripes. */}
                        {isInstalling && (
                          <div className="px-4 pt-1">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div className="installing-pulse-14e h-full w-2/3 rounded-full" aria-hidden />
                            </div>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              Downloading…
                            </p>
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2 border-t bg-muted/30 px-4 py-2">
                          {c.installed ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive focus-ring-14e"
                                  onClick={() => handleUninstall(c.id, c.name)}
                                  disabled={uninstallMutation.isPending}
                                  aria-label={`Remove checkpoint ${c.name} from disk`}
                                >
                                  <Trash2 className="mr-1 h-3 w-3" aria-hidden /> Remove
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="tooltip-content-14e">
                                Deletes the checkpoint file from disk. Jobs that reference this checkpoint
                                will fail until you re-install it. Equivalent to manual file deletion from
                                the checkpoint directory.
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="sm"
                                  className="h-7 text-xs focus-ring-14e"
                                  onClick={() => installMutation.mutate({ name: c.name, modelType: c.modelType })}
                                  disabled={isInstalling}
                                  aria-label={`Install checkpoint ${c.name}`}
                                >
                                  {isInstalling ? (
                                    <>
                                      <Loader2 className="mr-1 h-3 w-3 animate-spin" aria-hidden />
                                      Installing…
                                    </>
                                  ) : (
                                    <>
                                      <Download className="mr-1 h-3 w-3" aria-hidden />
                                      Install
                                    </>
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="tooltip-content-14e">
                                Downloads and registers this checkpoint with Foundry. Once finished, jobs of
                                this model type will pick it up automatically. Equivalent to
                                <code className="font-mono"> foundry install {c.name}</code>.
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Info banner */}
      <Card className="border-dashed bg-muted/30">
        <CardContent className="flex flex-col gap-2 p-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-medium text-foreground">CLI equivalent:</span>{' '}
            <code className="rounded bg-background px-1.5 py-0.5 font-mono">foundry install base-models --checkpoint-dir {checkpointDir}</code>
          </div>
          <div>Foundry searches <code className="font-mono">~/.foundry/checkpoints</code> plus <code className="font-mono">$FOUNDRY_CHECKPOINT_DIRS</code>.</div>
        </CardContent>
      </Card>

      {/* Coming-soon placeholder for future "Train your own" section */}
      <ComingSoonState
        title="Custom checkpoints coming soon"
        description="In a future release you'll be able to register locally-trained RFD3 / RF3 weights as first-class checkpoints with one click."
      />
      {confirmDestructiveDialog}
    </div>
  );
}

function parseSize(s?: string): number {
  if (!s) return 0;
  const m = s.match(/([\d.]+)\s*(GB|MB|KB)?/i);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const unit = (m[2] ?? 'MB').toUpperCase();
  const mult = unit === 'GB' ? 1024 : unit === 'KB' ? 0.001 : 1;
  return n * mult;
}

function formatSize(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${mb.toFixed(0)} MB`;
  return `${(mb * 1024).toFixed(0)} KB`;
}
