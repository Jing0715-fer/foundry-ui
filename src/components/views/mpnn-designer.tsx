'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  Beaker,
  Check,
  Dna,
  ExternalLink,
  FileJson,
  FlaskConical,
  Hash,
  Info,
  Layers,
  Loader2,
  Play,
  Save,
  Settings2,
  Sparkles,
  Terminal,
  Trash2,
  Workflow,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MPNN_WEIGHT_VARIANTS, getModel } from '@/lib/foundry-data';
import { presetsApi } from '@/lib/api';
import { useCheckpoints, useCreateAndRunJob, useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { ModelType, MpnnWeightVariant, Preset } from '@/lib/types';
import { JsonEditor } from '@/components/json-editor';
import { ModelTypeBadge, SectionTitle } from '@/components/shared/ui';
import { RecentModelJobs } from '@/components/shared/recent-model-jobs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SmartTooltip } from '@/components/ui/smart-tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Clock } from 'lucide-react';

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------

const MODEL_TYPES: ModelType[] = ['protein_mpnn', 'ligand_mpnn', 'soluble_mpnn'];

const DEFAULT_VARIANT_ID: Record<ModelType, string> = {
  protein_mpnn: 'pmpnn-020',
  ligand_mpnn: 'lmpnn-010-25',
  soluble_mpnn: 'smpnn-020',
  // Unused but required by Record<ModelType, …>:
  rfd3: '',
  rfd3na: '',
  rf3: '',
};

// Per-model accent classes (violet / fuchsia / amber)
const ACCENT: Record<
  string,
  { text: string; border: string; bg: string; bgSolid: string; bgSolidHover: string; gradient: string; ring: string; radio: string; badge: string }
> = {
  protein_mpnn: {
    text: 'text-violet-700 dark:text-violet-400',
    border: 'border-violet-500/40',
    bg: 'bg-violet-500/10',
    bgSolid: 'bg-violet-600',
    bgSolidHover: 'hover:bg-violet-700',
    gradient: 'from-violet-500/95 via-violet-600 to-violet-700',
    ring: 'ring-violet-500/30',
    radio: 'border-violet-500/50 text-violet-600 dark:text-violet-400',
    badge: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400',
  },
  ligand_mpnn: {
    text: 'text-fuchsia-700 dark:text-fuchsia-400',
    border: 'border-fuchsia-500/40',
    bg: 'bg-fuchsia-500/10',
    bgSolid: 'bg-fuchsia-600',
    bgSolidHover: 'hover:bg-fuchsia-700',
    gradient: 'from-fuchsia-500/95 via-fuchsia-600 to-fuchsia-700',
    ring: 'ring-fuchsia-500/30',
    radio: 'border-fuchsia-500/50 text-fuchsia-600 dark:text-fuchsia-400',
    badge: 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400',
  },
  soluble_mpnn: {
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-500/40',
    bg: 'bg-amber-500/10',
    bgSolid: 'bg-amber-600',
    bgSolidHover: 'hover:bg-amber-700',
    gradient: 'from-amber-500/95 via-amber-600 to-amber-700',
    ring: 'ring-amber-500/30',
    radio: 'border-amber-500/50 text-amber-600 dark:text-amber-400',
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  },
};

interface OverrideChip {
  key: string;
  value: string;
  label: string;
  description: string;
}

const OVERRIDE_CHIPS: OverrideChip[] = [
  {
    key: 'batch_size',
    value: '1',
    label: 'batch_size=1',
    description: 'Number of backbones processed per batch. Lower uses less GPU memory.',
  },
  {
    key: 'seed',
    value: '42',
    label: 'seed=42',
    description: 'Random seed for reproducibility. Same seed + same input → same output sequences.',
  },
  {
    key: 'dump_tensors',
    value: 'False',
    label: 'dump_tensors=False',
    description: 'If True, dumps model tensors for debugging. Very verbose — leave False for production runs.',
  },
];

