'use client';

import * as React from 'react';
import { toast } from 'sonner';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ClipboardCopy,
  Edit3,
  ExternalLink,
  FileJson,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Settings2,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Workflow,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MODELS, getModel } from '@/lib/foundry-data';
import type { ModelType } from '@/lib/types';
import { SectionTitle, ModelTypeBadge } from '@/components/shared/ui';
import { JsonEditor } from '@/components/json-editor';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';
import { Switch } from '@/components/ui/switch';
import { jobsApi } from '@/lib/api';
import { useAppStore } from '@/lib/store';
import { setPendingJobDetail } from '@/lib/pending-job-detail';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type StageStatus = 'pending' | 'configured' | 'running' | 'done';

export interface PipelineStage {
  id: string;
  modelType: ModelType;
  title: string;
  inputPayload: string;
  cliArgs: string;
  summary: string;
  status: StageStatus;
  /** Optional output directory override. When empty, the API assigns one. */
  outDir?: string;
  /** Set when this stage successfully created a Job row via POST /api/jobs. */
  createdJobId?: string;
  /** Set when the run failed at this stage — used to render a red ring. */
  runError?: boolean;
  /** Set when the user chose to skip this stage after a failure — renders an amber ring. */
  skipped?: boolean;
}

export interface PipelineSpec {
  name: string;
  stages: PipelineStage[];
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Constants & helpers
// ---------------------------------------------------------------------------

const CHART_COLORS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'] as const;
type ChartColor = (typeof CHART_COLORS)[number];

function chartColorForIndex(i: number): ChartColor {
  return CHART_COLORS[i % CHART_COLORS.length];
}

const STRIPE_CLASSES: Record<ChartColor, string> = {
  'chart-1': 'from-chart-1 to-emerald-400',
  'chart-2': 'from-chart-2 to-teal-400',
  'chart-3': 'from-chart-3 to-violet-400',
  'chart-4': 'from-chart-4 to-amber-400',
  'chart-5': 'from-chart-5 to-rose-400',
};

const STAGE_DOT_CLASSES: Record<ChartColor, string> = {
  'chart-1': 'bg-chart-1',
  'chart-2': 'bg-chart-2',
  'chart-3': 'bg-chart-3',
  'chart-4': 'bg-chart-4',
  'chart-5': 'bg-chart-5',
};

const CURRENT_KEY = 'foundry:pipeline:current';
const SAVED_PREFIX = 'foundry:pipeline:';
const SAVED_INDEX_KEY = 'foundry:pipelines:index';

function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function nowIso(): string {
  return new Date().toISOString();
}

function defaultPayload(modelType: ModelType): string {
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na':
      return JSON.stringify(
        {
          name: 'pipeline_stage',
          components: [
            {
              contig: 'A1-100/0 B1-10',
              sequence: '',
              predict: true,
            },
          ],
          defaults: { num_designs: 8, num_timesteps: 200, n_recycle: 3 },
        },
        null,
        2,
      );
    case 'rf3':
      return JSON.stringify(
        {
          name: 'pipeline_validate',
          components: [
            { seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK', chain_id: 'A' },
          ],
        },
        null,
        2,
      );
    case 'protein_mpnn':
    case 'ligand_mpnn':
    case 'soluble_mpnn':
      return JSON.stringify(
        {
          name: 'pipeline_mpnn',
          input_pdb: '/path/to/backbone.pdb',
          designed_residues: ['A1,A2,A3,A4,A5'],
          num_seq_per_target: 8,
          sampling_temp: '0.2',
        },
        null,
        2,
      );
    default:
      return '{}';
  }
}

function defaultCliArgs(modelType: ModelType): string {
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na':
      return 'dump_trajectories=True\nprevalidate_inputs=True';
    case 'rf3':
      return 'ckpt_path=~/.foundry/checkpoints/rf3_latest.ckpt';
    case 'protein_mpnn':
      return 'model_type=protein_mpnn\nis_legacy_weights=True';
    case 'ligand_mpnn':
      return 'model_type=ligand_mpnn';
    case 'soluble_mpnn':
      return 'model_type=soluble_mpnn';
    default:
      return '';
  }
}

function defaultSummary(modelType: ModelType): string {
  switch (modelType) {
    case 'rfd3':
      return '8 designs · T=200 · 3 recycles';
    case 'rfd3na':
      return '8 NA designs · T=200 · 3 recycles';
    case 'rf3':
      return 'Single-chain fold · Latest ckpt';
    case 'protein_mpnn':
      return '8 seqs · T=0.2 · σ=0.20';
    case 'ligand_mpnn':
      return '8 seqs · T=0.2 · ctx=25';
    case 'soluble_mpnn':
      return '8 seqs · T=0.2 · soluble';
    default:
      return '';
  }
}

function defaultTitle(modelType: ModelType, idx: number): string {
  const m = getModel(modelType);
  const base = m?.shortName ?? modelType;
  return `Stage ${idx} · ${base}`;
}

function nextStageSuggestion(prev?: ModelType): ModelType {
  if (!prev) return 'rfd3';
  switch (prev) {
    case 'rfd3':
    case 'rfd3na':
      return 'protein_mpnn';
    case 'protein_mpnn':
    case 'ligand_mpnn':
    case 'soluble_mpnn':
      return 'rf3';
    case 'rf3':
      return 'protein_mpnn';
    default:
      return 'rfd3';
  }
}

function makeStage(modelType: ModelType, idx: number, status: StageStatus = 'configured'): PipelineStage {
  return {
    id: uid(),
    modelType,
    title: defaultTitle(modelType, idx),
    inputPayload: defaultPayload(modelType),
    cliArgs: defaultCliArgs(modelType),
    summary: defaultSummary(modelType),
    status,
  };
}

function emptyPipeline(): PipelineSpec {
  const ts = nowIso();
  return {
    name: 'Untitled pipeline',
    stages: [],
    createdAt: ts,
    updatedAt: ts,
  };
}

