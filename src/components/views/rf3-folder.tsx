'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  Check,
  Clock,
  Database,
  Dna,
  ExternalLink,
  FileJson,
  FileText,
  Info,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { RF3_EXAMPLES, getModel } from '@/lib/foundry-data';
import { presetsApi, validateApi } from '@/lib/api';
import { useCheckpoints, useCreateAndRunJob, useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { Preset } from '@/lib/types';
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

// ---------------------------------------------------------------------------
// Static data
// ---------------------------------------------------------------------------

interface CheckpointVariant {
  variant: string;
  description: string;
  size: string;
  recommended?: boolean;
  useCase: string;
}

const CHECKPOINT_VARIANTS: CheckpointVariant[] = [
  {
    variant: 'Latest',
    description: 'Most recent RF3 model with bugfixes from the preprint (training cutoff 01/24).',
    size: '1.8 GB',
    recommended: true,
    useCase: 'Best for everyday folding — use this unless you need to reproduce a benchmark.',
  },
  {
    variant: 'Preprint',
    description: 'Original preprint RF3 model (training cutoff 01/24).',
    size: '1.8 GB',
    useCase: 'Reproduce preprint results; identical architecture to Latest before bugfixes.',
  },
  {
    variant: 'Benchmark',
    description: 'Benchmark RF3 model (training cutoff 09/21) for fair comparison.',
    size: '1.8 GB',
    useCase: 'Compare against baselines trained on older PDB snapshots.',
  },
];

interface OverrideChip {
  key: string;
  value: string;
  label: string;
  description: string;
}

const OVERRIDE_CHIPS: OverrideChip[] = [
  {
    key: 'num_seeds',
    value: '1',
    label: 'num_seeds=1',
    description: 'Number of seeds to run for each input. More seeds = more diverse predictions.',
  },
  {
    key: 'num_samples',
    value: '1',
    label: 'num_samples=1',
    description: 'Number of samples per seed. Increases the total number of returned structures.',
  },
  {
    key: 'early_stopping_plddt_threshold',
    value: '70.0',
    label: 'early_stopping_plddt_threshold=70.0',
    description:
      'Abort a sample early if its predicted pLDDT drops below this threshold. Saves compute on clearly-wrong predictions.',
  },
  {
    key: 'raise_if_missing_msa_for_protein_of_length_n',
    value: '10',
    label: 'raise_if_missing_msa_for_protein_of_length_n=10',
    description:
      'Raise an error if any protein chain with ≥N residues is missing an MSA. Set to a large number to disable.',
  },
  {
    key: 'dump_summary_confidences',
    value: 'True',
    label: 'dump_summary_confidences=True',
    description: 'Write a summary of per-residue confidences (pLDDT, PAE) alongside the output CIF.',
  },
];

const TIPS: { title: string; body: string }[] = [
  {
    title: 'MSA format',
    body:
      'RF3 reads .a3m (recommended) and .fasta MSAs. Set msa_path on each component. Pre-paired MSAs and on-the-fly MSA generation are not supported yet.',
  },
  {
    title: 'Batch processing',
    body:
      'Pass a JSON array of input objects (or a folder of .cif files) to amortize model load across many predictions — much faster than one job per target.',
  },
  {
    title: 'Early stopping',
    body:
      'Set early_stopping_plddt_threshold (e.g. 70.0) to abort low-confidence samples early and reclaim GPU time for the next seed.',
  },
  {
    title: 'Chiral ligands',
    body:
      'RF3 has implicit chirality and atom-level geometric conditioning, so chiral ligands and fixed-backbone docking are handled natively — no extra flags required.',
  },
  {
    title: 'Non-canonical residues',
    body:
      'Use X in MSAs for non-canonical residues. In the seq field, write them with parenthetical syntax, e.g. ...A(MSE)R... for selenomethionine.',
  },
  {
    title: 'Checkpoints',
    body:
      'Latest (01/24) is recommended for everyday use. Benchmark (09/21) uses an older PDB training cutoff for fair comparison against published baselines.',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function readOverrideValue(text: string, key: string): string | null {
  const re = new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'm');
  const m = text.match(re);
  return m ? m[1] : null;
}

function setOverrideValue(text: string, key: string, value: string): string {
  const lines = text.split('\n');
  const idx = lines.findIndex((l) => {
    const t = l.trim();
    return t.startsWith(`${key}=`) || t.startsWith(`${key} =`);
  });
  const newLine = `${key}=${value}`;
  if (idx >= 0) {
    const next = [...lines];
    next[idx] = newLine;
    return next.join('\n');
  }
  const cleaned = lines
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  return [...cleaned, newLine].join('\n');
}

function timestampStr(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
  );
}

function defaultOutDir(): string {
  return `logs/rf3/${timestampStr()}`;
}

function defaultTitle(exampleName?: string): string {
  return exampleName ? `RF3 — ${exampleName}` : `RF3 fold — ${timestampStr()}`;
}

function parseOverrides(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

// Inject (or remove) an msa_path on the first component of a JSON-object payload.
// Returns the new payload string plus a status note. Leaves arrays / invalid JSON untouched.
function applyMsaPath(
  payload: string,
  msaPath: string,
): { payload: string; note: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return { payload, note: 'Payload is not valid JSON — MSA path not injected.' };
  }
  if (Array.isArray(parsed)) {
    return { payload, note: 'Batch (array) input — set msa_path per component in the editor.' };
  }
  if (!parsed || typeof parsed !== 'object' || !('components' in parsed)) {
    return { payload, note: 'Payload has no components[] — MSA path not injected.' };
  }
  const obj = parsed as { components?: unknown[] };
  if (!Array.isArray(obj.components) || obj.components.length === 0 || !obj.components[0]) {
    return { payload, note: 'components[0] is empty — MSA path not injected.' };
  }
  const first = obj.components[0] as Record<string, unknown>;
  if (msaPath.trim() === '') {
    if ('msa_path' in first) {
      const { msa_path: _drop, ...rest } = first;
      obj.components[0] = rest;
      return { payload: JSON.stringify(obj, null, 2), note: null };
    }
    return { payload, note: null };
  }
  first.msa_path = msaPath.trim();
  return { payload: JSON.stringify(obj, null, 2), note: null };
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function Rf3Folder() {
  const model = getModel('rf3');

  const [variant, setVariant] = React.useState<string>(
    model?.defaultCheckpointVariant ?? 'Latest',
  );
  const [activeExampleId, setActiveExampleId] = React.useState<string>(RF3_EXAMPLES[0].id);
  const [jsonPayload, setJsonPayload] = React.useState<string>(RF3_EXAMPLES[0].payload);
  const [cifMode, setCifMode] = React.useState<boolean>(false);
  const [cifPath, setCifPath] = React.useState<string>('');
  const [msaPath, setMsaPath] = React.useState<string>('');
  const [msaNote, setMsaNote] = React.useState<string | null>(null);
  const [overrides, setOverrides] = React.useState<string>(
    'dump_summary_confidences=True',
  );
  // Start empty to avoid SSR/client hydration mismatch (new Date() differs).
  const [outDir, setOutDir] = React.useState<string>('');
  const [title, setTitle] = React.useState<string>('');
  const [validation, setValidation] = React.useState<{
    status: 'unchecked' | 'valid' | 'invalid';
    error?: string;
  }>({ status: 'unchecked' });
  const [isValidating, setIsValidating] = React.useState(false);

  const checkpointsQ = useCheckpoints();
  const createAndRun = useCreateAndRunJob();

  const activeExample = RF3_EXAMPLES.find((e) => e.id === activeExampleId);

  // Populate timestamp-based defaults only on the client (initial mount).
  React.useEffect(() => {
    const ex = RF3_EXAMPLES.find((e) => e.id === activeExampleId);
    setOutDir(defaultOutDir());
    setTitle(defaultTitle(ex?.name));
  }, []);

  // Consume a pending template (set by the Templates gallery / command palette).
  // Subscribes to pendingTemplate so it fires both on a fresh mount AND when
  // the user is already on the RF3 folder and selects another rf3 template
  // from the command palette (which doesn't trigger a remount).
  const pendingTemplate = useAppStore((s) => s.pendingTemplate);
  React.useEffect(() => {
    if (!pendingTemplate) return;
    if (pendingTemplate.modelType !== 'rf3') return;
    setCifMode(false);
    setCifPath('');
    setJsonPayload(pendingTemplate.inputPayload);
    setMsaPath('');
    setMsaNote(null);
    setOverrides(pendingTemplate.cliArgs);
    setActiveExampleId('');
    setTitle(pendingTemplate.title);
    setOutDir(defaultOutDir());
    setValidation({ status: 'unchecked' });
    useAppStore.getState().setPendingTemplate(null);
    toast.success('Template loaded into RF3 folder', {
      description: pendingTemplate.title,
    });
  }, [pendingTemplate]);

  // Installed checkpoint variants for rf3.
  const rf3Ckpts = (checkpointsQ.data ?? []).filter((c) => c.modelType === 'rf3');
  const installedVariants = new Set(
    rf3Ckpts.filter((c) => c.installed).map((c) => c.variant),
  );

  const effectivePayload = cifMode ? cifPath : jsonPayload;

  function loadExample(id: string) {
    const ex = RF3_EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    setActiveExampleId(id);
    setCifMode(false);
    setJsonPayload(ex.payload);
    setMsaPath('');
    setMsaNote(null);
    setValidation({ status: 'unchecked' });
    setOutDir(defaultOutDir());
    setTitle(defaultTitle(ex.name));
  }

  function resetToExample() {
    if (!activeExample) return;
    setCifMode(false);
    setJsonPayload(activeExample.payload);
    setMsaPath('');
    setMsaNote(null);
    setValidation({ status: 'unchecked' });
    toast.info('Reverted to example payload', { description: activeExample.name });
  }

  function useDefaultOut() {
    setOutDir(defaultOutDir());
    toast.success('Output directory reset to default');
  }

  function handleMsaPathChange(next: string) {
    setMsaPath(next);
    if (cifMode) {
      setMsaNote('CIF mode — embed MSA paths via _msa_paths_by_chain_id headers in the .cif file.');
      return;
    }
    const { payload: newPayload, note } = applyMsaPath(jsonPayload, next);
    setJsonPayload(newPayload);
    setMsaNote(note);
    if (validation.status !== 'unchecked') setValidation({ status: 'unchecked' });
  }

  async function handleValidate() {
    if (cifMode) {
      toast.info('CIF path mode — validation skipped', {
        description: 'RF3 will parse the .cif file at run time.',
      });
      return;
    }
    setIsValidating(true);
    try {
      const res = await validateApi.validate(jsonPayload, 'rf3');
      if (res.ok) {
        setValidation({ status: 'valid' });
        toast.success('Input is valid', {
          description: 'RF3 JSON parsed cleanly.',
        });
      } else {
        setValidation({ status: 'invalid', error: res.error });
        toast.error('Validation failed', { description: res.error });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setValidation({ status: 'invalid', error: msg });
      toast.error('Validation failed', { description: msg });
    } finally {
      setIsValidating(false);
    }
  }

  function handleEarlyStoppingSlider(value: number) {
    setOverrides((t) => setOverrideValue(t, 'early_stopping_plddt_threshold', value.toFixed(1)));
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
    if (!effectivePayload.trim()) {
      toast.error(cifMode ? 'CIF file path is empty' : 'Input payload is empty');
      return;
    }
    if (cifMode && !cifPath.trim().toLowerCase().endsWith('.cif')) {
      toast.warning('CIF path does not end in .cif — proceeding anyway', {
        description: 'RF3 will attempt to parse the file as CIF.',
      });
    }
    const overridesList = parseOverrides(overrides).filter(
      (l) => !l.startsWith('ckpt_path='),
    );
    const cliArgs = ['ckpt_path=' + variant, ...overridesList].join(' ');
    createAndRun.mutate({
      modelType: 'rf3',
      title: title.trim(),
      inputPayload: effectivePayload,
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

  // CLI preview values
  const inputsToken = cifMode
    ? cifPath.trim() || '<cif_path>'
    : 'rf3_input.json';
  const overridesList = parseOverrides(overrides).filter(
    (l) => !l.startsWith('ckpt_path='),
  );
  const cliPreview =
    `rf3 fold inputs=${inputsToken} out_dir=${outDir || '<out_dir>'}` +
    ` ckpt_path=${variant}` +
    (overridesList.length ? ` ${overridesList.join(' ')}` : '');

  const earlyStoppingActive = isOverrideActive(overrides, 'early_stopping_plddt_threshold');
  const earlyStoppingValue = (() => {
    const v = readOverrideValue(overrides, 'early_stopping_plddt_threshold');
    const n = v ? parseFloat(v) : NaN;
    return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 70;
  })();

  const canRun =
    title.trim() !== '' &&
    outDir.trim() !== '' &&
    effectivePayload.trim() !== '' &&
    !createAndRun.isPending;

  return (
    <div className="space-y-6">
      {/* Header hero card */}
      <Card className="relative overflow-hidden border-none bg-gradient-to-br from-cyan-500/95 via-cyan-600 to-cyan-700 py-0 gap-0 text-white shadow-lg">
        {/* Round 25-main — removed the `bg-grid` overlay per user feedback;
            the graph-paper texture competed with the title text. The gradient
            alone provides enough visual depth. */}
        {/* Round 26-main — override the Card default `py-6 gap-6` with
            `py-0 gap-0` so the inner content's own `p-5 sm:p-6` padding
            controls the hero height. Previously the Card's 48px vertical
            padding created bare gradient strips above/below the
            `view-hero-21r` border-bottom, making the "white border" appear
            shorter than the colored background. Also dropped the
            `view-hero-21r` class from the inner div — its hairline
            border-bottom + primary-tint bg are redundant inside a vivid
            gradient Card. */}
        {/* Round 26-r — slow drifting radial highlight for a "live" feel. */}
        <div className="hero-shimmer-26r" aria-hidden />
        <div className="relative">
          <div className="relative flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                <Boxes className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                    RosettaFold3 (RF3)
                  </h2>
                  <ModelTypeBadge modelType="rf3" />
                </div>
                <p className="mt-0.5 max-w-2xl text-xs text-white/85 sm:text-sm">
                  {model?.tagline}. Compose a fold job, pick a checkpoint, and launch —
                  mirrors the{' '}
                  <code className="font-mono text-white/90">rf3 fold</code> CLI.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {/* Round 25-main — "Return to Overview" button so users can jump
                  back to the landing hero without using the sidebar. */}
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
                  <FileText className="h-3.5 w-3.5" /> Read the paper
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Round 26-main — inline "Recent RF3 jobs" panel. Collapsible, shows
          the 3 most recent rf3 jobs with status + relative time + click to
          jump into the Jobs view with that job pre-selected. */}
      <RecentModelJobs modelTypes={['rf3']} modelLabel="RF3" />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column */}
        <div className="space-y-6">
          {/* Checkpoint selector */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <SmartTooltip
                      content="Three RF3 checkpoints ship with Foundry. Latest is recommended for everyday use; Preprint reproduces the original paper; Benchmark uses an older PDB training cutoff for fair comparison against published baselines."
                      contentClassName="tooltip-content-14e"
                    >
                      <button
                        type="button"
                        aria-label="Checkpoint help"
                        className="section-title-info-14e focus-ring-14e rounded-sm"
                      >
                        <Database className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                      </button>
                    </SmartTooltip>
                    Checkpoint
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-[11px]">
                    Three RF3 checkpoints ship with Foundry. Latest is recommended.
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className="shrink-0 gap-1 border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                >
                  <Sparkles className="h-3 w-3" /> ckpt_path={variant}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={variant}
                onValueChange={setVariant}
                className="grid gap-3 sm:grid-cols-3"
              >
                {CHECKPOINT_VARIANTS.map((cv) => {
                  const active = variant === cv.variant;
                  const installed = installedVariants.has(cv.variant);
                  return (
                    <label
                      key={cv.variant}
                      htmlFor={`rf3-ckpt-${cv.variant}`}
                      className={cn(
                        'example-chip-14e focus-ring-14e relative flex cursor-pointer flex-col gap-2 rounded-lg border p-3',
                        active
                          ? 'border-cyan-500/50 bg-cyan-500/5 ring-1 ring-cyan-500/30'
                          : 'border-border bg-card',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <RadioGroupItem
                          value={cv.variant}
                          id={`rf3-ckpt-${cv.variant}`}
                          className="mt-0.5 border-cyan-500/50 text-cyan-600 dark:text-cyan-400"
                        />
                        <div className="flex flex-wrap justify-end gap-1">
                          {cv.recommended && (
                            <Badge className="gap-1 bg-cyan-500 text-white">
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
                            <Badge
                              variant="outline"
                              className="gap-1 text-muted-foreground"
                            >
                              <Database className="h-3 w-3" /> {cv.size}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold">
                          {cv.variant}
                          {installed && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {cv.size}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                          {cv.description}
                        </p>
                        <p className="mt-1.5 text-[11px] italic text-muted-foreground/80">
                          {cv.useCase}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </RadioGroup>
            </CardContent>
          </Card>

          {/* Example gallery */}
          <div>
            <SectionTitle
              title="Example gallery"
              subtitle="Load a starter input spec — then tweak sequences, MSAs, and overrides."
              right={
                <div className="flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label="Example gallery help"
                        className="section-title-info-14e focus-ring-14e rounded-sm"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent className="tooltip-content-14e">
                      Click any chip to load its starter payload. Examples with MSAs include a paired
                      .a3m. Active example is highlighted with a cyan border.
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs focus-ring-14e"
                        onClick={resetToExample}
                        disabled={!activeExample}
                        aria-label="Reset input payload to the active example"
                      >
                        <RotateCcw className="mr-1 h-3 w-3" /> Reset
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="tooltip-content-14e">
                      Revert the input payload to the active example spec.
                    </TooltipContent>
                  </Tooltip>
                </div>
              }
            />
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {RF3_EXAMPLES.map((ex) => {
                const active = ex.id === activeExampleId && !cifMode;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => loadExample(ex.id)}
                    aria-pressed={active}
                    aria-label={`Load example ${ex.name}`}
                    className={cn(
                      'example-chip-14e focus-ring-14e group relative w-72 shrink-0 rounded-lg border bg-card p-3 text-left',
                      active
                        ? 'border-cyan-500/50 ring-1 ring-cyan-500/30 shadow-sm'
                        : 'border-border',
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          active && 'text-cyan-700 dark:text-cyan-400',
                        )}
                      >
                        {ex.name}
                      </span>
                      {active && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                      )}
                    </div>
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      {ex.hasMsa ? (
                        <Badge
                          variant="outline"
                          className="gap-1 border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                        >
                          <Dna className="h-3 w-3" /> with MSA
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="gap-1 border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                        >
                          <Boxes className="h-3 w-3" /> folding
                        </Badge>
                      )}
                      {ex.id === 'rf3-batch' && (
                        <Badge variant="outline" className="gap-1">
                          <Layers className="h-3 w-3" /> batch
                        </Badge>
                      )}
                    </div>
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">
                      {ex.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Input editor */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label="Input spec help"
                          className="section-title-info-14e focus-ring-14e rounded-sm"
                        >
                          <FileJson className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="tooltip-content-14e">
                        The JSON payload (object or array) or path to a .cif file passed to
                        <code className="font-mono"> rf3 fold inputs=…</code>. Validate JSON payloads
                        before running to catch schema errors.
                      </TooltipContent>
                    </Tooltip>
                    Input spec
                    {activeExample && !cifMode && (
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        · {activeExample.name}
                      </span>
                    )}
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-[11px]">
                    {cifMode ? (
                      <>
                        Path to a <code className="font-mono">.cif</code> file passed to{' '}
                        <code className="font-mono">rf3 fold inputs=…</code>
                      </>
                    ) : (
                      <>
                        JSON payload (object or array) passed to{' '}
                        <code className="font-mono">rf3 fold inputs=…</code>
                      </>
                    )}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  {!cifMode && <ValidationBadge status={validation.status} />}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="flex items-center gap-2">
                        <Switch
                          id="rf3-cif-mode"
                          checked={cifMode}
                          onCheckedChange={setCifMode}
                          aria-label="Toggle CIF path input mode"
                        />
                        <Label
                          htmlFor="rf3-cif-mode"
                          className="cursor-pointer text-[11px] text-muted-foreground"
                        >
                          Input is a CIF path
                        </Label>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      RF3 also accepts inputs=path/to/file.cif directly. Toggle to switch editors.
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {cifMode ? (
                <div className="space-y-1.5">
                  <Label htmlFor="rf3-cif-path" className="sr-only">
                    CIF file path
                  </Label>
                  <Input
                    id="rf3-cif-path"
                    value={cifPath}
                    onChange={(e) => setCifPath(e.target.value)}
                    placeholder="/path/to/structure.cif"
                    className="font-mono text-xs"
                    aria-label="CIF file path"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    The CIF may include{' '}
                    <code className="code-chip-21r font-mono">_msa_paths_by_chain_id.&lt;chain&gt;</code>{' '}
                    headers to attach MSAs.
                  </p>
                </div>
              ) : (
                <JsonEditor
                  value={jsonPayload}
                  onChange={(v) => {
                    setJsonPayload(v);
                    if (validation.status !== 'unchecked') {
                      setValidation({ status: 'unchecked' });
                    }
                  }}
                  language="json"
                  minHeight={320}
                  ariaLabel="RF3 input JSON"
                />
              )}

              {validation.status === 'invalid' && validation.error && (
                <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <code className="font-mono break-all">{validation.error}</code>
                </div>
              )}

              <div className="toolbar-21r flex items-center justify-end gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleValidate}
                      disabled={isValidating || cifMode}
                      title={cifMode ? 'Validation is skipped in CIF mode' : undefined}
                      className="focus-ring-14e"
                      aria-label="Validate input payload"
                    >
                      {isValidating ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      )}
                      {isValidating ? 'Validating…' : 'Validate'}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Parse the JSON payload to catch schema errors before submitting. Skipped in CIF mode.
                  </TooltipContent>
                </Tooltip>
              </div>
            </CardContent>
          </Card>

          {/* MSA helper card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Dna className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                MSA helper
              </CardTitle>
              <CardDescription className="mt-0.5 text-[11px]">
                Optional — inject an MSA path into the first component of a single-object payload.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Alert className="border-cyan-500/30 bg-cyan-500/5">
                <Info className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                <AlertTitle className="text-xs">MSA support in RF3</AlertTitle>
                <AlertDescription className="text-[11px] leading-relaxed text-muted-foreground">
                  RF3 accepts <code className="font-mono">.a3m</code> (recommended) and{' '}
                  <code className="font-mono">.fasta</code> MSAs via the{' '}
                  <code className="font-mono">msa_path</code> field on a component. Pre-paired
                  MSAs and on-the-fly MSA computation are not yet supported.
                </AlertDescription>
              </Alert>
              <div className="space-y-1.5">
                <Label htmlFor="rf3-msa-path" className="text-xs">
                  MSA path (optional)
                </Label>
                <Input
                  id="rf3-msa-path"
                  value={msaPath}
                  onChange={(e) => handleMsaPathChange(e.target.value)}
                  placeholder="/path/to/msa.a3m"
                  className="font-mono text-xs"
                  disabled={cifMode}
                />
                {msaNote && (
                  <p className="flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    {msaNote}
                  </p>
                )}
                {!msaNote && msaPath.trim() && !cifMode && (
                  <p className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3 w-3" /> Injected into components[0].msa_path
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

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
                      <Settings2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Hydra-style <code className="font-mono">key=value</code> overrides appended to the
                    <code className="font-mono"> rf3 fold</code> CLI call. <code className="font-mono">ckpt_path</code> is
                    set automatically from the variant selected above.
                  </TooltipContent>
                </Tooltip>
                Hydra CLI overrides
              </CardTitle>
              <CardDescription className="mt-0.5 text-[11px]">
                Toggle common overrides or free-edit one{' '}
                <code className="font-mono">key=value</code> per line. RF3 uses Hydra-style{' '}
                <code className="font-mono">key=value</code> (not <code className="font-mono">--flag</code>).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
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
                              ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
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

              {/* Early-stopping slider (enabled only when the chip is active) */}
              <div
                className={cn(
                  'rounded-md border p-3 transition-colors',
                  earlyStoppingActive
                    ? 'border-cyan-500/30 bg-cyan-500/5'
                    : 'border-border bg-muted/20 opacity-60',
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Label
                    htmlFor="rf3-early-stop"
                    className="flex items-center gap-1.5 text-xs font-medium"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                    early_stopping_plddt_threshold
                  </Label>
                  <span className="font-mono text-xs tabular-nums">
                    {earlyStoppingValue.toFixed(1)}
                  </span>
                </div>
                <Slider
                  id="rf3-early-stop"
                  min={0}
                  max={100}
                  step={1}
                  value={[earlyStoppingValue]}
                  onValueChange={(vals) => handleEarlyStoppingSlider(vals[0])}
                  disabled={!earlyStoppingActive}
                  aria-label="Early stopping pLDDT threshold"
                />
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {earlyStoppingActive
                    ? 'Active — samples below this pLDDT are aborted early to save compute.'
                    : 'Toggle the early_stopping_plddt_threshold chip above to enable.'}
                </p>
              </div>

              <div>
                <Label htmlFor="rf3-overrides" className="sr-only">
                  Hydra overrides (one key=value per line)
                </Label>
                <Textarea
                  id="rf3-overrides"
                  value={overrides}
                  onChange={(e) => setOverrides(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  className="font-mono text-xs"
                  placeholder="num_seeds=1, num_samples=1, early_stopping_plddt_threshold=70.0…"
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
          <Card className="card-glow-16e border-cyan-500/30">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Launch job help"
                      className="section-title-info-14e focus-ring-14e rounded-sm"
                    >
                      <Play className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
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
                Submit to the Foundry runner — you&apos;ll be taken to the Jobs view to watch progress.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="input-focus-glow-16e space-y-1.5 rounded-md border border-transparent">
                  <Label htmlFor="rf3-title" className="text-xs">
                    Job title
                  </Label>
                  <Input
                    id="rf3-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="RF3 — 5VHT (single chain, no MSA)"
                    className="focus-ring-14e"
                  />
                </div>
                <div className="input-focus-glow-16e space-y-1.5 rounded-md border border-transparent">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="rf3-outdir" className="text-xs">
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
                    id="rf3-outdir"
                    value={outDir}
                    onChange={(e) => setOutDir(e.target.value)}
                    placeholder="logs/rf3/2024-01-01-12-00-00"
                    className="font-mono text-xs focus-ring-14e"
                  />
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleRun}
                    disabled={!canRun}
                    className="btn-press-16e w-full bg-cyan-600 text-white hover:bg-cyan-700 focus-ring-14e"
                    size="lg"
                    aria-label="Run RF3 fold job"
                  >
                    {createAndRun.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                    )}
                    {createAndRun.isPending ? 'Starting…' : 'Run RF3 fold'}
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
          <TipsCard />
          <PresetsCard
            currentPayload={effectivePayload}
            onLoadPreset={(p) => {
              setCifMode(false);
              setJsonPayload(p.payload);
              setActiveExampleId('');
              setMsaPath('');
              setMsaNote(null);
              setValidation({ status: 'unchecked' });
              toast.success(`Loaded preset: ${p.name}`);
            }}
          />
        </div>
      </div>

      {/* Recent RF3 jobs mini-list */}
      <RecentRf3JobsCard />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ValidationBadge({
  status,
}: {
  status: 'unchecked' | 'valid' | 'invalid';
}) {
  if (status === 'valid') {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      >
        <Check className="h-3 w-3" /> Valid
      </Badge>
    );
  }
  if (status === 'invalid') {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-destructive/30 bg-destructive/10 text-destructive"
      >
        <AlertTriangle className="h-3 w-3" /> Invalid
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1">
      <Info className="h-3 w-3" /> Unchecked
    </Badge>
  );
}

function TipsCard() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Info className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          Tips &amp; syntax
        </CardTitle>
        <CardDescription className="mt-0.5 text-[11px]">
          RF3 input-spec cheatsheet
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
  currentPayload,
  onLoadPreset,
}: {
  currentPayload: string;
  onLoadPreset: (p: Preset) => void;
}) {
  const qc = useQueryClient();
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');

  const presetsQ = useQuery({
    queryKey: ['presets', 'rf3'],
    queryFn: () => presetsApi.list('rf3'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      presetsApi.create({
        name: name.trim(),
        modelType: 'rf3',
        description: description.trim() || undefined,
        payload: currentPayload,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets', 'rf3'] });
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
      qc.invalidateQueries({ queryKey: ['presets', 'rf3'] });
      toast.success('Preset removed');
    },
    onError: (e: Error) => toast.error(`Remove failed: ${e.message}`),
  });

  const presets = presetsQ.data ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Save className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Recent presets
            </CardTitle>
            <CardDescription className="mt-0.5 text-[11px]">
              Saved RF3 input specs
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
              Save the current payload to reuse it later.
            </p>
          </div>
        ) : (
          <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {presets.map((p) => (
              <li
                key={p.id}
                className="group rounded-md border bg-card p-2.5 transition-colors hover:border-cyan-500/40"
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
              Save the current RF3 payload as a reusable preset.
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
                placeholder="e.g. 3EN2 with MSA, v2"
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

function RecentRf3JobsCard() {
  const jobsQ = useJobs();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const allJobs = jobsQ.data ?? [];
  // Most recent first; keep only rf3 jobs; cap at 3.
  const recent = [...allJobs]
    .filter((j) => j.modelType === 'rf3')
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0))
    .slice(0, 3);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Recent RF3 jobs
            </CardTitle>
            <CardDescription className="mt-0.5 text-[11px]">
              The 3 most recently created RF3 jobs — click to jump to the Jobs view.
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
            <p className="text-xs text-muted-foreground">No RF3 jobs yet.</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Compose a payload above and hit Run to start your first fold.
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