const TIPS: { title: string; body: string }[] = [
  {
    title: 'Legacy weights',
    body:
      'All weight variants shipped with Foundry are the original repository weights — set is_legacy_weights=True (the designer does this for you).',
  },
  {
    title: 'Sampling temperature',
    body:
      'sampling_temp controls diversity: 0.1 is near-greedy (high confidence, low diversity), 0.2–0.3 gives more variety, 0.5+ is highly diverse but lower quality.',
  },
  {
    title: 'designed_residues syntax',
    body:
      'Use "A1,A2,A3" to design specific residues or "A1-50" for a range. "A" is the chain ID; leave empty to design everything. Combine with fixed_residues to lock catalytic residues.',
  },
  {
    title: 'σ noise variants',
    body:
      'σ (backbone_noise) controls how much backbone perturbation the model was trained with. 0.20 is the sweet spot — lower σ for crystal-structure backbones, higher σ for predicted backbones.',
  },
  {
    title: 'LigandMPNN bias shape limit',
    body:
      'ligand_mpnn_bias and mpnn_pair_bias cannot be saved to CIF output files due to shape limitations — they are passed at runtime only.',
  },
  {
    title: 'SolubleMPNN use case',
    body:
      'SolubleMPNN designs soluble analogues of membrane proteins while preserving function. Use it when you have a membrane-protein backbone and want a soluble variant.',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function variantToCheckpointName(v: MpnnWeightVariant): string {
  // e.g. "proteinmpnn_v_48_020.pt" → "proteinmpnn-v_48_020"
  return v.filename.replace(/\.pt$/, '').replace(/_/, '-');
}

function isOverrideActive(text: string, key: string): boolean {
  const re = new RegExp(`^\\s*${key}\\s*=`, 'm');
  return re.test(text);
}

function toggleOverride(text: string, chip: OverrideChip): string {
  const lines = text.split('\n');
  const idx = lines.findIndex((l) => {
    const t = l.trim();
    return t.startsWith(`${chip.key}=`) || t.startsWith(`${chip.key} =`);
  });
  if (idx >= 0) {
    return lines.filter((_, i) => i !== idx).join('\n');
  }
  const cleaned = lines
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  return [...cleaned, `${chip.key}=${chip.value}`].join('\n');
}

function parseOverrides(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function timestampStr(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
  );
}

function defaultOutDir(model: ModelType): string {
  return `logs/${model}/${timestampStr()}`;
}

function defaultTitle(model: ModelType): string {
  const m = getModel(model);
  return `MPNN — ${m?.shortName ?? model} ${timestampStr()}`;
}

// ---------------------------------------------------------------------------
// Params model
// ---------------------------------------------------------------------------

interface MpnnParams {
  input_pdb: string;
  num_seqs: number;
  sampling_temp: number;
  designed_residues: string;
  fixed_residues: string;
  omit_AAs: string;
  ca_only: boolean;
  backbone_noise: number;
  ligand_mpnn_bias: string;
  mpnn_pair_bias: string;
  ligand_context: number;
}

function defaultParams(): MpnnParams {
  return {
    input_pdb: '',
    num_seqs: 4,
    sampling_temp: 0.1,
    designed_residues: '',
    fixed_residues: '',
    omit_AAs: '',
    ca_only: false,
    backbone_noise: 0.2,
    ligand_mpnn_bias: '',
    mpnn_pair_bias: '',
    ligand_context: 25,
  };
}

function serializeParams(p: MpnnParams, model: ModelType): string {
  const obj: Record<string, unknown> = {
    input_pdb: p.input_pdb,
    num_seqs: p.num_seqs,
    sampling_temp: p.sampling_temp,
    backbone_noise: p.backbone_noise,
    ca_only: p.ca_only,
  };
  if (p.designed_residues.trim()) obj.designed_residues = p.designed_residues.trim();
  if (p.fixed_residues.trim()) obj.fixed_residues = p.fixed_residues.trim();
  if (p.omit_AAs.trim()) obj.omit_AAs = p.omit_AAs.trim();
  if (model === 'ligand_mpnn') {
    obj.ligand_context = p.ligand_context;
    if (p.ligand_mpnn_bias.trim()) obj.ligand_mpnn_bias = p.ligand_mpnn_bias.trim();
    if (p.mpnn_pair_bias.trim()) obj.mpnn_pair_bias = p.mpnn_pair_bias.trim();
  }
  return JSON.stringify(obj, null, 2);
}

function structuredOverrides(p: MpnnParams, model: ModelType): string[] {
  const out: string[] = [];
  if (p.input_pdb.trim()) out.push(`input_pdb=${p.input_pdb.trim()}`);
  out.push(`num_seqs=${p.num_seqs}`);
  out.push(`sampling_temp=${p.sampling_temp}`);
  out.push(`backbone_noise=${p.backbone_noise}`);
  if (p.ca_only) out.push(`ca_only=True`);
  if (p.designed_residues.trim()) out.push(`designed_residues=${p.designed_residues.trim()}`);
  if (p.fixed_residues.trim()) out.push(`fixed_residues=${p.fixed_residues.trim()}`);
  if (p.omit_AAs.trim()) out.push(`omit_AAs=${p.omit_AAs.trim()}`);
  if (model === 'ligand_mpnn') {
    out.push(`ligand_context=${p.ligand_context}`);
    if (p.ligand_mpnn_bias.trim()) out.push(`ligand_mpnn_bias=${p.ligand_mpnn_bias.trim()}`);
    if (p.mpnn_pair_bias.trim()) out.push(`mpnn_pair_bias=${p.mpnn_pair_bias.trim()}`);
  }
  return out;
}

function mergeParsedIntoParams(parsed: unknown): MpnnParams | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const next = defaultParams();
  const set = (key: keyof MpnnParams, coerce: (v: unknown) => unknown) => {
    if (key in obj) {
      try {
        (next as unknown as Record<string, unknown>)[key] = coerce(obj[key]);
      } catch {
        // ignore bad coerce
      }
    }
  };
  set('input_pdb', (v) => String(v));
  set('designed_residues', (v) => String(v));
  set('fixed_residues', (v) => String(v));
  set('omit_AAs', (v) => String(v));
  set('ligand_mpnn_bias', (v) => String(v));
  set('mpnn_pair_bias', (v) => String(v));
  set('num_seqs', (v) => Math.max(1, Math.min(32, Number(v) || 4)));
  set('ligand_context', (v) => Math.max(1, Number(v) || 25));
  set('sampling_temp', (v) => Math.max(0, Math.min(1, Number(v) || 0.1)));
  set('backbone_noise', (v) => Math.max(0, Math.min(0.5, Number(v) || 0.2)));
  set('ca_only', (v) => Boolean(v));
  return next;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function MpnnDesigner() {
  const activeModel = useAppStore((s) => s.activeModel);
  const setActiveModel = useAppStore((s) => s.setActiveModel);

  const accent = ACCENT[activeModel] ?? ACCENT.protein_mpnn;
  const model = getModel(activeModel);
  const cliCommand = model?.cliCommand ?? 'mpnn';

  const [variantId, setVariantId] = React.useState<string>(DEFAULT_VARIANT_ID[activeModel]);
  const [params, setParams] = React.useState<MpnnParams>(defaultParams);
  const [rawMode, setRawMode] = React.useState<boolean>(false);
  const [rawEdit, setRawEdit] = React.useState<string | null>(null);
  const [jsonError, setJsonError] = React.useState<string | null>(null);
  const [overrides, setOverrides] = React.useState<string>('batch_size=1\nseed=42');
  // Start empty to avoid SSR/client hydration mismatch (new Date() differs).
  const [outDir, setOutDir] = React.useState<string>('');
  const [title, setTitle] = React.useState<string>('');

  const checkpointsQ = useCheckpoints();
  const createAndRun = useCreateAndRunJob();

  // Populate timestamp-based defaults only on the client (initial mount).
  React.useEffect(() => {
    setOutDir(defaultOutDir(activeModel));
    setTitle(defaultTitle(activeModel));
    // Mount-only: deliberately empty deps so timestamps compute on the client.
  }, []);

  // If the active model changes externally (e.g. via the store), make sure the
  // selected weight variant still belongs to it — otherwise reset to recommended.
  React.useEffect(() => {
    const variants = MPNN_WEIGHT_VARIANTS.filter((v) => v.modelType === activeModel);
    if (!variants.some((v) => v.id === variantId)) {
      setVariantId(DEFAULT_VARIANT_ID[activeModel]);
    }
    setRawEdit(null);
    setJsonError(null);
  }, [activeModel, variantId]);

  // Consume a pending template (set by the Templates gallery / command palette).
  // Subscribes to pendingTemplate so it fires both on a fresh mount AND when
  // the user is already on the MPNN designer and selects another MPNN-family
  // template from the command palette (which doesn't trigger a remount).
  const pendingTemplate = useAppStore((s) => s.pendingTemplate);
  React.useEffect(() => {
    if (!pendingTemplate) return;
    const mt = pendingTemplate.modelType as ModelType;
    if (mt !== 'protein_mpnn' && mt !== 'ligand_mpnn' && mt !== 'soluble_mpnn') return;
    // Sync the store's activeModel first — the variant-reset effect above will
    // pick the recommended weight variant for the new model.
    if (activeModel !== mt) {
      setActiveModel(mt);
      setVariantId(DEFAULT_VARIANT_ID[mt]);
    }
    // Try to parse the payload into the structured params form. Fall back to
    // raw JSON mode if parsing fails so the user can still edit & run.
    try {
      const parsed = JSON.parse(pendingTemplate.inputPayload);
      const merged = mergeParsedIntoParams(parsed);
      if (merged) {
        setParams(merged);
        setRawEdit(null);
        setJsonError(null);
        setRawMode(false);
      } else {
        setRawMode(true);
        setRawEdit(pendingTemplate.inputPayload);
        setJsonError('Template payload is not a single MPNN parameter object — editing as raw JSON.');
      }
    } catch (e) {
      setRawMode(true);
      setRawEdit(pendingTemplate.inputPayload);
      setJsonError(e instanceof Error ? e.message : String(e));
    }
    setOverrides(pendingTemplate.cliArgs);
    setTitle(pendingTemplate.title);
    setOutDir(defaultOutDir(mt));
    useAppStore.getState().setPendingTemplate(null);
    toast.success(`Template loaded into ${getModel(mt)?.name ?? 'MPNN'} designer`, {
      description: pendingTemplate.title,
    });
  }, [pendingTemplate]);

  const variants = MPNN_WEIGHT_VARIANTS.filter((v) => v.modelType === activeModel);
  const selectedVariant = variants.find((v) => v.id === variantId) ?? variants[0];

  // Installed checkpoint names for the active model
  const installedCkptNames = React.useMemo(() => {
    const list = (checkpointsQ.data ?? []).filter(
      (c) => c.modelType === activeModel && c.installed,
    );
    return new Set(list.map((c) => c.name));
  }, [checkpointsQ.data, activeModel]);

  // Display string for raw JSON editor: the user's local edit if any, else the
  // serialized params object.
  const jsonStr = rawEdit !== null ? rawEdit : serializeParams(params, activeModel);

  function handleModelChange(next: ModelType) {
    if (next === activeModel) return;
    setActiveModel(next);
    setVariantId(DEFAULT_VARIANT_ID[next]);
    setRawEdit(null);
    setJsonError(null);
    setOutDir(defaultOutDir(next));
    setTitle(defaultTitle(next));
    toast.info(`Switched to ${getModel(next)?.name ?? next}`, {
      description: `Weight variant reset to the recommended default (σ=${
        MPNN_WEIGHT_VARIANTS.find((v) => v.id === DEFAULT_VARIANT_ID[next])?.sigma ?? '?'
      }).`,
    });
  }

  function handleRawJsonChange(v: string) {
    setRawEdit(v);
    try {
      const parsed = JSON.parse(v);
      const merged = mergeParsedIntoParams(parsed);
      if (merged) {
        setParams(merged);
        setRawEdit(null);
        setJsonError(null);
      } else {
        setJsonError('JSON must be a single object of MPNN parameters.');
      }
    } catch (e) {
      setJsonError(e instanceof Error ? e.message : String(e));
    }
  }

  function toggleRawMode(next: boolean) {
    setRawMode(next);
    if (!next) {
      // Discard any unsynced edits when returning to structured form.
      setRawEdit(null);
      setJsonError(null);
    }
  }

  function useDefaultOut() {
    setOutDir(defaultOutDir(activeModel));
    toast.success('Output directory reset to default');
  }

  function handleRun() {
    if (!title.trim()) {
      toast.error('Job title is required');
      return;
    }
    if (!outDir.trim()) {
      toast.error('Output directory is required');
      return;
    }
    if (!params.input_pdb.trim()) {
      toast.error('input_pdb is required', {
        description: 'Provide the path to the backbone PDB to design sequences for.',
      });
      return;
    }
    if (rawMode && jsonError) {
      toast.error('Fix the raw JSON before running', { description: jsonError });
      return;
    }
    if (!selectedVariant) {
      toast.error('Select a weight variant');
      return;
    }

    const structured = structuredOverrides(params, activeModel);
    const extra = parseOverrides(overrides).filter(
      // Filter out keys we already manage via the structured form / model_type /
      // is_legacy_weights / ckpt_path, so the textarea never duplicates them.
      (l) =>
        !l.startsWith('model_type=') &&
        !l.startsWith('is_legacy_weights=') &&
        !l.startsWith('ckpt_path=') &&
        !l.startsWith('input_pdb=') &&
        !l.startsWith('num_seqs=') &&
        !l.startsWith('sampling_temp=') &&
        !l.startsWith('backbone_noise=') &&
        !l.startsWith('designed_residues=') &&
        !l.startsWith('fixed_residues=') &&
        !l.startsWith('omit_AAs=') &&
        !l.startsWith('ca_only=') &&
        !l.startsWith('ligand_context=') &&
        !l.startsWith('ligand_mpnn_bias=') &&
        !l.startsWith('mpnn_pair_bias='),
    );

    const cliArgs = [
      `model_type=${activeModel}`,
      'is_legacy_weights=True',
      `ckpt_path=${selectedVariant.filename}`,
      ...structured,
      ...extra,
    ].join(' ');

    createAndRun.mutate({
      modelType: activeModel,
      title: title.trim(),
      inputPayload: serializeParams(params, activeModel),
      cliArgs,
      outDir: outDir.trim(),
    });
  }

  // ⌘+Enter / Ctrl+Enter triggers the Run button from anywhere in the designer.
  const handleRunRef = React.useRef(handleRun);
  React.useEffect(() => {
    handleRunRef.current = handleRun;
  });
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Live CLI preview
  const structured = structuredOverrides(params, activeModel);
  const extra = parseOverrides(overrides).filter(
    (l) =>
      !l.startsWith('model_type=') &&
      !l.startsWith('is_legacy_weights=') &&
      !l.startsWith('ckpt_path='),
  );
  const cliPreview =
    `${cliCommand} model_type=${activeModel} is_legacy_weights=True` +
    ` ckpt_path=${selectedVariant?.filename ?? '<ckpt>'}` +
    (params.input_pdb.trim() ? ` input_pdb=${params.input_pdb.trim()}` : ' input_pdb=<path>') +
    ` out_dir=${outDir || '<out_dir>'}` +
    (structured.filter((s) => !s.startsWith('input_pdb=')).length
      ? ` ${structured.filter((s) => !s.startsWith('input_pdb=')).join(' ')}`
      : '') +
    (extra.length ? ` ${extra.join(' ')}` : '');

  const canRun =
    title.trim() !== '' &&
    outDir.trim() !== '' &&
    params.input_pdb.trim() !== '' &&
    !createAndRun.isPending &&
    (!rawMode || !jsonError);

  return (
    <div className="space-y-6">
      {/* Header hero card with model selector */}
      <Card className={cn('relative overflow-hidden border-none py-0 gap-0 text-white shadow-lg', `bg-gradient-to-br ${accent.gradient}`)}>
        {/* Round 25-main — removed the `bg-grid` overlay per user feedback;
            the graph-paper texture competed with the title text. */}
        {/* Round 26-main — `py-0 gap-0` overrides Card default `py-6 gap-6`
            so the inner content fills the full gradient height with no bare
            strips. Dropped `view-hero-21r` (its border-bottom was the
            "white border" shorter than the gradient frame). */}
        {/* Round 26-r — slow drifting radial highlight for a "live" feel. */}
        <div className="hero-shimmer-26r" aria-hidden />
        <div className="relative">
          <div className="relative flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                  <ModelTabIcon modelType={activeModel} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                      MPNN Inverse Folder
                    </h2>
                    <ModelTypeBadge modelType={activeModel} />
                  </div>
                  <p className="mt-0.5 max-w-2xl text-xs text-white/85 sm:text-sm">
                    Design protein sequences given a fixed backbone. Compose a{' '}
                    <code className="font-mono text-white/90">{cliCommand}</code> job, pick a weight
                    variant, and launch — mirrors the Foundry CLI.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {/* Round 25-main — "Return to Overview" button. */}
                <button
                  type="button"
                  onClick={() => useAppStore.getState().setActiveView('overview')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  aria-label="Return to Overview"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Overview
                </button>
                {model?.paperUrl && (
                  <a
                    href={model.paperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                  >
                    <FileJson className="h-3.5 w-3.5" /> Read the paper
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            <Tabs value={activeModel} onValueChange={(v) => handleModelChange(v as ModelType)}>
              <TabsList className="bg-white/10 text-white/90 backdrop-blur">
                {MODEL_TYPES.map((mt) => (
                  <TabsTrigger
                    key={mt}
                    value={mt}
                    className="data-[state=active]:bg-white data-[state=active]:text-violet-900"
                  >
                    <ModelTabIcon modelType={mt} className="h-3.5 w-3.5" />
                    {getModel(mt)?.shortName ?? mt}
                  </TabsTrigger>
                ))}
              </TabsList>
              {MODEL_TYPES.map((mt) => (
                <TabsContent key={mt} value={mt} className="mt-3">
                  <ModelBlurb modelType={mt} />
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>
      </Card>

      {/* Round 26-main — inline "Recent MPNN jobs" panel (covers all 3 MPNN
          variants: protein_mpnn, ligand_mpnn, soluble_mpnn). */}
      <RecentModelJobs
        modelTypes={['protein_mpnn', 'ligand_mpnn', 'soluble_mpnn']}
        modelLabel="MPNN"
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column */}
        <div className="space-y-6">
          {/* Weight variant selector */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <SmartTooltip
                      content="Four σ / neighbor-count weight variants ship with each MPNN model. σ controls backbone noise during training — lower σ fits crystal-structure backbones better; higher σ fits predicted backbones. Recommended is the default for everyday use."
                      contentClassName="tooltip-content-14e"
                    >
                      <button
                        type="button"
                        aria-label="Weight variant help"
                        className="section-title-info-14e focus-ring-14e rounded-sm"
                      >
                        <Layers className={cn('h-4 w-4', accent.text)} />
                      </button>
                    </SmartTooltip>
                    Weight variant
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-[11px]">
                    Four σ / neighbor-count variants ship with each model. Recommended is the
                    default for everyday use.
                  </CardDescription>
                </div>
                {selectedVariant && (
                  <Badge variant="outline" className={cn('shrink-0 gap-1', accent.badge)}>
                    <Sparkles className="h-3 w-3" /> σ={selectedVariant.sigma}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={variantId}
                onValueChange={setVariantId}
                className="grid gap-3 sm:grid-cols-2"
              >
                {variants.map((v) => {
                  const active = variantId === v.id;
                  const recommended = v.id === DEFAULT_VARIANT_ID[activeModel];
                  const installed = installedCkptNames.has(variantToCheckpointName(v));
                  return (
                    <label
                      key={v.id}
                      htmlFor={`mpnn-variant-${v.id}`}
                      className={cn(
                        'example-chip-14e focus-ring-14e relative flex cursor-pointer flex-col gap-2 rounded-lg border p-3',
                        active
                          ? cn(accent.border, accent.bg, 'ring-1', accent.ring)
                          : 'border-border bg-card',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <RadioGroupItem
                          value={v.id}
                          id={`mpnn-variant-${v.id}`}
                          className={cn('mt-0.5', accent.radio)}
                        />
                        <div className="flex flex-wrap justify-end gap-1">
                          <Badge variant="outline" className={cn('gap-1 font-mono', accent.badge)}>
                            σ={v.sigma}
                          </Badge>
                          {recommended && (
                            <Badge className="gap-1 bg-primary text-primary-foreground">
                              <Sparkles className="h-2.5 w-2.5" /> Recommended
                            </Badge>
                          )}
                          {installed ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            >
                              <Check className="h-3 w-3" /> Installed
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1 text-muted-foreground">
                              <Layers className="h-3 w-3" /> {v.neighbors} nbrs
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          {v.neighbors} neighbors
                          {v.notes && (
                            <span className="text-[10px] font-normal text-muted-foreground">
                              · {v.notes}
                            </span>
                          )}
                        </div>
                        <code className="mt-1 block truncate font-mono text-[11px] text-muted-foreground">
                          {v.filename}
                        </code>
                      </div>
                    </label>
                  );
                })}
              </RadioGroup>
            </CardContent>
          </Card>

          {/* Backbone input (structured form + raw JSON toggle) */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label="Backbone input help"
                          className="section-title-info-14e focus-ring-14e rounded-sm"
                        >
                          <FileJson className={cn('h-4 w-4', accent.text)} />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="tooltip-content-14e">
                        The backbone PDB path plus MPNN sampling parameters. Toggle Raw JSON to edit
                        the full payload directly (e.g. for batch inputs).
                      </TooltipContent>
                    </Tooltip>
                    Backbone input
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-[11px]">
                    {rawMode ? (
                      <>Raw JSON — edit the full MPNN parameter payload directly.</>
                    ) : (
                      <>
                        Structured form — fields serialize to the MPNN JSON parameter payload.
                      </>
                    )}
                  </CardDescription>
                </div>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-2">
                      <Switch
                        id="mpnn-raw-mode"
                        checked={rawMode}
                        onCheckedChange={toggleRawMode}
                        aria-label="Toggle raw JSON editing mode"
                      />
                      <Label
                        htmlFor="mpnn-raw-mode"
                        className="cursor-pointer text-[11px] text-muted-foreground"
                      >
                        Raw JSON
                      </Label>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    Switch between the structured form and a free-edit JSON editor.
                  </TooltipContent>
                </Tooltip>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {rawMode ? (
                <div className="space-y-2">
                  <JsonEditor
                    value={jsonStr}
                    onChange={handleRawJsonChange}
                    language="json"
                    minHeight={360}
                    ariaLabel="MPNN parameters JSON"
                  />
                  {jsonError ? (
                    <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <code className="font-mono break-all">{jsonError}</code>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                      <Check className="h-3 w-3" /> JSON parsed cleanly — structured form is in sync.
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* input_pdb */}
                  <div className="space-y-1.5">
                    <Label htmlFor="mpnn-input-pdb" className="flex items-center gap-1.5 text-xs">
                      <FileJson className="h-3.5 w-3.5 text-muted-foreground" />
                      input_pdb <span className="text-destructive">*</span>
                      <FieldHint text="Path to the backbone PDB file. Sequences will be designed for this fixed backbone." />
                    </Label>
                    <Input
                      id="mpnn-input-pdb"
                      value={params.input_pdb}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, input_pdb: e.target.value }))
                      }
                      placeholder="/path/to/backbone.pdb"
                      className="font-mono text-xs focus-ring-14e"
                      aria-label="Backbone PDB path"
                    />
                  </div>

                  {/* num_seqs + sampling_temp + backbone_noise */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="mpnn-num-seqs"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                        num_seqs
                        <FieldHint text="Number of sequences to design per backbone. 1–32." />
                      </Label>
                      <Input
                        id="mpnn-num-seqs"
                        type="number"
                        min={1}
                        max={32}
                        step={1}
                        value={params.num_seqs}
                        onChange={(e) => {
                          const n = Math.max(1, Math.min(32, Number(e.target.value) || 1));
                          setParams((p) => ({ ...p, num_seqs: n }));
                        }}
                        className="font-mono text-xs focus-ring-14e"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="mpnn-ca-only"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <Workflow className="h-3.5 w-3.5 text-muted-foreground" />
                        ca_only
                        <FieldHint text="If True, only use Cα atoms (faster, less context)." />
                      </Label>
                      <div className="flex h-9 items-center gap-2">
                        <Switch
                          id="mpnn-ca-only"
                          checked={params.ca_only}
                          onCheckedChange={(v) => setParams((p) => ({ ...p, ca_only: v }))}
                          aria-label="Toggle ca_only"
                        />
                        <span className="font-mono text-xs text-muted-foreground">
                          {params.ca_only ? 'True' : 'False'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <SliderField
                    id="mpnn-sampling-temp"
                    label="sampling_temp"
                    icon={<Sparkles className="h-3.5 w-3.5 text-muted-foreground" />}
                    value={params.sampling_temp}
                    onChange={(v) => setParams((p) => ({ ...p, sampling_temp: v }))}
                    min={0}
                    max={1}
                    step={0.05}
                    description="Higher = more diverse, lower = more greedy. 0.1 is a good default."
                    accentText={accent.text}
                  />

                  <SliderField
                    id="mpnn-backbone-noise"
                    label="backbone_noise"
                    icon={<Sparkles className="h-3.5 w-3.5 text-muted-foreground" />}
                    value={params.backbone_noise}
                    onChange={(v) => setParams((p) => ({ ...p, backbone_noise: v }))}
                    min={0}
                    max={0.5}
                    step={0.05}
                    description="σ for training noise. Should match the selected weight variant."
                    accentText={accent.text}
                  />

                  {/* designed_residues + fixed_residues + omit_AAs */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="mpnn-designed"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <Dna className="h-3.5 w-3.5 text-muted-foreground" />
                        designed_residues
                        <FieldHint text='Residues to design, e.g. "A1,A2,A3" or "A1-50". Empty = design everything.' />
                      </Label>
                      <Input
                        id="mpnn-designed"
                        value={params.designed_residues}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, designed_residues: e.target.value }))
                        }
                        placeholder="A1,A2,A3"
                        className="font-mono text-xs focus-ring-14e"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="mpnn-fixed"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                        fixed_residues
                        <FieldHint text='Residues to keep fixed, e.g. "A1-10" for a catalytic motif.' />
                      </Label>
                      <Input
                        id="mpnn-fixed"
                        value={params.fixed_residues}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, fixed_residues: e.target.value }))
                        }
                        placeholder="A1-10"
                        className="font-mono text-xs focus-ring-14e"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="mpnn-omit"
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground" />
                      omit_AAs
                      <FieldHint text="Amino acids to forbid in designed sequences, e.g. C,W to exclude cysteine and tryptophan." />
                    </Label>
                    <Input
                      id="mpnn-omit"
                      value={params.omit_AAs}
                      onChange={(e) => setParams((p) => ({ ...p, omit_AAs: e.target.value }))}
                      placeholder="C,W"
                      className="font-mono text-xs focus-ring-14e"
                    />
                  </div>
                </div>
              )}

              {/* JSON payload preview (read-only) when not in raw mode */}
              {!rawMode && (
                <details className="group rounded-md border bg-muted/20">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-[11px] font-medium text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <FileJson className="h-3 w-3" /> JSON payload preview
                    </span>
                    <span className="text-[10px] group-open:hidden">expand</span>
                    <span className="hidden text-[10px] group-open:inline">collapse</span>
                  </summary>
                  <pre className="overflow-x-auto border-t px-3 py-2.5 font-mono text-[11px] leading-5">
                    <code>{serializeParams(params, activeModel)}</code>
                  </pre>
                </details>
              )}
            </CardContent>
          </Card>

          {/* LigandMPNN-specific panel */}
          {activeModel === 'ligand_mpnn' && (
            <Card className={cn('border', accent.border)}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Beaker className={cn('h-4 w-4', accent.text)} />
                  LigandMPNN options
                </CardTitle>
                <CardDescription className="mt-0.5 text-[11px]">
                  Per-atom and pair biases give LigandMPNN atomic-context awareness of ligands,
                  ions, and nucleic acids.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Alert className={cn('border', accent.border, accent.bg)}>
                  <AlertTriangle className={cn('h-4 w-4', accent.text)} />
                  <AlertTitle className="text-xs">Bias shape limitation</AlertTitle>
                  <AlertDescription className="text-[11px] leading-relaxed text-muted-foreground">
                    <code className="font-mono">mpnn_bias</code> and{' '}
                    <code className="font-mono">mpnn_pair_bias</code> cannot be saved to CIF files
                    due to shape limitations — they are passed at runtime only.
                  </AlertDescription>
                </Alert>

                <div className="space-y-1.5">
                  <Label htmlFor="mpnn-ligand-bias" className="flex items-center gap-1.5 text-xs">
                    <Beaker className="h-3.5 w-3.5 text-muted-foreground" />
                    ligand_mpnn_bias
                    <FieldHint text="JSON object of per-atom bias values applied during sampling." />
                  </Label>
                  <Textarea
                    id="mpnn-ligand-bias"
                    value={params.ligand_mpnn_bias}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, ligand_mpnn_bias: e.target.value }))
                    }
                    rows={4}
                    spellCheck={false}
                    className="font-mono text-xs"
                    placeholder='{"A": {"1": 0.5}}'
                    aria-label="ligand_mpnn_bias JSON"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="mpnn-pair-bias" className="flex items-center gap-1.5 text-xs">
                    <Beaker className="h-3.5 w-3.5 text-muted-foreground" />
                    mpnn_pair_bias
                    <FieldHint text="JSON object of pair-wise bias values applied during sampling." />
                  </Label>
                  <Textarea
                    id="mpnn-pair-bias"
                    value={params.mpnn_pair_bias}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, mpnn_pair_bias: e.target.value }))
                    }
                    rows={4}
                    spellCheck={false}
                    className="font-mono text-xs"
                    placeholder='{"A": {"1": {"B": {"2": 0.5}}}}'
                    aria-label="mpnn_pair_bias JSON"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="mpnn-ligand-context"
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                      ligand_context
                      <FieldHint text="Number of ligand atoms to use as context. 25 matches the recommended checkpoint." />
                    </Label>
                    <Input
                      id="mpnn-ligand-context"
                      type="number"
                      min={1}
                      step={1}
                      value={params.ligand_context}
                      onChange={(e) => {
                        const n = Math.max(1, Number(e.target.value) || 1);
                        setParams((p) => ({ ...p, ligand_context: n }));
                      }}
                      className="font-mono text-xs focus-ring-14e"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Hydra CLI overrides */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Hydra CLI overrides help"
                      className="section-title-info-14e focus-ring-14e rounded-sm"
                    >
                      <Settings2 className={cn('h-4 w-4', accent.text)} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Hydra-style <code className="font-mono">key=value</code> overrides appended to the
                    <code className="font-mono"> {cliCommand}</code> CLI call. Keys managed by the
                    structured form above are filtered out automatically.
                  </TooltipContent>
                </Tooltip>
                Hydra CLI overrides
              </CardTitle>
              <CardDescription className="mt-0.5 text-[11px]">
                Toggle common overrides or free-edit one{' '}
                <code className="font-mono">key=value</code> per line. MPNN uses Hydra-style{' '}
                <code className="font-mono">key=value</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="toolbar-21r flex flex-wrap gap-2">
                {OVERRIDE_CHIPS.map((chip) => {
                  const active = isOverrideActive(overrides, chip.key);
                  return (
                    <Tooltip key={chip.key}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => setOverrides((t) => toggleOverride(t, chip))}
                          aria-pressed={active}
                          aria-label={`Toggle override ${chip.label}`}
                          className={cn(
                            'example-chip-14e focus-ring-14e inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium',
                            active
                              ? cn(accent.border, accent.bg, accent.text)
                              : 'border-border bg-background text-muted-foreground',
                          )}
                        >
                          {active && <Check className="h-3 w-3" />}
                          <span className="font-mono">{chip.label}</span>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="tooltip-content-14e max-w-xs">{chip.description}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>

              <div>
                <Label htmlFor="mpnn-overrides" className="sr-only">
                  Hydra overrides (one key=value per line)
                </Label>
                <Textarea
                  id="mpnn-overrides"
                  value={overrides}
                  onChange={(e) => setOverrides(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  className="font-mono text-xs"
                  placeholder="batch_size=1, seed=42, dump_tensors=False…"
                  aria-label="Hydra CLI overrides"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <Terminal className="h-3 w-3" /> Command preview
                </div>
                <pre className="scrollbar-thin-16e overflow-x-auto rounded-md border bg-muted/40 px-3 py-2.5 font-mono text-[11px] leading-5 text-foreground">
                  <code>{cliPreview}</code>
                </pre>
              </div>
            </CardContent>
          </Card>

          {/* Launch job */}
          <Card className={cn('card-glow-16e border', accent.border)}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Launch job help"
                      className="section-title-info-14e focus-ring-14e rounded-sm"
                    >
                      <Play className={cn('h-4 w-4', accent.text)} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Submits the job to the Foundry runner and navigates to the Jobs view.
                    <div className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                      Shortcut:
                      <kbd className="kbd-14e">⌘</kbd>
                      <span>+</span>
                      <kbd className="kbd-14e">Enter</kbd>
                    </div>
                  </TooltipContent>
                </Tooltip>
                Launch job
              </CardTitle>
              <CardDescription className="mt-0.5 text-[11px]">
                Submit to the Foundry runner — you&apos;ll be taken to the Jobs view to watch
                progress.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="input-focus-glow-16e space-y-1.5 rounded-md border border-transparent">
                  <Label htmlFor="mpnn-title" className="text-xs">
                    Job title
                  </Label>
                  <Input
                    id="mpnn-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="MPNN — ProteinMPNN 2024-01-01-12-00-00"
                    className="focus-ring-14e"
                  />
                </div>
                <div className="input-focus-glow-16e space-y-1.5 rounded-md border border-transparent">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="mpnn-outdir" className="text-xs">
                      Output directory
                    </Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="btn-press-16e h-6 px-2 text-[11px] focus-ring-14e"
                      onClick={useDefaultOut}
                      aria-label="Reset output directory to default"
                    >
                      Use default
                    </Button>
                  </div>
                  <Input
                    id="mpnn-outdir"
                    value={outDir}
                    onChange={(e) => setOutDir(e.target.value)}
                    placeholder={`logs/${activeModel}/2024-01-01-12-00-00`}
                    className="font-mono text-xs focus-ring-14e"
                  />
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleRun}
                    disabled={!canRun}
                    className={cn('btn-press-16e w-full text-white focus-ring-14e', accent.bgSolid, accent.bgSolidHover)}
                    size="lg"
                    aria-label="Run MPNN inverse fold job"
                  >
                    {createAndRun.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                    )}
                    {createAndRun.isPending
                      ? 'Starting…'
                      : `Run ${model?.shortName ?? 'MPNN'} inverse fold`}
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="tooltip-content-14e">
                  Submits the job to the Foundry runner and navigates to the Jobs view.
                  <div className="mt-1.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                    Shortcut:
                    <kbd className="kbd-14e">⌘</kbd>
                    <span>+</span>
                    <kbd className="kbd-14e">Enter</kbd>
                  </div>
                </TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>
        </div>

        {/* Right column: tips + presets */}
        <div className="space-y-6">
          <TipsCard accentText={accent.text} />
          <PresetsCard
            modelType={activeModel}
            currentPayload={serializeParams(params, activeModel)}
            onLoadPreset={(p) => {
              try {
                const parsed = JSON.parse(p.payload);
                const merged = mergeParsedIntoParams(parsed);
                if (merged) {
                  setParams(merged);
                  setRawEdit(null);
                  setJsonError(null);
                  toast.success(`Loaded preset: ${p.name}`);
                } else {
                  toast.error('Preset payload is not a valid MPNN params object');
                }
              } catch (e) {
                toast.error(
                  `Could not parse preset: ${e instanceof Error ? e.message : String(e)}`,
                );
              }
            }}
          />
        </div>
      </div>

      {/* Recent MPNN jobs mini-list */}
      <RecentMpnnJobsCard accentText={accent.text} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ModelTabIcon({
  modelType,
  className,
}: {
  modelType: ModelType;
  className?: string;
}) {
  if (modelType === 'ligand_mpnn') return <Beaker className={className} />;
  if (modelType === 'soluble_mpnn') return <FlaskConical className={className} />;
  return <Workflow className={className} />;
}

function ModelBlurb({ modelType }: { modelType: ModelType }) {
  const m = getModel(modelType);
  if (!m) return null;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-white/20 bg-white/10 p-3 text-white backdrop-blur sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/15">
          <ModelTabIcon modelType={modelType} className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{m.name}</span>
            <Badge
              variant="outline"
              className="border-white/30 bg-white/10 text-white"
            >
              <code className="code-chip-21r font-mono text-[10px]">{m.cliCommand}</code>
            </Badge>
          </div>
          <p className="mt-0.5 text-[11px] text-white/85">{m.tagline}</p>
        </div>
      </div>
      <a
        href={m.paperUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1 text-xs text-white hover:underline"
      >
        Paper <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

function FieldHint({ text }: { text: string }) {
  return (
    <SmartTooltip content={text} contentClassName="max-w-xs">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Field help"
        className="text-muted-foreground/70 hover:text-foreground"
      >
        <Info className="h-3 w-3" />
      </button>
    </SmartTooltip>
  );
}

function SliderField({
  id,
  label,
  icon,
  value,
  onChange,
  min,
  max,
  step,
  description,
  accentText,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  description: string;
  accentText: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="flex items-center gap-1.5 text-xs">
          {icon}
          <span className="font-mono">{label}</span>
        </Label>
        <span className={cn('font-mono text-xs tabular-nums', accentText)}>
          {value.toFixed(2)}
        </span>
      </div>
      <Slider
        id={id}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(vals) => onChange(vals[0])}
        aria-label={label}
      />
      <p className="text-[11px] text-muted-foreground">{description}</p>
    </div>
  );
}

function TipsCard({ accentText }: { accentText: string }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Info className={cn('h-4 w-4', accentText)} />
          Tips &amp; syntax
        </CardTitle>
        <CardDescription className="mt-0.5 text-[11px]">
          MPNN inverse-folding cheatsheet
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {TIPS.map((t) => (
          <div
            key={t.title}
            className="rounded-md border border-dashed bg-muted/20 p-2.5"
          >
            <div className="text-xs font-semibold">{t.title}</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              {t.body}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function PresetsCard({
  modelType,
  currentPayload,
  onLoadPreset,
}: {
  modelType: ModelType;
  currentPayload: string;
  onLoadPreset: (p: Preset) => void;
}) {
  const qc = useQueryClient();
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');

  const presetsQ = useQuery({
    queryKey: ['presets', modelType],
    queryFn: () => presetsApi.list(modelType),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      presetsApi.create({
        name: name.trim(),
        modelType,
        description: description.trim() || undefined,
        payload: currentPayload,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', modelType] });
      setSaveOpen(false);
      setName('');
      setDescription('');
      toast.success('Preset saved');
    },
    onError: (e: Error) => toast.error(`Save failed: ${e.message}`),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => presetsApi.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', modelType] });
      toast.success('Preset removed');
    },
    onError: (e: Error) => toast.error(`Remove failed: ${e.message}`),
  });

  const presets = presetsQ.data ?? [];
  const modelLabel = getModel(modelType)?.shortName ?? modelType;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Save className="h-4 w-4 text-primary" />
              Recent presets
            </CardTitle>
            <CardDescription className="mt-0.5 text-[11px]">
              Saved {modelLabel} inverse-folding configs
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 shrink-0 text-xs"
            onClick={() => setSaveOpen(true)}
            disabled={!currentPayload.trim()}
          >
            <Save className="mr-1 h-3 w-3" /> Save current
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {presetsQ.isLoading ? (
          <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Loading…
          </div>
        ) : presets.length === 0 ? (
          <div className="rounded-md border border-dashed bg-muted/20 px-3 py-6 text-center">
            <p className="text-xs text-muted-foreground">No presets yet.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Save the current config to reuse it later.
            </p>
          </div>
        ) : (
          <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {presets.map((p) => (
              <li
                key={p.id}
                className="group rounded-md border bg-card p-2.5 transition-colors hover:border-primary/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{p.name}</div>
                    {p.description && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                        {p.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => onLoadPreset(p)}
                    >
                      Load
                    </Button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => removeMutation.mutate(p.id)}
                          disabled={removeMutation.isPending}
                          aria-label={`Remove preset ${p.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Remove preset</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save preset</DialogTitle>
            <DialogDescription>
              Save the current {modelLabel} config as a reusable preset.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="preset-name" className="text-xs">
                Name
              </Label>
              <Input
                id="preset-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Soluble-binder v2"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="preset-desc" className="text-xs">
                Description (optional)
              </Label>
              <Input
                id="preset-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short note about what this preset does"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!name.trim() || saveMutation.isPending}
            >
              {saveMutation.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function RecentMpnnJobsCard({ accentText }: { accentText: string }) {
  const jobsQ = useJobs();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const allJobs = jobsQ.data ?? [];
  // Most recent first; keep only the 3 MPNN-family model types; cap at 3.
  const mpnnTypes: ModelType[] = ['protein_mpnn', 'ligand_mpnn', 'soluble_mpnn'];
  const recent = [...allJobs]
    .filter((j) => mpnnTypes.includes(j.modelType))
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0))
    .slice(0, 3);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock className={cn('h-4 w-4', accentText)} />
              Recent MPNN jobs
            </CardTitle>
            <CardDescription className="mt-0.5 text-[11px]">
              The 3 most recently created ProteinMPNN / LigandMPNN / SolubleMPNN jobs — click to jump to the Jobs view.
            </CardDescription>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs focus-ring-14e"
                onClick={() => setActiveView('jobs')}
                aria-label="Open Jobs view"
              >
                View all
              </Button>
            </TooltipTrigger>
            <TooltipContent className="tooltip-content-14e">
              Open the Jobs view to see every job (RFD3, RF3, MPNN).
            </TooltipContent>
          </Tooltip>
        </div>
      </CardHeader>
      <CardContent>
        {recent.length === 0 ? (
          <div className="rounded-md border border-dashed bg-muted/20 px-3 py-6 text-center">
            <p className="text-xs text-muted-foreground">No MPNN jobs yet.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Compose a backbone input above and hit Run to start your first inverse fold.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {recent.map((job) => (
              <li key={job.id}>
                <button
                  type="button"
                  onClick={() => setActiveView('jobs')}
                  className="recent-job-row-14e focus-ring-14e w-full text-left"
                  aria-label={`Open Jobs view for ${job.title}`}
                >
                  <Clock className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{job.title}</span>
                  <span className="text-[10px] uppercase text-muted-foreground">{job.status}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