function freshPipeline(): PipelineSpec {
  const ts = nowIso();
  return {
    name: 'Untitled pipeline',
    stages: [makeStage('rfd3', 1)],
    createdAt: ts,
    updatedAt: ts,
  };
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

interface Template {
  id: string;
  name: string;
  description: string;
  stages: ModelType[];
}

const TEMPLATES: Template[] = [
  {
    id: 'tpl-binder',
    name: 'De novo binder design',
    description: 'Generate backbones with RFD3, design sequences with ProteinMPNN, then validate with RF3.',
    stages: ['rfd3', 'protein_mpnn', 'rf3'],
  },
  {
    id: 'tpl-validate',
    name: 'Sequence validation',
    description: 'Design sequences from an existing backbone with ProteinMPNN, then fold-check with RF3.',
    stages: ['protein_mpnn', 'rf3'],
  },
  {
    id: 'tpl-na',
    name: 'NA design',
    description: 'Design nucleic-acid-binding proteins with RFD3NA, then validate the complex with RF3.',
    stages: ['rfd3na', 'rf3'],
  },
];

function templateToPipeline(tpl: Template): PipelineSpec {
  const ts = nowIso();
  return {
    name: tpl.name,
    stages: tpl.stages.map((mt, i) => makeStage(mt, i + 1)),
    createdAt: ts,
    updatedAt: ts,
  };
}

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

function loadCurrent(): PipelineSpec | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CURRENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PipelineSpec;
    if (!parsed || !Array.isArray(parsed.stages)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCurrent(spec: PipelineSpec): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CURRENT_KEY, JSON.stringify(spec));
  } catch {
    // ignore quota errors
  }
}

function listSaved(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_INDEX_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeSavedIndex(names: string[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SAVED_INDEX_KEY, JSON.stringify(names));
}

function saveNamed(name: string, spec: PipelineSpec): void {
  if (typeof window === 'undefined') return;
  const key = SAVED_PREFIX + name;
  window.localStorage.setItem(key, JSON.stringify(spec));
  const names = listSaved();
  if (!names.includes(name)) {
    names.push(name);
    writeSavedIndex(names);
  }
}

function loadNamed(name: string): PipelineSpec | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVED_PREFIX + name);
    if (!raw) return null;
    return JSON.parse(raw) as PipelineSpec;
  } catch {
    return null;
  }
}

function deleteNamed(name: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SAVED_PREFIX + name);
  const names = listSaved().filter((n) => n !== name);
  writeSavedIndex(names);
}

// ---------------------------------------------------------------------------
// SVG arrows
// ---------------------------------------------------------------------------

function HorizontalArrow({ color = 'var(--primary)' }: { color?: string }) {
  return (
    <svg
      width="48"
      height="24"
      viewBox="0 0 48 24"
      fill="none"
      className="hidden shrink-0 lg:block"
      aria-hidden
    >
      <path
        d="M2 12 H 38"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        className="animate-flow"
      />
      <path d="M36 6 L 44 12 L 36 18 Z" fill={color} />
    </svg>
  );
}

