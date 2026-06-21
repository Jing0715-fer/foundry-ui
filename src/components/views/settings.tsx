'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Check,
  Cpu,
  FileCog,
  FolderTree,
  Home,
  Info,
  LayoutGrid,
  Palette,
  PanelLeft,
  Pipette,
  RotateCcw,
  Save,
  Sparkles,
  Terminal,
  Type,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { SectionTitle, Stat } from '@/components/shared/ui';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  applyPreferencesToDOM,
  type AccentColor,
  type DefaultModel,
  type Density,
  type FontSize,
  type LandingView,
  type UserPreferences,
} from '@/lib/preferences';
import {
  usePreferences,
  useResetPreferences,
  useUpdatePreferences,
} from '@/hooks/use-preferences';
import { PreferencesExportImport } from '@/components/preferences-export-import';

export function SettingsView() {
  const { checkpointDir, setCheckpointDir } = useAppStore();
  const [dir, setDir] = React.useState(checkpointDir);
  const [envVars, setEnvVars] = React.useState({
    FOUNDRY_CHECKPOINT_DIRS: '~/.foundry/checkpoints',
    HBPLUS_PATH: '/usr/local/bin/hbplus',
    PDB_MIRROR: '/data/pdb',
    CCD_PATH: '/data/ccd',
  });
  const [useGpu, setUseGpu] = React.useState(true);
  const [dumpTraj, setDumpTraj] = React.useState(false);
  const [earlyStop, setEarlyStop] = React.useState(true);

  return (
    <div className="space-y-6">
      <PreferencesSection />
      <hr className="section-rule-20r" aria-hidden />
      <PreferencesExportImport />
      <hr className="divider-dots-19r" aria-hidden />
      <div className="stat-grid-22r grid gap-3 sm:grid-cols-3">
        <Stat label="Checkpoint dir" value={<span className="font-mono text-xs">{dir}</span>} icon={FolderTree} className="stat-card-23r" />
        <Stat label="Env vars" value={Object.keys(envVars).length} icon={FileCog} className="stat-card-23r" />
        <Stat label="Device" value={useGpu ? 'CUDA' : 'CPU'} icon={Terminal} className="stat-card-23r" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Checkpoint directory</CardTitle>
          <CardDescription>
            Where Foundry looks for downloaded weights. Mirrors <code className="font-mono">--checkpoint-dir</code> and{' '}
            <code className="font-mono">$FOUNDRY_CHECKPOINT_DIRS</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="focus-ring-21r focus-ring-bright-23r input-focus-glow-16e flex gap-2 rounded-md border border-transparent">
            <Input value={dir} onChange={(e) => setDir(e.target.value)} className="font-mono text-sm" />
            <Button
              onClick={() => {
                setCheckpointDir(dir);
                toast.success('Checkpoint directory updated', { description: dir });
              }}
              className="btn-press-16e"
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {['~/.foundry/checkpoints', '/data/ckpts', '/mnt/gpu/foundry'].map((p) => (
              <Button
                key={p}
                variant="outline"
                size="sm"
                className="btn-press-16e h-7 font-mono text-[11px]"
                onClick={() => setDir(p)}
              >
                {p}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Environment variables</CardTitle>
          <CardDescription>These map to <code className="font-mono">foundry/.env</code> in the CLI.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {Object.entries(envVars).map(([k, v]) => (
            <div key={k} className="focus-ring-21r focus-ring-bright-23r input-focus-glow-16e grid items-center gap-2 rounded-md border border-transparent sm:grid-cols-[260px_1fr]">
              <Label className="font-mono text-xs">{k}</Label>
              <Input
                value={v}
                onChange={(e) => setEnvVars((s) => ({ ...s, [k]: e.target.value }))}
                className="font-mono text-xs"
              />
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="btn-press-16e"
            onClick={() => toast.success('Environment saved (simulated)')}
          >
            <Check className="mr-1.5 h-3.5 w-3.5" /> Save env
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Inference defaults</CardTitle>
          <CardDescription>Applied to new jobs unless overridden in the designer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            label="Use GPU (CUDA)"
            description="Off falls back to CPU. Apple Silicon uses MPS automatically."
            checked={useGpu}
            onChange={setUseGpu}
          />
          <ToggleRow
            label="Dump trajectories (RFD3)"
            description="Save trajectory structures for debugging & GIFs. Large files."
            checked={dumpTraj}
            onChange={setDumpTraj}
          />
          <ToggleRow
            label="RF3 early stopping"
            description="Stop early if pLDDT below threshold to save compute."
            checked={earlyStop}
            onChange={setEarlyStop}
          />
        </CardContent>
      </Card>

      <Card className="border-dashed bg-muted/30">
        <CardContent className="p-4 text-xs text-muted-foreground">
          <Badge variant="outline" className="mb-2">Simulation notice</Badge>
          <p>
            This UI mirrors the Foundry CLI surface but executes jobs in a simulated runtime. Wire these settings to a
            real Foundry installation by replacing the API handlers in <code className="font-mono">/api/jobs/[id]/run</code>{' '}
            with <code className="font-mono">child_process.execFile('rfd3', [...])</code> (or the relevant model CLI).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/* ============================================================
   Task 14-d — Preferences section
   ============================================================ */

const ACCENT_KEYS: AccentColor[] = ['emerald', 'teal', 'rose', 'amber', 'violet', 'orange', 'cyan'];

const LANDING_VIEW_OPTIONS: { value: LandingView; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'jobs', label: 'Jobs' },
  { value: 'analytics', label: 'Analytics' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'compare', label: 'Compare Jobs' },
  { value: 'pipeline', label: 'Pipeline Builder' },
  { value: 'lineage', label: 'Lineage' },
  { value: 'models', label: 'Checkpoints' },
  { value: 'rfd3', label: 'RFD3 Designer' },
  { value: 'rf3', label: 'RF3 Folder' },
  { value: 'mpnn', label: 'MPNN Designer' },
  { value: 'docs', label: 'Docs & Examples' },
  { value: 'settings', label: 'Settings' },
];

const DEFAULT_MODEL_OPTIONS: { value: DefaultModel; label: string }[] = [
  { value: 'rfd3', label: 'RFD3' },
  { value: 'rf3', label: 'RF3' },
  { value: 'protein_mpnn', label: 'ProteinMPNN' },
  { value: 'ligand_mpnn', label: 'LigandMPNN' },
  { value: 'soluble_mpnn', label: 'SolubleMPNN' },
];

function PreferencesSection() {
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const reset = useResetPreferences();
  const [resetOpen, setResetOpen] = React.useState(false);

  return (
    <Card className="card-glow-16e hover-lift-card-19r animate-fade-in-up overflow-hidden">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="gradient-text-16e text-base">Preferences</CardTitle>
              <CardDescription>
                Customize the UI to your liking. Changes are saved automatically.
              </CardDescription>
            </div>
          </div>
          <LivePreviewBadge />
        </div>
      </CardHeader>
      <CardContent>
        <div className="stagger-children divide-y">
          {/* Accent color picker */}
          <PrefRow
            icon={Palette}
            label="Accent color"
            description="Overrides the primary color across buttons, links, badges and active states."
          >
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_KEYS.map((c) => {
                const preset = ACCENT_PRESETS[c];
                const selected = prefs.accent === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => update({ accent: c, customAccent: undefined })}
                    className={cn(
                      'focus-ring-soft-24r relative h-8 w-8 rounded-full border-2 border-white shadow-sm transition-transform hover:scale-110 focus-visible:outline-none dark:border-card',
                      selected && 'ring-2 ring-offset-2 ring-primary',
                      prefs.customAccent && 'opacity-50 hover:opacity-100',
                    )}
                    style={{ backgroundColor: preset.swatch }}
                    aria-label={preset.label}
                    aria-pressed={selected}
                    title={preset.label}
                  >
                    {selected && <Check className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow-sm" />}
                  </button>
                );
              })}
              {prefs.customAccent && (
                <Badge
                  variant="secondary"
                  className="ml-1 gap-1 border-primary/30 bg-primary/10 text-primary"
                  title="A custom color is overriding the preset selection above."
                >
                  <Pipette className="h-3 w-3" /> Custom
                </Badge>
              )}
              <button
                type="button"
                onClick={() => update({ accent: DEFAULT_PREFERENCES.accent, customAccent: undefined })}
                className="focus-ring-soft-24r ml-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                Reset to default
              </button>
            </div>
          </PrefRow>

          {/* Custom accent color (Task 16-d) */}
          <PrefRow
            icon={Pipette}
            label="Custom color"
            description="Define your own accent color. Live preview updates instantly; click Apply to persist."
          >
            <CustomColorControls prefs={prefs} update={update} />
          </PrefRow>

          {/* Density toggle */}
          <PrefRow
            icon={LayoutGrid}
            label="Density"
            description="Compact shrinks card paddings, gaps and body text for power-users."
          >
            <ToggleGroup
              type="single"
              value={prefs.density}
              onValueChange={(v) => {
                if (v === 'compact' || v === 'comfortable') update({ density: v as Density });
              }}
            >
              <ToggleGroupItem value="compact" aria-label="Compact density">
                Compact
              </ToggleGroupItem>
              <ToggleGroupItem value="comfortable" aria-label="Comfortable density">
                Comfortable
              </ToggleGroupItem>
            </ToggleGroup>
          </PrefRow>

          {/* Animations toggle */}
          <PrefRow
            icon={Sparkles}
            label="Animations"
            description="Disable to turn off transitions and animations across the entire app."
          >
            <Switch
              checked={prefs.animationsEnabled}
              onCheckedChange={(v) => update({ animationsEnabled: v })}
              aria-label="Toggle animations"
              className="toggle-switch-20r"
            />
          </PrefRow>

          {/* Landing view select */}
          <PrefRow
            icon={Home}
            label="Default landing view"
            description="Which view to show the first time the app loads in this browser."
          >
            <Select
              value={prefs.landingView}
              onValueChange={(v) => update({ landingView: v as LandingView })}
            >
              <SelectTrigger className="w-48" aria-label="Default landing view">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANDING_VIEW_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PrefRow>

          {/* Default model select */}
          <PrefRow
            icon={Cpu}
            label="Default model"
            description="Pre-selected when launching a new job from the overview or command palette."
          >
            <Select
              value={prefs.defaultModel}
              onValueChange={(v) => update({ defaultModel: v as DefaultModel })}
            >
              <SelectTrigger className="w-48" aria-label="Default model">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEFAULT_MODEL_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PrefRow>

          {/* Sidebar default open toggle */}
          <PrefRow
            icon={PanelLeft}
            label="Sidebar default open"
            description="Auto-open the sidebar on large screens when the app first loads."
          >
            <Switch
              checked={prefs.sidebarDefaultOpen}
              onCheckedChange={(v) => update({ sidebarDefaultOpen: v })}
              aria-label="Sidebar default open"
            />
          </PrefRow>

          {/* Show tooltips toggle */}
          <PrefRow
            icon={Info}
            label="Show tooltips"
            description="Display helpful tooltips on hover across the app."
          >
            <Switch
              checked={prefs.showTooltips}
              onCheckedChange={(v) => update({ showTooltips: v })}
              aria-label="Show tooltips"
            />
          </PrefRow>

          {/* Font size select */}
          <PrefRow
            icon={Type}
            label="Font size"
            description="Base font size for body text. Affects all views."
          >
            <Select
              value={prefs.fontSize}
              onValueChange={(v) => update({ fontSize: v as FontSize })}
            >
              <SelectTrigger className="w-40" aria-label="Font size">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sm">Small (14px)</SelectItem>
                <SelectItem value="base">Default (16px)</SelectItem>
                <SelectItem value="lg">Large (18px)</SelectItem>
              </SelectContent>
            </Select>
          </PrefRow>

          {/* Confirm destructive actions toggle */}
          <PrefRow
            icon={AlertTriangle}
            label="Confirm destructive actions"
            description="Show a confirmation dialog before delete operations (jobs, presets, pipelines)."
          >
            <Switch
              checked={prefs.confirmDestructive}
              onCheckedChange={(v) => update({ confirmDestructive: v })}
              aria-label="Confirm destructive actions"
            />
          </PrefRow>

          {/* Reset all preferences */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <div className="text-sm font-medium">Reset all preferences</div>
              <div className="text-xs text-muted-foreground">
                Restore every setting above to its default value.
              </div>
            </div>
            <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  className="focus-ring-soft-24r text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset all
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset all preferences?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will restore all preferences to their defaults. Your accent
                    color, density, animations, landing view, and other customizations
                    will be lost. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-600/40"
                    onClick={() => {
                      reset();
                      setResetOpen(false);
                      toast.success('Preferences reset to defaults');
                    }}
                  >
                    Reset
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PrefRow({
  icon: Icon,
  label,
  description,
  children,
}: {
  icon: React.ElementType;
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <div className="text-sm font-medium">{label}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

function LivePreviewBadge() {
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
      </span>
      Changes apply instantly
    </div>
  );
}

/* ============================================================
   Task 16-d — Custom accent color picker
   ============================================================ */

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;

function CustomColorControls({
  prefs,
  update,
}: {
  prefs: UserPreferences;
  update: (patch: Partial<UserPreferences>) => void;
}) {
  const presetSwatch = ACCENT_PRESETS[prefs.accent]?.swatch ?? '#10b981';
  const persistedHex = prefs.customAccent?.primary ?? presetSwatch;
  const [hexInput, setHexInput] = React.useState(persistedHex);

  // Sync local hex input when the persisted accent source changes externally
  // (e.g. user clicks a preset, clicks Reset to preset, or resets all prefs).
  React.useEffect(() => {
    setHexInput(persistedHex);
  }, [persistedHex]);

  const isValidHex = HEX6_RE.test(hexInput.trim());
  const normalizedHex = hexInput.trim().toLowerCase();
  const isApplied =
    prefs.customAccent != null && prefs.customAccent.primary.toLowerCase() === normalizedHex;
  const colorInputValue = isValidHex ? normalizedHex : presetSwatch;

  // Live preview: apply a temp prefs object to the DOM (NOT persisted) so the
  // user sees the effect of their color choice immediately.
  const previewToDOM = React.useCallback(
    (hex: string) => {
      if (!HEX6_RE.test(hex)) return;
      applyPreferencesToDOM({
        ...prefs,
        customAccent: { primary: hex, label: 'Custom' },
      });
    },
    [prefs],
  );

  const handleColorInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setHexInput(v);
    previewToDOM(v);
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setHexInput(raw);
    const trimmed = raw.trim();
    if (HEX6_RE.test(trimmed)) {
      previewToDOM(trimmed);
    }
  };

  const handleApply = () => {
    if (!isValidHex) return;
    update({ customAccent: { primary: normalizedHex, label: 'Custom' } });
    toast.success('Custom accent applied', { description: normalizedHex });
  };

  const handleResetToPreset = () => {
    update({ customAccent: undefined });
    setHexInput(presetSwatch);
    toast.success('Reverted to preset accent', { description: presetSwatch });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* HTML5 color picker */}
      <label
        className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-input bg-background shadow-sm transition-colors hover:border-primary/40 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
        title="Open color picker"
      >
        <input
          type="color"
          value={colorInputValue}
          onChange={handleColorInputChange}
          className="absolute -inset-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] cursor-pointer border-0 bg-transparent p-0"
          aria-label="Open color picker"
        />
      </label>

      {/* Hex text input */}
      <div className="flex items-center gap-1">
        <span className="text-xs text-muted-foreground" aria-hidden>
          HEX
        </span>
        <Input
          value={hexInput}
          onChange={handleHexInputChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleApply();
            }
          }}
          placeholder="#10b981"
          maxLength={7}
          spellCheck={false}
          className={cn(
            'h-8 w-28 font-mono text-xs',
            !isValidHex && hexInput.length > 0 && 'border-rose-400 focus-visible:ring-rose-400/30',
          )}
          aria-label="Custom accent hex code"
          aria-invalid={!isValidHex && hexInput.length > 0}
        />
      </div>

      {/* Live preview swatch (24x24 rounded) */}
      <div
        className="h-6 w-6 rounded-md border border-white/30 shadow-sm ring-1 ring-black/5"
        style={{ backgroundColor: isValidHex ? normalizedHex : presetSwatch }}
        title={`Preview: ${isValidHex ? normalizedHex : presetSwatch}`}
        aria-label={`Preview swatch ${isValidHex ? normalizedHex : presetSwatch}`}
      />

      <div className="mx-1 h-6 w-px bg-border" aria-hidden />

      {/* Apply */}
      <Button
        type="button"
        size="sm"
        className="h-8"
        disabled={!isValidHex || isApplied}
        onClick={handleApply}
      >
        <Check className="mr-1.5 h-3.5 w-3.5" /> Apply custom color
      </Button>

      {/* Reset to preset (only when customAccent is set) */}
      {prefs.customAccent && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8"
          onClick={handleResetToPreset}
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to preset
        </Button>
      )}
    </div>
  );
}
