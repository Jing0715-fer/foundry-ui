'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  Atom,
  Check,
  Dna,
  ExternalLink,
  FileJson,
  FileText,
  Info,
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
import { RFD3_EXAMPLES, getModel } from '@/lib/foundry-data';
import { presetsApi, validateApi } from '@/lib/api';
import { useCreateAndRunJob } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { ModelType, Preset } from '@/lib/types';
import { JsonEditor } from '@/components/json-editor';
import { CategoryBadge, ModelTypeBadge, SectionTitle } from '@/components/shared/ui';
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
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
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

interface OverrideChip {
  key: string;
  value: string;
  label: string;
  description: string;
}

const OVERRIDE_CHIPS: OverrideChip[] = [
  {
    key: 'num_designs',
    value: '8',
    label: 'num_designs=8',
    description: 'Number of designs to generate per input spec.',
  },
  {
    key: 'num_timesteps',
    value: '200',
    label: 'num_timesteps=200',
    description: 'Number of diffusion timesteps. Higher = more refined but slower.',
  },
  {
    key: 'n_recycle',
    value: '3',
    label: 'n_recycle=3',
    description: 'Number of recycle iterations through the SE(3) module.',
  },
  {
    key: 'dump_trajectories',
    value: 'True',
    label: 'dump_trajectories=True',
    description: 'Save intermediate trajectory frames (great for animations).',
  },
  {
    key: 'prevalidate_inputs',
    value: 'True',
    label: 'prevalidate_inputs=True',
    description: 'Validate the JSON input before running the model.',
  },
  {
    key: 'skip_existing',
    value: 'False',
    label: 'skip_existing=False',
    description: 'If True, skip designs whose output already exists. Set False to always re-run.',
  },
];