function VerticalArrow({ color = 'var(--primary)' }: { color?: string }) {
  return (
    <svg
      width="24"
      height="32"
      viewBox="0 0 24 32"
      fill="none"
      className="mx-auto shrink-0 lg:hidden"
      aria-hidden
    >
      <path
        d="M12 2 V 22"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        className="animate-flow"
      />
      <path d="M6 20 L 12 28 L 18 20 Z" fill={color} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Status indicator
// ---------------------------------------------------------------------------

function StageStatusDot({ status }: { status: StageStatus }) {
  if (status === 'done') {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="relative inline-flex h-5 w-5 items-center justify-center">
        <span className="absolute h-2.5 w-2.5 rounded-full bg-primary animate-glow-ring" />
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </span>
    );
  }
  if (status === 'configured') {
    return <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" aria-label="Configured" />;
  }
  return <span className="inline-block h-2.5 w-2.5 rounded-full bg-muted-foreground/50" aria-label="Pending" />;
}

const STATUS_LABEL: Record<StageStatus, string> = {
  pending: 'Pending',
  configured: 'Configured',
  running: 'Running',
  done: 'Done',
};

// ---------------------------------------------------------------------------
// Stage card
// ---------------------------------------------------------------------------

interface StageCardProps {
  stage: PipelineStage;
  index: number;
  disabled: boolean;
  onModelChange: (id: string, model: ModelType) => void;
  onTitleChange: (id: string, title: string) => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  onViewJob: (jobId: string) => void;
  onRetry: (stageIndex: number) => void;
  onSkip: (stageIndex: number) => void;
}

function StageCard({
  stage,
  index,
  disabled,
  onModelChange,
  onTitleChange,
  onEdit,
  onRemove,
  onViewJob,
  onRetry,
  onSkip,
}: StageCardProps) {
  const color = chartColorForIndex(index);
  const stripe = STRIPE_CLASSES[color];
  const dot = STAGE_DOT_CLASSES[color];
  const createdJobId = stage.createdJobId;

  return (
    <article
      className={cn(
        'card-glow-16e relative flex w-[260px] flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow',
        stage.runError && 'border-destructive/50 ring-2 ring-destructive/30 shake-22r',
        !stage.runError && stage.skipped && 'border-amber-500/50 ring-2 ring-amber-500/30',
        !stage.runError && !stage.skipped && stage.status === 'running' && 'shadow-md ring-2 ring-primary/40',
        !stage.runError && !stage.skipped && stage.status === 'done' && 'border-emerald-500/40',
      )}
    >
      {/* Left edge gradient stripe */}
      <div
        aria-hidden
        className={cn('absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b', stripe)}
      />

      <div className="flex flex-col gap-3 pl-4 pr-4 pt-3">
        {/* Header row: stage number + status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm',
                dot,
              )}
            >
              {index + 1}
            </span>
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Stage {index + 1}
              {stage.skipped && (
                <SkipForward className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-label="Skipped" />
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {stage.runError ? (
              <Badge variant="destructive" className="h-5 gap-1 px-1.5 text-[10px]">
                <AlertCircle className="h-2.5 w-2.5" />
                Failed
              </Badge>
            ) : stage.skipped ? (
              <Badge
                variant="outline"
                className="h-5 gap-1 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-700 dark:text-amber-400"
              >
                <SkipForward className="h-2.5 w-2.5" />
                Skipped
              </Badge>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                <StageStatusDot status={stage.status} />
                {STATUS_LABEL[stage.status]}
              </span>
            )}
          </div>
        </div>

        {/* Model selector */}
        <div className="space-y-1">
          <Label htmlFor={`stage-model-${stage.id}`} className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Model
          </Label>
          <Select
            value={stage.modelType}
            onValueChange={(v) => onModelChange(stage.id, v as ModelType)}
            disabled={disabled}
          >
            <SelectTrigger id={`stage-model-${stage.id}`} className="h-8 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODELS.map((m) => (
                <SelectItem key={m.type} value={m.type} className="text-xs">
                  {m.shortName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Title input */}
        <div className="space-y-1">
          <Label htmlFor={`stage-title-${stage.id}`} className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Title
          </Label>
          <Input
            id={`stage-title-${stage.id}`}
            value={stage.title}
            onChange={(e) => onTitleChange(stage.id, e.target.value)}
            disabled={disabled}
            className="h-8 text-xs"
            placeholder="Stage title"
          />
        </div>

        {/* Config summary */}
        <div className="rounded-md border bg-muted/40 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Settings2 className="h-3 w-3" />
            Config
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-foreground/80" title={stage.summary}>
            {stage.summary || '—'}
          </div>
        </div>

        {/* Model type badge */}
        <div className="flex items-center justify-between">
          <ModelTypeBadge modelType={stage.modelType} />
          <span className="font-mono text-[10px] text-muted-foreground">
            {stage.inputPayload.split('\n').length}L JSON
          </span>
        </div>
      </div>

      {/* Footer actions */}
      <div className="mt-2 flex flex-col gap-1 border-t bg-muted/20 px-3 py-2">
        {stage.runError && (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className="recovery-btn-22r h-7 flex-1 text-[11px]"
              onClick={() => onRetry(index)}
              disabled={disabled}
              title="Retry this failed stage and resume the pipeline"
            >
              <RotateCw className="h-3 w-3" />
              Retry
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="recovery-btn-22r h-7 flex-1 text-[11px]"
              onClick={() => onSkip(index)}
              disabled={disabled}
              title="Mark this stage as skipped and continue with the rest of the pipeline"
            >
              <SkipForward className="h-3 w-3" />
              Skip &amp; continue
            </Button>
          </div>
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 flex-1 text-[11px]"
            onClick={() => onEdit(stage.id)}
            disabled={disabled}
          >
            <Edit3 className="h-3 w-3" />
            Edit
          </Button>
          {createdJobId && (
            <Button
              variant="outline"
              size="sm"
              className="view-job-link-22r h-7 flex-1 text-[11px]"
              onClick={() => onViewJob(createdJobId)}
              title="Open this stage's job in the Jobs view"
            >
              <ExternalLink className="h-3 w-3" />
              View job
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onRemove(stage.id)}
            disabled={disabled}
            aria-label="Remove stage"
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Template mini-diagram
// ---------------------------------------------------------------------------

function TemplateMiniDiagram({ stages }: { stages: ModelType[] }) {
  return (
    <div className="flex items-center gap-1">
      {stages.map((mt, i) => (
        <React.Fragment key={`${mt}-${i}`}>
          <span
            className={cn(
              'flex h-6 items-center gap-1 rounded-md border bg-card px-1.5 text-[10px] font-semibold',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', STAGE_DOT_CLASSES[chartColorForIndex(i)])} />
            {getModel(mt)?.shortName ?? mt}
          </span>
          {i < stages.length - 1 && (
            <svg width="14" height="8" viewBox="0 0 14 8" fill="none" aria-hidden>
              <path
                d="M1 4 H 10"
                stroke="var(--muted-foreground)"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="animate-flow"
              />
              <path d="M9 1 L 12 4 L 9 7 Z" fill="var(--muted-foreground)" />
            </svg>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage edit dialog
// ---------------------------------------------------------------------------

interface StageEditDialogProps {
  stage: PipelineStage | null;
  onClose: () => void;
  onSave: (stage: PipelineStage) => void;
}

function StageEditDialog({ stage, onClose, onSave }: StageEditDialogProps) {
  const [payload, setPayload] = React.useState('');
  const [cliArgs, setCliArgs] = React.useState('');
  const [summary, setSummary] = React.useState('');
  const [title, setTitle] = React.useState('');

  React.useEffect(() => {
    if (stage) {
      setPayload(stage.inputPayload);
      setCliArgs(stage.cliArgs);
      setSummary(stage.summary);
      setTitle(stage.title);
    }
  }, [stage]);

  if (!stage) return null;

  return (
    <Dialog open={!!stage} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-primary" />
            Edit stage · <ModelTypeBadge modelType={stage.modelType} />
          </DialogTitle>
          <DialogDescription>
            Configure the JSON input payload and CLI arguments for this stage. These are saved into the
            pipeline spec and used when the pipeline is run (or exported).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="stage-edit-title" className="text-xs">Stage title</Label>
            <Input
              id="stage-edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="stage-edit-summary" className="text-xs">
              Config summary (shown on the stage card)
            </Label>
            <Input
              id="stage-edit-summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="e.g., 8 designs · T=200"
              className="text-sm"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Input payload (JSON)</Label>
              <JsonEditor
                value={payload}
                onChange={setPayload}
                language="json"
                minHeight={240}
                ariaLabel="Stage input payload JSON editor"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">CLI args (key=value, one per line)</Label>
              <JsonEditor
                value={cliArgs}
                onChange={setCliArgs}
                language="bash"
                minHeight={240}
                ariaLabel="Stage CLI args editor"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onSave({
                ...stage,
                title,
                inputPayload: payload,
                cliArgs,
                summary,
              });
              onClose();
            }}
          >
            <Save className="h-4 w-4" />
            Save stage
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Import dialog
// ---------------------------------------------------------------------------

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (spec: PipelineSpec) => void;
}

function ImportDialog({ open, onClose, onImport }: ImportDialogProps) {
  const [text, setText] = React.useState('');

  React.useEffect(() => {
    if (open) setText('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            Import pipeline JSON
          </DialogTitle>
          <DialogDescription>
            Paste a previously exported pipeline spec. The JSON must include a <code>stages</code> array.
          </DialogDescription>
        </DialogHeader>

        <JsonEditor
          value={text}
          onChange={setText}
          language="json"
          minHeight={260}
          placeholder='{\n  "name": "...",\n  "stages": [...]\n}'
          ariaLabel="Pipeline JSON import editor"
        />

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              try {
                const parsed = JSON.parse(text) as PipelineSpec;
                if (!parsed || !Array.isArray(parsed.stages)) {
                  throw new Error('Missing "stages" array.');
                }
                const normalized: PipelineSpec = {
                  name: typeof parsed.name === 'string' ? parsed.name : 'Imported pipeline',
                  stages: parsed.stages.map((s, i) => ({
                    id: s.id ?? uid(),
                    modelType: s.modelType ?? 'rfd3',
                    title: s.title ?? defaultTitle(s.modelType ?? 'rfd3', i + 1),
                    inputPayload: s.inputPayload ?? defaultPayload(s.modelType ?? 'rfd3'),
                    cliArgs: s.cliArgs ?? defaultCliArgs(s.modelType ?? 'rfd3'),
                    summary: s.summary ?? defaultSummary(s.modelType ?? 'rfd3'),
                    status: 'configured',
                    createdJobId: undefined,
                    runError: false,
                    skipped: false,
                  })),
                  createdAt: parsed.createdAt ?? nowIso(),
                  updatedAt: nowIso(),
                };
                onImport(normalized);
                onClose();
              } catch (err) {
                toast.error('Invalid pipeline JSON', {
                  description: err instanceof Error ? err.message : 'Parse error',
                });
              }
            }}
          >
            <Upload className="h-4 w-4" />
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function PipelineBuilderView() {
  const [pipeline, setPipeline] = React.useState<PipelineSpec>(() => emptyPipeline());
  const [hydrated, setHydrated] = React.useState(false);
  const [editStageId, setEditStageId] = React.useState<string | null>(null);
  const [importOpen, setImportOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [currentRunStage, setCurrentRunStage] = React.useState<number>(-1);
  const [autoStart, setAutoStart] = React.useState(true);
  // Task 24-main — in-flight guard for the Cancel run button. Prevents
  // double-clicks from re-POSTing cancel (which would inflate the
  // cancelledCount via Promise.allSettled marking 409s as 'fulfilled').
  const [cancelling, setCancelling] = React.useState(false);
  const timersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  // Abort flag for in-flight async work — set by handleResetRun / handleClearAll
  // and by the error path of handleRun so that pending tStart/tEnd callbacks
  // and post-await setPipeline calls short-circuit cleanly.
  const runAbortedRef = React.useRef(false);

  // Task 15-e — wire `confirmDestructive` preference into the Clear-all action.
  // The dialog is rendered once and reused for every clear attempt.
  const { confirm: confirmDestructive, dialog: confirmDestructiveDialog } =
    useConfirmDestructive();

  // Hydrate from localStorage
  React.useEffect(() => {
    const cur = loadCurrent();
    setPipeline(cur ?? freshPipeline());
    setHydrated(true);
  }, []);

  // Persist on change (after hydration)
  React.useEffect(() => {
    if (!hydrated) return;
    saveCurrent(pipeline);
  }, [pipeline, hydrated]);

  // Cleanup timers on unmount
  React.useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  // Listen for the `foundry:open-job-detail` custom event so that any
  // dispatcher (the StageCard "View job" button or any future caller) keeps
  // the pending-job-detail helper in sync. The Jobs view (in a future round)
  // can call `consumePendingJobDetail()` on mount to auto-open that job.
  React.useEffect(() => {
    function handler(e: Event) {
      const detail = (e as CustomEvent<{ jobId?: string }>).detail;
      if (detail && typeof detail.jobId === 'string') {
        setPendingJobDetail(detail.jobId);
      }
    }
    window.addEventListener('foundry:open-job-detail', handler);
    return () => window.removeEventListener('foundry:open-job-detail', handler);
  }, []);

  // --- Mutations ---
  const updateStage = React.useCallback((id: string, patch: Partial<PipelineStage>) => {
    setPipeline((p) => ({
      ...p,
      updatedAt: nowIso(),
      stages: p.stages.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  }, []);

  const handleModelChange = React.useCallback(
    (id: string, modelType: ModelType) => {
      setPipeline((p) => ({
        ...p,
        updatedAt: nowIso(),
        stages: p.stages.map((s) =>
          s.id === id
            ? {
                ...s,
                modelType,
                inputPayload: defaultPayload(modelType),
                cliArgs: defaultCliArgs(modelType),
                summary: defaultSummary(modelType),
                status: 'configured',
              }
            : s,
        ),
      }));
    },
    [],
  );

  const handleTitleChange = React.useCallback(
    (id: string, title: string) => {
      updateStage(id, { title });
    },
    [updateStage],
  );

  const handleRemove = React.useCallback((id: string) => {
    setPipeline((p) => ({
      ...p,
      updatedAt: nowIso(),
      stages: p.stages.filter((s) => s.id !== id),
    }));
  }, []);

  const handleAddStage = React.useCallback(() => {
    setPipeline((p) => {
      const last = p.stages[p.stages.length - 1];
      const mt = nextStageSuggestion(last?.modelType);
      const next = makeStage(mt, p.stages.length + 1);
      return {
        ...p,
        updatedAt: nowIso(),
        stages: [...p.stages, next],
      };
    });
  }, []);

  const handleEditSave = React.useCallback(
    (stage: PipelineStage) => {
      updateStage(stage.id, {
        title: stage.title,
        inputPayload: stage.inputPayload,
        cliArgs: stage.cliArgs,
        summary: stage.summary,
      });
      toast.success(`Stage updated: ${stage.title}`);
    },
    [updateStage],
  );

  const handleApplyTemplate = React.useCallback((tpl: Template) => {
    setPipeline(templateToPipeline(tpl));
    toast.success(`Template loaded: ${tpl.name}`, {
      description: `${tpl.stages.length} stages added to the canvas.`,
    });
  }, []);

  const handleNameChange = React.useCallback((name: string) => {
    setPipeline((p) => ({ ...p, name, updatedAt: nowIso() }));
  }, []);

  const handleClearAll = React.useCallback(() => {
    confirmDestructive(() => {
      runAbortedRef.current = true;
      setPipeline(emptyPipeline());
      setCurrentRunStage(-1);
      setRunning(false);
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
      toast.success('Pipeline cleared');
    }, {
      title: 'Clear the entire pipeline?',
      description:
        'All stages will be removed from the canvas. Saved pipelines on disk are not affected — you can re-import or re-load them afterwards.',
      confirmText: 'Clear pipeline',
      cancelText: 'Keep stages',
    });
  }, [confirmDestructive]);

  const handleSave = React.useCallback(() => {
    const name = pipeline.name.trim() || 'Untitled pipeline';
    saveNamed(name, { ...pipeline, name });
    toast.success(`Pipeline saved`, {
      description: `Stored locally as "${name}".`,
    });
  }, [pipeline]);

  const handleLoad = React.useCallback((name: string) => {
    const spec = loadNamed(name);
    if (!spec) {
      toast.error(`Could not load "${name}"`);
      return;
    }
    // Reset statuses on load (also drop any stale createdJobId / runError / skipped).
    setPipeline({
      ...spec,
      stages: spec.stages.map((s) => ({
        ...s,
        status: 'configured' as StageStatus,
        createdJobId: undefined,
        runError: false,
        skipped: false,
      })),
      updatedAt: nowIso(),
    });
    setCurrentRunStage(-1);
    setRunning(false);
    toast.success(`Loaded "${name}"`);
  }, []);

  const handleDeleteSaved = React.useCallback((name: string) => {
    deleteNamed(name);
    toast.success(`Deleted saved pipeline "${name}"`);
  }, []);

  const handleExport = React.useCallback(async () => {
    const spec: PipelineSpec = {
      ...pipeline,
      stages: pipeline.stages.map((s) => ({
        ...s,
        status: 'configured' as StageStatus,
        createdJobId: undefined,
        runError: false,
        skipped: false,
      })),
      updatedAt: nowIso(),
    };
    const text = JSON.stringify(spec, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Pipeline copied to clipboard', {
        description: `${spec.stages.length} stages · ${text.length} chars`,
      });
    } catch {
      // Fallback: open dialog with text
      setImportOpen(false);
      toast.error('Clipboard not available — try Import dialog instead.');
    }
  }, [pipeline]);

  const handleImport = React.useCallback((spec: PipelineSpec) => {
    setPipeline(spec);
    setCurrentRunStage(-1);
    setRunning(false);
    toast.success(`Imported "${spec.name}"`, {
      description: `${spec.stages.length} stages loaded.`,
    });
  }, []);

  // --- Real run — creates actual Job rows via POST /api/jobs ---
  // Each stage is started on a 2s stagger. With autoStart ON, each created
  // job is also POSTed to /api/jobs/[id]/run so the simulated CLI kicks off
  // immediately. With autoStart OFF, jobs are left in 'queued' state for the
  // user to start manually from the Jobs view.
  const handleRun = React.useCallback(() => {
    if (pipeline.stages.length === 0) {
      toast.error('Add at least one stage before running.');
      return;
    }
    if (running) return;

    runAbortedRef.current = false;
    setRunning(true);
    setCurrentRunStage(0);

    // Reset all stages to 'configured' and clear any prior createdJobId/runError/skipped.
    setPipeline((p) => ({
      ...p,
      stages: p.stages.map((s) => ({
        ...s,
        status: 'configured' as StageStatus,
        createdJobId: undefined,
        runError: false,
        skipped: false,
      })),
    }));

    const stages = pipeline.stages;
    const stepDelay = 2000;
    // Capture autoStart at click time so the description in the final toast
    // reflects the user's intent at the moment they started the run.
    const autoStartAtStart = autoStart;

    const abort = () => {
      runAbortedRef.current = true;
      timersRef.current.forEach((t) => clearTimeout(t));
      timersRef.current = [];
      setRunning(false);
    };

    stages.forEach((stage, i) => {
      // At time i * stepDelay: flip stage i to 'running' and POST /api/jobs.
      const tStart = setTimeout(async () => {
        if (runAbortedRef.current) return;

        setPipeline((p) => ({
          ...p,
          stages: p.stages.map((s, idx) =>
            idx === i ? { ...s, status: 'running' as StageStatus } : s,
          ),
        }));
        setCurrentRunStage(i);

        try {
          const created = await jobsApi.create({
            modelType: stage.modelType,
            title: stage.title,
            inputPayload: stage.inputPayload,
            cliArgs: stage.cliArgs,
            outDir: stage.outDir ?? '',
          });

          if (runAbortedRef.current) return;

          // Persist the new job id back onto the stage.
          setPipeline((p) => ({
            ...p,
            stages: p.stages.map((s, idx) =>
              idx === i ? { ...s, createdJobId: created.id } : s,
            ),
          }));

          if (autoStartAtStart) {
            try {
              await jobsApi.run(created.id);
            } catch (err) {
              // Auto-start failure is non-fatal — the job is still queued
              // in the database and the user can start it manually.
              console.warn(
                `Pipeline stage ${i + 1} auto-start failed (job ${created.id})`,
                err,
              );
            }
          }
        } catch (err) {
          if (runAbortedRef.current) return;
          const msg = err instanceof Error ? err.message : String(err);
          toast.error(`Stage ${i + 1} failed to start`, {
            description: `${stage.title}: ${msg}`,
          });
          // Leave the stage in 'running' state but mark it with runError so
          // the card renders a red ring. Halt the rest of the pipeline.
          setPipeline((p) => ({
            ...p,
            stages: p.stages.map((s, idx) =>
              idx === i ? { ...s, runError: true } : s,
            ),
          }));
          abort();
        }
      }, i * stepDelay);
      timersRef.current.push(tStart);

      // At time (i + 1) * stepDelay: flip stage i to 'done' (unless it errored).
      const tEnd = setTimeout(() => {
        if (runAbortedRef.current) return;
        setPipeline((p) => ({
          ...p,
          stages: p.stages.map((s, idx) =>
            idx === i && !s.runError
              ? { ...s, status: 'done' as StageStatus }
              : s,
          ),
        }));
        if (i === stages.length - 1) {
          setCurrentRunStage(-1);
          setRunning(false);
          // Bump the global refresh tick so any mounted listeners (sidebar
          // badges, Jobs view if open in another tab) re-fetch promptly.
          useAppStore.getState().bumpRefresh();
          const plural = stages.length === 1 ? '' : 's';
          toast.success('Pipeline run started', {
            description: `Created ${stages.length} job${plural} in the Jobs queue.${autoStartAtStart ? ' All started automatically.' : ' Jobs are queued — start them from the Jobs view.'}`,
            action: {
              label: 'View jobs',
              onClick: () => useAppStore.getState().setActiveView('jobs'),
            },
          });
        }
      }, (i + 1) * stepDelay);
      timersRef.current.push(tEnd);
    });
  }, [pipeline, running, autoStart]);

  const handleResetRun = React.useCallback(() => {
    runAbortedRef.current = true;
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
    setRunning(false);
    setCurrentRunStage(-1);
    setPipeline((p) => ({
      ...p,
      stages: p.stages.map((s) => ({
        ...s,
        status: 'configured' as StageStatus,
        createdJobId: undefined,
        runError: false,
        skipped: false,
      })),
    }));
    toast.success('Run reset');
  }, []);

  // Task 23-a — cancel an in-flight pipeline run. Unlike handleResetRun
  // (which silently clears stage state without touching the underlying Job
  // rows), this calls POST /api/jobs/[id]/cancel for every stage that is
  // currently 'running' and has a createdJobId. Timers are cleared, the
  // abort flag is set so any in-flight tStart/tEnd callbacks short-circuit,
  // and running stages are flipped back to 'configured' (done stages stay
  // done). The cancelledCount in the toast reflects how many cancel POSTs
  // resolved successfully.
  const handleCancelRun = React.useCallback(async () => {
    // Task 24-main — guard against double-clicks. If a cancel is already in
    // flight, ignore subsequent clicks (the button is also disabled, but this
    // is the belt-and-suspenders defense for programmatic callers).
    if (cancelling) return;
    setCancelling(true);
    // 1. Stop the local scheduler immediately so no further stage transitions
    //    fire while the cancel POSTs are in flight.
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
    runAbortedRef.current = true;

    // 2. Collect in-flight jobs: stages whose status is 'running' and that
    //    have already created a Job row via POST /api/jobs. The type guard
    //    narrows createdJobId to `string` so the fetch URL is well-formed.
    const inFlightJobs = pipeline.stages.filter(
      (s): s is PipelineStage & { createdJobId: string } =>
        s.status === 'running' && typeof s.createdJobId === 'string',
    );

    // 3. Fire all cancel POSTs in parallel. We don't `throw` on HTTP 4xx
    //    (cancel is idempotent for our purposes), so we use Promise.allSettled
    //    and count only fulfilled results.
    const cancelResults = await Promise.allSettled(
      inFlightJobs.map((s) =>
        fetch(`/api/jobs/${s.createdJobId}/cancel`, { method: 'POST' }).then(
          (r): Promise<unknown> => r.json(),
        ),
      ),
    );
    const cancelledCount = cancelResults.filter(
      (r) => r.status === 'fulfilled',
    ).length;

    // 4. Flip running stages back to 'configured' so the user can re-run
    //    them. Done stages stay done (their jobs have completed naturally).
    //    createdJobId is preserved on the cancelled stages so the "View job"
    //    link still works (the job row is now 'cancelled' in the DB).
    setPipeline((p) => ({
      ...p,
      stages: p.stages.map((s) =>
        s.status === 'running'
          ? { ...s, status: 'configured' as StageStatus }
          : s,
      ),
    }));

    // 5. Clear run state.
    setRunning(false);
    setCurrentRunStage(-1);

    // 6. Surface the outcome. Bump the global refresh tick so the Jobs view
    //    (if open in another tab / re-mounted next) re-fetches promptly.
    useAppStore.getState().bumpRefresh();
    toast.success('Pipeline run cancelled', {
      description: `${cancelledCount} job${cancelledCount === 1 ? '' : 's'} cancelled.`,
    });
    setCancelling(false);
  }, [pipeline.stages, cancelling]);

  // Navigate to the Jobs view and pre-set the pending-job-detail helper so a
  // future Jobs view mount can auto-open this job's detail panel.
  const handleViewJob = React.useCallback((jobId: string) => {
    setPendingJobDetail(jobId);
    useAppStore.getState().setActiveView('jobs');
    // Also dispatch a window event so any future listener (e.g., the Jobs
    // view, when wired up) can react. Our own useEffect above listens for
    // this event to keep the pending-job-detail helper in sync.
    window.dispatchEvent(
      new CustomEvent('foundry:open-job-detail', { detail: { jobId } }),
    );
  }, []);

  // Shared staggered-scheduling helper used by retryStage and skipStage.
  // Schedules each stage in `indices` (in order) at a 2s stagger, POSTing to
  // /api/jobs (and optionally /api/jobs/[id]/run when autoStart is on). On
  // the last stage's tEnd, fires `successToast` and clears running state.
  // On any stage failure, marks that stage with runError and aborts the rest.
  const scheduleStages = React.useCallback(
    (indices: number[], successToast: { title: string; description: string }) => {
      if (indices.length === 0) return;
      const stepDelay = 2000;
      const autoStartAtStart = autoStart;
      const stages = pipeline.stages;

      const abort = () => {
        runAbortedRef.current = true;
        timersRef.current.forEach((t) => clearTimeout(t));
        timersRef.current = [];
        setRunning(false);
      };

      indices.forEach((i, slot) => {
        const stage = stages[i];
        if (!stage) return;
        const isLast = slot === indices.length - 1;
        const offset = slot * stepDelay;

        const tStart = setTimeout(async () => {
          if (runAbortedRef.current) return;
          setPipeline((p) => ({
            ...p,
            stages: p.stages.map((s, idx) =>
              idx === i ? { ...s, status: 'running' as StageStatus } : s,
            ),
          }));
          setCurrentRunStage(i);
          try {
            const created = await jobsApi.create({
              modelType: stage.modelType,
              title: stage.title,
              inputPayload: stage.inputPayload,
              cliArgs: stage.cliArgs,
              outDir: stage.outDir ?? '',
            });
            if (runAbortedRef.current) return;
            setPipeline((p) => ({
              ...p,
              stages: p.stages.map((s, idx) =>
                idx === i ? { ...s, createdJobId: created.id } : s,
              ),
            }));
            if (autoStartAtStart) {
              try {
                await jobsApi.run(created.id);
              } catch (err) {
                console.warn(
                  `Pipeline stage ${i + 1} auto-start failed (job ${created.id})`,
                  err,
                );
              }
            }
          } catch (err) {
            if (runAbortedRef.current) return;
            const msg = err instanceof Error ? err.message : String(err);
            toast.error(`Stage ${i + 1} failed to start`, {
              description: `${stage.title}: ${msg}`,
            });
            setPipeline((p) => ({
              ...p,
              stages: p.stages.map((s, idx) =>
                idx === i ? { ...s, runError: true } : s,
              ),
            }));
            abort();
          }
        }, offset);
        timersRef.current.push(tStart);

        const tEnd = setTimeout(() => {
          if (runAbortedRef.current) return;
          setPipeline((p) => ({
            ...p,
            stages: p.stages.map((s, idx) =>
              idx === i && !s.runError
                ? { ...s, status: 'done' as StageStatus }
                : s,
            ),
          }));
          if (isLast) {
            setCurrentRunStage(-1);
            setRunning(false);
            useAppStore.getState().bumpRefresh();
            toast.success(successToast.title, {
              description: successToast.description,
            });
          }
        }, offset + stepDelay);
        timersRef.current.push(tEnd);
      });
    },
    [pipeline, autoStart],
  );

  // Retry a failed stage: clears runError, re-POSTs to /api/jobs, and resumes
  // the pipeline from this stage (re-scheduling any subsequent 'configured' stages).
  const retryStage = React.useCallback(
    (stageIndex: number) => {
      if (running) return;
      const failedStage = pipeline.stages[stageIndex];
      if (!failedStage) return;

      runAbortedRef.current = false;
      setRunning(true);
      setCurrentRunStage(stageIndex);

      // Reset the failed stage's error + createdJobId + skipped, set to 'configured'.
      setPipeline((p) => ({
        ...p,
        stages: p.stages.map((s, idx) =>
          idx === stageIndex
            ? {
                ...s,
                status: 'configured' as StageStatus,
                runError: false,
                createdJobId: undefined,
                skipped: false,
              }
            : s,
        ),
      }));

      // Schedule the retried stage + any subsequent 'configured' stages.
      const toSchedule: number[] = [stageIndex];
      for (let i = stageIndex + 1; i < pipeline.stages.length; i++) {
        if (pipeline.stages[i].status === 'configured') toSchedule.push(i);
      }

      scheduleStages(toSchedule, {
        title: 'Stage retried',
        description: 'Resumed pipeline execution.',
      });
    },
    [pipeline, running, scheduleStages],
  );

  // Skip a failed stage: marks it as done+skipped (visually amber) and resumes
  // the pipeline from the NEXT stage (re-scheduling subsequent 'configured' stages).
  const skipStage = React.useCallback(
    (stageIndex: number) => {
      if (running) return;
      const stage = pipeline.stages[stageIndex];
      if (!stage) return;

      runAbortedRef.current = false;

      // Mark the failed stage as done+skipped (visually amber).
      setPipeline((p) => ({
        ...p,
        stages: p.stages.map((s, idx) =>
          idx === stageIndex
            ? {
                ...s,
                status: 'done' as StageStatus,
                skipped: true,
                runError: false,
              }
            : s,
        ),
      }));

      // Determine which subsequent stages to schedule: any still 'configured'.
      const toSchedule: number[] = [];
      for (let i = stageIndex + 1; i < pipeline.stages.length; i++) {
        if (pipeline.stages[i].status === 'configured') toSchedule.push(i);
      }

      if (toSchedule.length === 0) {
        // Nothing more to run — fire the toast immediately.
        useAppStore.getState().bumpRefresh();
        toast.success('Stage skipped', {
          description: 'Continuing with remaining stages.',
        });
        return;
      }

      setRunning(true);
      setCurrentRunStage(toSchedule[0]);
      scheduleStages(toSchedule, {
        title: 'Stage skipped',
        description: 'Continuing with remaining stages.',
      });
    },
    [pipeline, running, scheduleStages],
  );

  // --- Derived state ---
  const savedNames = hydrated ? listSaved() : [];
  const editStage = pipeline.stages.find((s) => s.id === editStageId) ?? null;
  const overallProgress =
    running && currentRunStage >= 0
      ? Math.round(((currentRunStage + 0.5) / Math.max(pipeline.stages.length, 1)) * 100)
      : 0;
  const currentStageName =
    currentRunStage >= 0 ? pipeline.stages[currentRunStage]?.title ?? '' : '';
  const allDone =
    pipeline.stages.length > 0 && pipeline.stages.every((s) => s.status === 'done');
  const hasFailed = pipeline.stages.some((s) => s.runError === true);
  const hasSkipped = pipeline.stages.some((s) => s.skipped === true);

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Workflow className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Pipeline Builder</h1>
              <p className="text-xs text-muted-foreground">
                Chain multiple protein-design jobs into a multi-stage pipeline. Export the spec as JSON
                and save it for later.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="gap-1">
            <Sparkles className="h-3 w-3 text-primary" />
            {pipeline.stages.length} stage{pipeline.stages.length === 1 ? '' : 's'}
          </Badge>
          {hasFailed ? (
            <Badge variant="destructive" className="pipeline-status-badge-23r gap-1">
              <AlertCircle className="h-3 w-3" />
              Failed
            </Badge>
          ) : hasSkipped ? (
            <Badge variant="outline" className="pipeline-status-badge-23r gap-1 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              Completed with skips
            </Badge>
          ) : allDone ? (
            <Badge variant="outline" className="pipeline-status-badge-23r gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              <Check className="h-3 w-3" />
              Run complete
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Templates */}
      <section>
        <SectionTitle
          title="Templates"
          subtitle="Start from a pre-built pipeline. Click a card to populate the canvas."
        />
        <div className="grid gap-3 stagger-children sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((tpl) => (
            <article
              key={tpl.id}
              className="hover-tilt-23r card-hover-lift group flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
              onClick={() => handleApplyTemplate(tpl)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleApplyTemplate(tpl);
                }
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{tpl.name}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{tpl.description}</div>
                </div>
                <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  {tpl.stages.length} stages
                </span>
              </div>
              <div className="mt-1">
                <TemplateMiniDiagram stages={tpl.stages} />
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Toolbar */}
      <section className="rounded-xl border bg-card p-4 shadow-sm">
        <SectionTitle
          title="Pipeline"
          subtitle="Name, save, load, export, or import the pipeline spec."
        />
        <nav className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1 space-y-1">
            <Label htmlFor="pipeline-name" className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Pipeline name
            </Label>
            <Input
              id="pipeline-name"
              value={pipeline.name}
              onChange={(e) => handleNameChange(e.target.value)}
              disabled={running}
              placeholder="Untitled pipeline"
              className="text-sm"
            />
          </div>

          <Button variant="outline" size="sm" onClick={handleSave} disabled={running}>
            <Save className="h-3.5 w-3.5" />
            Save
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={running}>
                <FileJson className="h-3.5 w-3.5" />
                Load
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Saved pipelines</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {savedNames.length === 0 ? (
                <div className="px-2 py-1.5 text-xs text-muted-foreground">No saved pipelines.</div>
              ) : (
                savedNames.map((n) => (
                  <DropdownMenuItem
                    key={n}
                    className="flex items-center justify-between gap-2"
                    onSelect={() => handleLoad(n)}
                  >
                    <span className="truncate text-xs">{n}</span>
                    <button
                      className="rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSaved(n);
                      }}
                      aria-label={`Delete ${n}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="outline" size="sm" onClick={handleExport} disabled={running}>
            <ClipboardCopy className="h-3.5 w-3.5" />
            Export
          </Button>

          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} disabled={running}>
            <Upload className="h-3.5 w-3.5" />
            Import
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleClearAll}
            disabled={running}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </Button>
        </nav>
      </section>

      {/* Run progress bar */}
      {running && (
        <section
          className="rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-sm"
          aria-live="polite"
        >
          <div className="mb-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span className="font-medium">
                Stage {currentRunStage + 1} of {pipeline.stages.length}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">{currentStageName}</span>
            </div>
            <span className="font-mono text-[11px] text-muted-foreground">{overallProgress}%</span>
          </div>
          {/* Task 23-c Fix B — wrap shadcn Progress in a progress-track-22r
              div so the existing `> [role="progressbar"]` child selector
              actually applies the primary to chart-2 gradient fill (the
              shadcn Progress root IS the role=progressbar). */}
          <div className="progress-track-22r">
            <Progress value={overallProgress} className="h-2" />
          </div>
        </section>
      )}

      {/* Canvas */}
      <section className="rounded-xl border bg-card/60 p-4 shadow-sm sm:p-6">
        <SectionTitle
          title="Canvas"
          subtitle="Add stages, configure each, then run the pipeline to create jobs in the queue."
          right={
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Drag horizontally on desktop
            </span>
          }
        />

        {pipeline.stages.length === 0 ? (
          <div className="empty-state-card-23r flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Workflow className="h-6 w-6" />
            </div>
            <div>
              <div className="text-sm font-medium">No stages yet</div>
              <div className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                Add a stage below or apply a template above to get started.
              </div>
            </div>
            <Button size="sm" onClick={handleAddStage}>
              <Plus className="h-4 w-4" />
              Add first stage
            </Button>
          </div>
        ) : (
          <div className="scrollbar-thin-16e overflow-x-auto pb-2">
            {/* Horizontal layout on lg+, vertical on mobile */}
            <div className="grid-pattern-16e flex flex-col items-stretch gap-2 rounded-lg p-2 lg:flex-row lg:items-start lg:gap-0">
              {pipeline.stages.map((stage, i) => (
                <React.Fragment
                  // Task 23-c Fix A — force-remount the StageCard when
                  // runError or skipped flips so the shake-22r CSS
                  // animation re-fires on running → failed transitions
                  // (and so the amber-skipped border cleanly re-paints).
                  key={`${stage.id}${stage.runError ? '-err' : ''}${stage.skipped ? '-skip' : ''}`}
                >
                  <StageCard
                    stage={stage}
                    index={i}
                    disabled={running}
                    onModelChange={handleModelChange}
                    onTitleChange={handleTitleChange}
                    onEdit={(id) => setEditStageId(id)}
                    onRemove={handleRemove}
                    onViewJob={handleViewJob}
                    onRetry={retryStage}
                    onSkip={skipStage}
                  />
                  {i < pipeline.stages.length - 1 && (
                    <div className="flex items-center justify-center py-1 lg:px-1 lg:py-0">
                      <HorizontalArrow />
                      <VerticalArrow />
                    </div>
                  )}
                </React.Fragment>
              ))}

              {/* Add stage button */}
              <div className="flex items-center justify-center py-2 lg:py-0 lg:pl-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleAddStage}
                  disabled={running}
                  className="btn-press-16e h-[260px] w-[120px] flex-col gap-2 border-dashed text-muted-foreground hover:border-primary hover:text-primary lg:w-[60px]"
                  aria-label="Add a new stage"
                >
                  <Plus className="h-5 w-5" />
                  <span className="text-[10px] lg:hidden">Add stage</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {pipeline.stages.length > 0 && (
          <div className="mt-4 flex items-center justify-end">
            <Button size="sm" variant="ghost" onClick={handleAddStage} disabled={running} className="btn-press-16e">
              <Plus className="h-4 w-4" />
              Add stage
            </Button>
          </div>
        )}
      </section>

      {/* Execution panel */}
      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
        <SectionTitle
          title="Execution"
          subtitle="Run the pipeline end-to-end. Each stage creates a real job in the Jobs queue."
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={handleRun}
            disabled={running || pipeline.stages.length === 0}
            className="focus-ring-bright-23r btn-halo"
            size="lg"
          >
            <Play className="h-4 w-4" />
            {running ? 'Running…' : 'Run pipeline'}
          </Button>
          <div className="flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5">
            <Switch
              id="auto-start-toggle"
              checked={autoStart}
              onCheckedChange={setAutoStart}
              disabled={running}
              aria-label="Auto-start each job after creating it"
            />
            <Label
              htmlFor="auto-start-toggle"
              className="cursor-pointer text-[11px] font-medium"
            >
              Auto-start each job
            </Label>
          </div>
          <Button
            variant="outline"
            onClick={handleResetRun}
            disabled={pipeline.stages.length === 0}
            title="Clear all stage statuses without cancelling jobs"
          >
            <RotateCcw className="h-4 w-4" />
            Reset run
          </Button>
          {running && (
            <Button
              variant="outline"
              size="sm"
              className="recovery-btn-22r"
              onClick={handleCancelRun}
              disabled={cancelling}
              title={
                cancelling
                  ? 'Cancelling in-flight jobs…'
                  : 'Cancel in-flight jobs and stop the run'
              }
            >
              <Square className="h-3.5 w-3.5" />
              {cancelling ? 'Cancelling…' : 'Cancel run'}
            </Button>
          )}
          <span className="text-[11px] text-muted-foreground">
            Each stage takes ~2s · {pipeline.stages.length * 2}s total
          </span>
        </div>

        {/* Stage status summary */}
        {pipeline.stages.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {pipeline.stages.map((s, i) => (
              <div
                key={s.id}
                className="stat-card-23r flex items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5"
              >
                <StageStatusDot status={s.status} />
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="max-w-[140px] truncate text-[11px] font-medium">
                    {s.title}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pipeline JSON preview */}
      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
        <SectionTitle
          title="Pipeline spec"
          subtitle="Read-only JSON preview of the current pipeline. Use Export to copy it."
          right={
            <Button variant="ghost" size="sm" onClick={handleExport} disabled={running}>
              <ClipboardCopy className="h-3.5 w-3.5" />
              Copy JSON
            </Button>
          }
        />
        <pre className="max-h-[320px] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground/80">
          {JSON.stringify(
            {
              ...pipeline,
              stages: pipeline.stages.map((s) => ({
                id: s.id,
                modelType: s.modelType,
                title: s.title,
                summary: s.summary,
                status: s.status,
                inputPayload: s.inputPayload,
                cliArgs: s.cliArgs,
                createdJobId: s.createdJobId,
                runError: s.runError,
                skipped: s.skipped,
              })),
            },
            null,
            2,
          )}
        </pre>
      </section>

      {/* Dialogs */}
      <StageEditDialog
        stage={editStage}
        onClose={() => setEditStageId(null)}
        onSave={handleEditSave}
      />
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />
      {confirmDestructiveDialog}
    </div>
  );
}