const TIPS: { title: string; body: string }[] = [
  {
    title: 'Contig syntax',
    body:
      'Use "A1-100/0 B1-10" to design a 100-residue binder (chain A) against residues 1–10 of chain B. "/0" marks a chain break; "10-30" allows a variable linker.',
  },
  {
    title: 'Inpainting',
    body:
      'Provide an "inpaint" list of residue indices to fix their structure during diffusion. Use this to scaffold motifs, active sites, or interface hotspots.',
  },
  {
    title: 'Symmetry',
    body:
      'Add a "symmetry" object with "kind" (cyclic, dihedral, cyclic_and_reflect) and "order" to design symmetric assemblies. The contig describes one asymmetric unit.',
  },
  {
    title: 'Small molecules',
    body:
      'Include "[SMALL_MOLECULE:1]" in the contig and define the ligand under "small_molecules" to design binders around a ligand.',
  },
  {
    title: 'Nucleic acids (RFD3NA)',
    body:
      'Define DNA/RNA chains under "components" with chain_id and length. RFD3NA jointly designs the protein–NA interface.',
  },
  {
    title: 'Defaults vs CLI',
    body:
      'The "defaults" object in JSON sets num_designs, num_timesteps and n_recycle. Hydra CLI overrides (left) take precedence over the JSON defaults.',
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

function timestampStr(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-` +
    `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
  );
}

function defaultOutDir(model: ModelType): string {
  const dir = model === 'rfd3' ? 'logs/rfd3' : 'logs/rfd3na';
  return `${dir}/${timestampStr()}`;
}

function defaultTitle(model: ModelType, exampleName?: string): string {
  const name = model === 'rfd3' ? 'RFD3' : 'RFD3NA';
  return exampleName ? `${name} — ${exampleName}` : `${name} design — ${timestampStr()}`;
}

function parseOverrides(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function Rfd3Designer() {
  const [modelType, setModelType] = React.useState<ModelType>('rfd3');
  const [activeExampleId, setActiveExampleId] = React.useState<string>(RFD3_EXAMPLES[0].id);
  const [payload, setPayload] = React.useState<string>(RFD3_EXAMPLES[0].payload);
  const [overrides, setOverrides] = React.useState<string>(
    'dump_trajectories=True\nprevalidate_inputs=True',
  );
  // Start empty to avoid SSR/client hydration mismatch (new Date() differs).
  const [outDir, setOutDir] = React.useState<string>('');
  const [title, setTitle] = React.useState<string>('');
  const [validation, setValidation] = React.useState<{
    status: 'unchecked' | 'valid' | 'invalid';
    error?: string;
  }>({ status: 'unchecked' });
  const [isValidating, setIsValidating] = React.useState(false);

  // Populate timestamp-based defaults only on the client (initial mount).
  React.useEffect(() => {
    const ex = RFD3_EXAMPLES.find((e) => e.id === activeExampleId);
    setOutDir(defaultOutDir(modelType));
    setTitle(defaultTitle(modelType, ex?.name));
  }, []);

  // Consume a pending template (set by the Templates gallery / command palette).
  // Subscribes to pendingTemplate so it fires both on a fresh mount AND when
  // the user is already on the rfd3 designer and selects another rfd3/rfd3na
  // template from the command palette (which doesn't trigger a remount).
  const pendingTemplate = useAppStore((s) => s.pendingTemplate);
  React.useEffect(() => {
    if (!pendingTemplate) return;
    const mt = pendingTemplate.modelType as ModelType;
    if (mt !== 'rfd3' && mt !== 'rfd3na') return;
    setModelType(mt);
    setPayload(pendingTemplate.inputPayload);
    setOverrides(pendingTemplate.cliArgs);
    setActiveExampleId('');
    setTitle(pendingTemplate.title);
    setOutDir(defaultOutDir(mt));
    setValidation({ status: 'unchecked' });
    useAppStore.getState().setPendingTemplate(null);
    toast.success('Template loaded into RFD3 designer', {
      description: pendingTemplate.title,
    });
  }, [pendingTemplate]);

  const createAndRun = useCreateAndRunJob();

  const activeExample = RFD3_EXAMPLES.find((e) => e.id === activeExampleId);
  // Round 25-main — expose the active model's metadata (tagline + paperUrl)
  // for the new gradient hero card header.
  const model = getModel(modelType);

  function loadExample(id: string) {
    const ex = RFD3_EXAMPLES.find((e) => e.id === id);
    if (!ex) return;
    setActiveExampleId(id);
    setPayload(ex.payload);
    setValidation({ status: 'unchecked' });
    setOutDir(defaultOutDir(modelType));
    setTitle(defaultTitle(modelType, ex.name));
  }

  function resetToExample() {
    if (!activeExample) return;
    setPayload(activeExample.payload);
    setValidation({ status: 'unchecked' });
    toast.info('Reverted to example payload', { description: activeExample.name });
  }

  function handleModelChange(v: string) {
    const next = v as ModelType;
    setModelType(next);
    setValidation({ status: 'unchecked' });
    const ex = RFD3_EXAMPLES.find((e) => e.id === activeExampleId);
    setOutDir(defaultOutDir(next));
    setTitle(defaultTitle(next, ex?.name));
  }

  function useDefaultOut() {
    setOutDir(defaultOutDir(modelType));
    toast.success('Output directory reset to default');
  }

  async function handleValidate() {
    setIsValidating(true);
    try {
      const res = await validateApi.validate(payload, modelType);
      if (res.ok) {
        setValidation({ status: 'valid' });
        toast.success('Input is valid', {
          description: `${modelType.toUpperCase()} JSON parsed cleanly.`,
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

  function handleRun() {
    if (!title.trim()) {
      toast.error('Job title is required');
      return;
    }
    if (!outDir.trim()) {
      toast.error('Output directory is required');
      return;
    }
    if (!payload.trim()) {
      toast.error('Input payload is empty');
      return;
    }
    const cliArgs = parseOverrides(overrides).join(' ');
    createAndRun.mutate({
      modelType,
      title: title.trim(),
      inputPayload: payload,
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

  const overridesList = parseOverrides(overrides);
  const cliPreview =
    `rfd3 design out_dir=${outDir || '<out_dir>'} inputs=rfd3_input.json` +
    (overridesList.length ? ` ${overridesList.join(' ')}` : '');

  const canRun =
    title.trim() !== '' &&
    outDir.trim() !== '' &&
    payload.trim() !== '' &&
    !createAndRun.isPending;

  return (
    <div className="space-y-6">
      {/* Header hero card — Round 25-main: upgraded from a plain Card to a
          gradient hero matching the RF3 / MPNN designers so all three model
          pages share the same title-area format. Includes a "Return to
          Overview" button for symmetric navigation. */}
      {/* Round 26-main — `py-0 gap-0` overrides Card default `py-6 gap-6` so
          the inner content fills the full gradient height with no bare
          strips. Dropped `view-hero-21r` (its border-bottom was the "white
          border" shorter than the gradient frame). */}
      {/* Round 26-r — slow drifting radial highlight for a "live" feel. */}
      <Card className="relative overflow-hidden border-none bg-gradient-to-br from-emerald-500/95 via-emerald-600 to-emerald-700 py-0 gap-0 text-white shadow-lg">
        <div className="hero-shimmer-26r" aria-hidden />
        <div className="relative">
          <div className="relative flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                  {modelType === 'rfd3na' ? (
                    <Dna className="h-5 w-5" />
                  ) : (
                    <Atom className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                      RFdiffusion3 (RFD3)
                    </h2>
                    <ModelTypeBadge modelType={modelType} />
                  </div>
                  <p className="mt-0.5 max-w-2xl text-xs text-white/85 sm:text-sm">
                    {model?.tagline}. Compose a{' '}
                    <code className="font-mono text-white/90">rfd3 design</code> job with
                    contigs, inpaint residues, and overrides — mirrors the Foundry CLI.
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
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={resetToExample}
                      disabled={!activeExample}
                      aria-label="Reset input payload to the active example"
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Revert the input payload to the active example spec.
                  </TooltipContent>
                </Tooltip>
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

            <Tabs value={modelType} onValueChange={handleModelChange}>
              <TabsList className="bg-white/10 text-white/90 backdrop-blur">
                <TabsTrigger
                  value="rfd3"
                  className="data-[state=active]:bg-white data-[state=active]:text-emerald-900"
                >
                  <Atom className="h-3.5 w-3.5" /> RFD3
                </TabsTrigger>
                <TabsTrigger
                  value="rfd3na"
                  className="data-[state=active]:bg-white data-[state=active]:text-emerald-900"
                >
                  <Dna className="h-3.5 w-3.5" /> RFD3NA
                </TabsTrigger>
              </TabsList>
              <TabsContent value="rfd3" className="mt-3">
                <ModelBlurb modelType="rfd3" />
              </TabsContent>
              <TabsContent value="rfd3na" className="mt-3">
                <ModelBlurb modelType="rfd3na" />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </Card>

      {/* Round 26-main — inline "Recent RFD3 jobs" panel (covers both rfd3
          and rfd3na model types). */}
      <RecentModelJobs modelTypes={['rfd3', 'rfd3na']} modelLabel="RFD3" />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column: editor + overrides + run */}
        <div className="space-y-6">
          {/* Example gallery */}
          <div>
            <SectionTitle
              title="Example gallery"
              subtitle="Load a starter input spec — then tweak contigs, inpaint residues, and overrides."
              right={
                <SmartTooltip
                  content="Click any chip to load its starter payload. Active example is highlighted with a primary border."
                  contentClassName="tooltip-content-14e"
                >
                  <button
                    type="button"
                    aria-label="Example gallery help"
                    className="section-title-info-14e focus-ring-14e rounded-sm"
                  >
                    <Info className="h-3.5 w-3.5" />
                  </button>
                </SmartTooltip>
              }
            />
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
              {RFD3_EXAMPLES.map((ex) => {
                const active = ex.id === activeExampleId;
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
                        ? 'border-primary ring-1 ring-primary/40 shadow-sm'
                        : 'border-border',
                    )}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className={cn('text-sm font-medium', active && 'text-primary')}>
                        {ex.name}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    </div>
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={ex.category} />
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {ex.contigHint}
                      </Badge>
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
                    <SmartTooltip
                      content={
                        <>
                          The JSON payload passed to{' '}
                          <code className="font-mono">rfd3 design inputs=…</code>.
                          Validate it before running to catch schema errors early.
                        </>
                      }
                      contentClassName="tooltip-content-14e"
                    >
                      <button
                        type="button"
                        aria-label="Input spec help"
                        className="section-title-info-14e focus-ring-14e rounded-sm"
                      >
                        <FileJson className="h-4 w-4 text-primary" />
                      </button>
                    </SmartTooltip>
                    Input spec
                    {activeExample && (
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        · {activeExample.name}
                      </span>
                    )}
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-[11px]">
                    JSON payload passed to <code className="code-chip-21r font-mono">rfd3 design inputs=…</code>
                  </CardDescription>
                </div>
                <ValidationBadge status={validation.status} />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <JsonEditor
                value={payload}
                onChange={(v) => {
                  setPayload(v);
                  if (validation.status !== 'unchecked') {
                    setValidation({ status: 'unchecked' });
                  }
                }}
                language="json"
                minHeight={360}
                ariaLabel="RFD3 input JSON"
              />
              {validation.status === 'invalid' && validation.error && (
                <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <code className="font-mono break-all">{validation.error}</code>
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleValidate}
                      disabled={isValidating}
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
                    Parse the JSON payload to catch schema errors before submitting.
                  </TooltipContent>
                </Tooltip>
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
                      <Settings2 className="h-4 w-4 text-primary" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="tooltip-content-14e">
                    Hydra-style <code className="font-mono">key=value</code> overrides appended to the
                    <code className="font-mono"> rfd3 design</code> CLI call. Click chips to toggle common
                    overrides or free-edit the textarea below.
                  </TooltipContent>
                </Tooltip>
                Hydra CLI overrides
              </CardTitle>
              <CardDescription className="mt-0.5 text-[11px]">
                Toggle common overrides or free-edit one{' '}
                <code className="font-mono">key=value</code> per line.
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
                              ? 'border-primary bg-primary/10 text-primary'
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
                <Label htmlFor="rfd3-overrides" className="sr-only">
                  Hydra overrides (one key=value per line)
                </Label>
                <Textarea
                  id="rfd3-overrides"
                  value={overrides}
                  onChange={(e) => setOverrides(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  className="font-mono text-xs"
                  placeholder="num_designs=8, num_timesteps=200, n_recycle=3…"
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
          <Card className="card-hover-21r card-glow-16e border-primary/30">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Launch job help"
                      className="section-title-info-14e focus-ring-14e rounded-sm"
                    >
                      <Play className="h-4 w-4 text-primary" />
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
                  <Label htmlFor="rfd3-title" className="text-xs">
                    Job title
                  </Label>
                  <Input
                    id="rfd3-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="RFD3 — Protein binder design"
                    className="focus-ring-14e"
                  />
                </div>
                <div className="input-focus-glow-16e space-y-1.5 rounded-md border border-transparent">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="rfd3-outdir" className="text-xs">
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
                    id="rfd3-outdir"
                    value={outDir}
                    onChange={(e) => setOutDir(e.target.value)}
                    placeholder="logs/rfd3/2024-01-01-12-00-00"
                    className="font-mono text-xs focus-ring-14e"
                  />
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={handleRun}
                    disabled={!canRun}
                    className="btn-press-16e w-full focus-ring-14e"
                    size="lg"
                    aria-label="Run RFD3 design job"
                  >
                    {createAndRun.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Play className="mr-2 h-4 w-4" aria-hidden />
                    )}
                    {createAndRun.isPending
                      ? 'Starting…'
                      : `Run ${modelType === 'rfd3' ? 'RFD3' : 'RFD3NA'} design`}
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
            modelType={modelType}
            currentPayload={payload}
            onLoadPreset={(p) => {
              setPayload(p.payload);
              setActiveExampleId('');
              setValidation({ status: 'unchecked' });
              toast.success(`Loaded preset: ${p.name}`);
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ModelBlurb({ modelType }: { modelType: ModelType }) {
  const m = getModel(modelType);
  if (!m) return null;
  const Icon = modelType === 'rfd3' ? Atom : Dna;
  return (
    <div className="flex flex-col gap-3 rounded-md border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{m.name}</span>
            <CategoryBadge category={m.category} />
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{m.tagline}</p>
        </div>
      </div>
      <a
        href={m.paperUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
      >
        Paper <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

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
          <Info className="h-4 w-4 text-primary" />
          Tips &amp; syntax
        </CardTitle>
        <CardDescription className="mt-0.5 text-[11px]">
          RFD3 input-spec cheatsheet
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
              Saved {modelType === 'rfd3' ? 'RFD3' : 'RFD3NA'} input specs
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
              Save the current{' '}
              {modelType === 'rfd3' ? 'RFD3' : 'RFD3NA'} payload as a reusable preset.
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
                placeholder="e.g. C3-symmetric binder v2"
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
