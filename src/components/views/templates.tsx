'use client';

import * as React from 'react';
import { toast } from 'sonner';
import {
  ArrowRight,
  ArrowUpDown,
  Atom,
  Beaker,
  Boxes,
  Check,
  Clock,
  Copy,
  Dna,
  FlaskConical,
  Info,
  LayoutTemplate,
  Search,
  Sparkles,
  Star,
  StarOff,
  Terminal,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore, type AppView } from '@/lib/store';
import {
  JOB_TEMPLATES,
  type JobTemplate,
  type JobTemplateCategory,
  type JobTemplateDifficulty,
} from '@/lib/foundry-data';
import type { ModelType } from '@/lib/types';
import {
  useAddRecent,
  useFavoriteTemplates,
  useIsFavorite,
  useRecentTemplates,
  useToggleFavorite,
} from '@/hooks/use-template-usage';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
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
import { ModelTypeBadge, EmptyState } from '@/components/shared/ui';

// ---------------------------------------------------------------------------
// Static config
// ---------------------------------------------------------------------------

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  Atom,
  Beaker,
  Boxes,
  Dna,
  Workflow,
  FlaskConical,
};

const MODEL_TYPES: ModelType[] = [
  'rfd3',
  'rfd3na',
  'rf3',
  'protein_mpnn',
  'ligand_mpnn',
  'soluble_mpnn',
];

const MODEL_SHORT_LABEL: Record<ModelType, string> = {
  rfd3: 'RFD3',
  rfd3na: 'RFD3NA',
  rf3: 'RF3',
  protein_mpnn: 'ProteinMPNN',
  ligand_mpnn: 'LigandMPNN',
  soluble_mpnn: 'SolubleMPNN',
};

/** Per-model chart color token (matches the spec). */
const MODEL_CHART_VAR: Record<ModelType, string> = {
  rfd3: 'var(--chart-1)',
  rfd3na: 'var(--chart-3)',
  rf3: 'var(--chart-2)',
  protein_mpnn: 'var(--chart-4)',
  ligand_mpnn: 'var(--chart-5)',
  soluble_mpnn: 'var(--chart-4)',
};

const ALL_CATEGORIES: JobTemplateCategory[] = [
  'binder',
  'enzyme',
  'scaffold',
  'symmetric',
  'folding',
  'inverse-fold',
  'na-design',
  'motif',
  'thermostable',
  'general',
];

const CATEGORY_LABELS: Record<JobTemplateCategory, string> = {
  binder: 'Binder',
  enzyme: 'Enzyme',
  scaffold: 'Scaffold',
  symmetric: 'Symmetric',
  folding: 'Folding',
  'inverse-fold': 'Inverse Fold',
  'na-design': 'NA Design',
  motif: 'Motif',
  thermostable: 'Thermostable',
  general: 'General',
};

const DIFFICULTIES: JobTemplateDifficulty[] = ['beginner', 'intermediate', 'advanced'];

/**
 * Template IDs flagged as "NEW" for the corner ribbon (Task 18-d). The
 * `JobTemplate` type has no `createdAt` field, so we hardcode the most
 * recently-added MPNN variant templates as a stand-in. These are the last
 * two entries in the RFD3/MPNN template list (LigandMPNN + SolubleMPNN
 * specialized use-cases), representing the newest model variants shipped.
 */
const NEW_TEMPLATE_IDS: ReadonlySet<string> = new Set<string>([
  'tpl-ligand-mpnn',
  'tpl-soluble-mpnn',
]);

const DIFFICULTY_META: Record<
  JobTemplateDifficulty,
  { label: string; cls: string; dot: string }
> = {
  beginner: {
    label: 'Beginner',
    cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  intermediate: {
    label: 'Intermediate',
    cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
    dot: 'bg-amber-500',
  },
  advanced: {
    label: 'Advanced',
    cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30',
    dot: 'bg-rose-500',
  },
};

type SortKey = 'name' | 'difficulty' | 'modelType' | 'recent';

const DIFFICULTY_RANK: Record<JobTemplateDifficulty, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

const MODEL_TYPE_RANK: Record<ModelType, number> = {
  rfd3: 0,
  rfd3na: 1,
  rf3: 2,
  protein_mpnn: 3,
  ligand_mpnn: 4,
  soluble_mpnn: 5,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatPayload(jsonStr: string): string {
  try {
    return JSON.stringify(JSON.parse(jsonStr), null, 2);
  } catch {
    return jsonStr;
  }
}

function prettyCliArgs(cliArgs: string): string {
  // Trim comment lines and trailing spaces, preserve order
  return cliArgs
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '' && !l.trim().startsWith('#'))
    .join('\n');
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function TemplatesView() {
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setActiveModel = useAppStore((s) => s.setActiveModel);
  const setPendingTemplate = useAppStore((s) => s.setPendingTemplate);
  const favoritesFilter = useAppStore((s) => s.favoritesFilter);
  const setFavoritesFilter = useAppStore((s) => s.setFavoritesFilter);

  // ---- Favorites + recent (Task 16-b) ------------------------------------
  const favoriteTemplates = useFavoriteTemplates();
  const recentTemplates = useRecentTemplates();
  const isFavorite = useIsFavorite();
  const toggleFavorite = useToggleFavorite();
  const addRecent = useAddRecent();

  // ---- Filter state -------------------------------------------------------
  const [query, setQuery] = React.useState('');
  const [selectedModels, setSelectedModels] = React.useState<Set<ModelType>>(
    new Set(),
  );
  const [selectedCategories, setSelectedCategories] = React.useState<Set<JobTemplateCategory>>(
    new Set(),
  );
  const [selectedDifficulties, setSelectedDifficulties] = React.useState<Set<JobTemplateDifficulty>>(
    new Set(),
  );
  const [sortKey, setSortKey] = React.useState<SortKey>('name');

  // ---- Preview dialog state ----------------------------------------------
  const [previewTemplate, setPreviewTemplate] = React.useState<JobTemplate | null>(null);

  // ---- Derived filtered + sorted list ------------------------------------
  // Task 19-b — index of template id → position in `recentTemplates` (most
  // recent = 0). Pre-built outside the useMemo so the sort comparator can do
  // O(1) lookups. Recomputed whenever the recents array changes.
  const recentIndex = React.useMemo(() => {
    const m = new Map<string, number>();
    recentTemplates.forEach((t, i) => m.set(t.id, i));
    return m;
  }, [recentTemplates]);

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const favoriteIdSet = new Set(favoriteTemplates.map((t) => t.id));
    let list = JOB_TEMPLATES.filter((t) => {
      // Favorites-only filter (Task 16-b)
      if (favoritesFilter && !favoriteIdSet.has(t.id)) return false;
      // Text search across title / description / tags / category
      if (q) {
        const hay = `${t.title} ${t.description} ${t.tags.join(' ')} ${t.category} ${t.modelType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (selectedModels.size > 0 && !selectedModels.has(t.modelType)) return false;
      if (selectedCategories.size > 0 && !selectedCategories.has(t.category)) return false;
      if (selectedDifficulties.size > 0 && !selectedDifficulties.has(t.difficulty)) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortKey === 'name') return a.title.localeCompare(b.title);
      if (sortKey === 'difficulty') {
        const d = DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty];
        return d !== 0 ? d : a.title.localeCompare(b.title);
      }
      if (sortKey === 'recent') {
        // Task 19-b — sort by position in the recentIds array (most recent
        // first). Templates not in recents go to the bottom alphabetically.
        // `recentTemplates` is most-recent-first (index 0 = most recent).
        const ra = recentIndex.get(a.id);
        const rb = recentIndex.get(b.id);
        if (ra === undefined && rb === undefined) {
          return a.title.localeCompare(b.title);
        }
        if (ra === undefined) return 1;
        if (rb === undefined) return -1;
        const d = ra - rb;
        return d !== 0 ? d : a.title.localeCompare(b.title);
      }
      // modelType
      const d = MODEL_TYPE_RANK[a.modelType] - MODEL_TYPE_RANK[b.modelType];
      return d !== 0 ? d : a.title.localeCompare(b.title);
    });
    return list;
  }, [query, selectedModels, selectedCategories, selectedDifficulties, sortKey, favoritesFilter, favoriteTemplates, recentIndex]);

  // ---- Filter mutators ----------------------------------------------------
  function toggleModel(m: ModelType) {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(m)) next.delete(m);
      else next.add(m);
      return next;
    });
  }

  function toggleCategory(c: JobTemplateCategory) {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }

  function toggleDifficulty(d: JobTemplateDifficulty) {
    setSelectedDifficulties((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  function clearAllFilters() {
    setQuery('');
    setSelectedModels(new Set());
    setSelectedCategories(new Set());
    setSelectedDifficulties(new Set());
  }

  const hasActiveFilters =
    query.trim() !== '' ||
    selectedModels.size > 0 ||
    selectedCategories.size > 0 ||
    selectedDifficulties.size > 0 ||
    favoritesFilter;

  // ---- Open preview dialog (records recent usage) ------------------------
  function openPreview(t: JobTemplate) {
    addRecent(t.id);
    setPreviewTemplate(t);
  }

  // ---- "Open in Designer" action (records recent usage) ------------------
  function openInDesigner(t: JobTemplate) {
    addRecent(t.id);
    setPendingTemplate({
      modelType: t.modelType,
      inputPayload: t.inputPayload,
      cliArgs: t.cliArgs,
      title: t.title,
    });
    let nextView: AppView;
    let nextModel: ModelType | undefined;
    if (t.modelType === 'rfd3' || t.modelType === 'rfd3na') {
      nextView = 'rfd3';
    } else if (t.modelType === 'rf3') {
      nextView = 'rf3';
    } else {
      nextView = 'mpnn';
      nextModel = t.modelType;
    }
    if (nextModel) setActiveModel(nextModel);
    setActiveView(nextView);
    setPreviewTemplate(null);
    toast.success('Template loaded into designer', {
      description: t.title,
    });
  }

  // ---- "Copy JSON" action ------------------------------------------------
  async function copyJson(t: JobTemplate) {
    try {
      await navigator.clipboard.writeText(formatPayload(t.inputPayload));
      toast.success('Copied!', {
        description: 'Input JSON payload copied to clipboard.',
      });
    } catch {
      toast.error('Could not copy to clipboard', {
        description: 'Your browser may have blocked clipboard access.',
      });
    }
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header / hero */}
      <Card className="relative overflow-hidden border-none bg-gradient-to-br from-primary/95 via-primary to-chart-2/90 text-primary-foreground shadow-lg">
        <div className="pointer-events-none absolute inset-0 mesh-gradient opacity-40" aria-hidden />
        <div className="relative bg-grid">
          <div className="relative grid gap-4 p-6 sm:p-7 lg:grid-cols-[1.6fr_1fr]">
            <div>
              <Badge className="mb-3 border-white/20 bg-white/15 text-primary-foreground backdrop-blur">
                <LayoutTemplate className="mr-1 h-3 w-3" /> Templates Gallery
              </Badge>
              <h2
                className="text-2xl font-semibold tracking-tight sm:text-3xl"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, oklch(0.99 0 0), oklch(0.92 0.04 195))',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                Pre-configured recipes for every model.
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-primary-foreground/85">
                Browse curated job templates — each is a complete starter spec with input
                JSON, Hydra CLI overrides, and an author note. Preview, copy, or open
                directly in the matching designer with everything pre-filled.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-primary-foreground/80">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
                  <Sparkles className="h-3 w-3" /> {JOB_TEMPLATES.length} templates
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
                  <Atom className="h-3 w-3" /> RFD3 · RFD3NA
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
                  <Boxes className="h-3 w-3" /> RF3
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
                  <Workflow className="h-3 w-3" /> MPNN family
                </span>
              </div>
            </div>
            <div className="hidden items-center justify-end lg:flex">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-white/10 blur-2xl" aria-hidden />
                <LayoutTemplate className="relative h-40 w-40 opacity-90" />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Layout: filter sidebar + main grid */}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Filter sidebar */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass space-y-5 rounded-lg border p-4 shadow-sm">
            {/* Favorites-only filter toggle (Task 16-b) */}
            <div>
              <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Quick filter
              </div>
              <button
                type="button"
                onClick={() => setFavoritesFilter(!favoritesFilter)}
                aria-pressed={favoritesFilter}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors btn-press',
                  favoritesFilter
                    ? 'tab-active-glow-20r border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-border bg-card text-muted-foreground hover:bg-accent/40',
                )}
              >
                <Star
                  className={cn(
                    'h-3.5 w-3.5',
                    favoritesFilter && 'fill-amber-400 text-amber-500',
                  )}
                />
                <span className="flex-1 text-left">Favorites only</span>
                {favoriteTemplates.length > 0 && (
                  <span className="text-[10px] text-muted-foreground">
                    {favoriteTemplates.length}
                  </span>
                )}
              </button>
            </div>

            {/* Search */}
            <div>
              <Label htmlFor="tpl-search" className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="tpl-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Title, tag, description…"
                  className="h-9 pl-8 pr-8 text-sm"
                  aria-label="Search templates"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Model type checkboxes */}
            <div>
              <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Model type
              </div>
              <div className="space-y-1.5">
                {MODEL_TYPES.map((m) => {
                  const checked = selectedModels.has(m);
                  return (
                    <label
                      key={m}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-accent/40 btn-press"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleModel(m)}
                        aria-label={`Filter by ${MODEL_SHORT_LABEL[m]}`}
                      />
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: MODEL_CHART_VAR[m] }}
                        aria-hidden
                      />
                      <span className="flex-1 truncate">{MODEL_SHORT_LABEL[m]}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {JOB_TEMPLATES.filter((t) => t.modelType === m).length}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Difficulty chips */}
            <div>
              <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Difficulty
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DIFFICULTIES.map((d) => {
                  const checked = selectedDifficulties.has(d);
                  const meta = DIFFICULTY_META[d];
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDifficulty(d)}
                      aria-pressed={checked}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors btn-press',
                        checked
                          ? meta.cls
                          : 'border-border bg-card text-muted-foreground hover:bg-accent/40',
                      )}
                    >
                      <span
                        className={cn('mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle', meta.dot)}
                        aria-hidden
                      />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category chips */}
            <div>
              <div className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Category
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CATEGORIES.map((c) => {
                  const checked = selectedCategories.has(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleCategory(c)}
                      aria-pressed={checked}
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide transition-colors btn-press',
                        checked
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-card text-muted-foreground hover:bg-accent/40',
                      )}
                    >
                      {CATEGORY_LABELS[c]}
                    </button>
                  );
                })}
              </div>
            </div>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="w-full text-xs"
                aria-label="Clear all filters"
              >
                <X className="mr-1.5 h-3.5 w-3.5" /> Clear filters
              </Button>
            )}
          </div>
        </aside>

        {/* Main area */}
        <section>
          {/* Recent templates strip (Task 16-b) — only renders when the user
              has recently opened at least one template. Horizontal scroll on
              small viewports; wraps on large ones. */}
          {recentTemplates.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> Recent
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="focus-ring-soft-24r h-7 px-2 text-[11px] text-muted-foreground"
                  onClick={() => setActiveView('overview')}
                  aria-label="See all recent on the Overview"
                >
                  Overview <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              </div>
              <div className="scrollbar-thin-16e flex gap-2 overflow-x-auto pb-2">
                {recentTemplates.map((t) => {
                  const Icon = TEMPLATE_ICONS[t.icon] ?? Atom;
                  const accentVar = MODEL_CHART_VAR[t.modelType];
                  const fav = isFavorite(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openPreview(t)}
                      className="stat-card-23r hover-glow-24r group flex w-56 shrink-0 flex-col gap-1.5 rounded-md border bg-card p-2.5 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/40 btn-press"
                      aria-label={`Open preview for ${t.title}`}
                    >
                      <div className="flex items-start gap-2">
                        <div
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
                          style={{
                            backgroundColor: `color-mix(in oklch, ${accentVar} 14%, transparent)`,
                            color: accentVar,
                          }}
                          aria-hidden
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <h4 className="line-clamp-2 flex-1 text-xs font-medium leading-snug">
                          {t.title}
                        </h4>
                        <span
                          className={cn(
                            'shrink-0',
                            fav ? 'text-amber-500' : 'text-muted-foreground/60',
                          )}
                          aria-hidden
                        >
                          {fav ? (
                            <Star className="h-3.5 w-3.5 fill-amber-400" />
                          ) : (
                            <Star className="h-3.5 w-3.5" />
                          )}
                        </span>
                      </div>
                      <ModelTypeBadge modelType={t.modelType} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toolbar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="badge-soft-16e gap-1.5">
                <Check className="h-3 w-3" />
                {visible.length} {visible.length === 1 ? 'template' : 'templates'}
              </span>
              {hasActiveFilters && (
                <span className="text-[11px] text-muted-foreground">
                  of {JOB_TEMPLATES.length} total
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
              <Label htmlFor="tpl-sort" className="sr-only">
                Sort by
              </Label>
              <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
                <SelectTrigger id="tpl-sort" size="sm" className="h-8 w-44" aria-label="Sort templates">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Sort by name</SelectItem>
                  <SelectItem value="difficulty">Sort by difficulty</SelectItem>
                  <SelectItem value="modelType">Sort by model type</SelectItem>
                  <SelectItem value="recent">Sort by recently used</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Grid or empty state */}
          {visible.length === 0 ? (
            <EmptyState
              icon={favoritesFilter ? Star : Search}
              title={favoritesFilter ? 'No favorite templates yet' : 'No templates match'}
              description={
                favoritesFilter
                  ? 'Star templates you use often — they will show up here. Click the star icon on any card.'
                  : 'Try removing a filter or searching for something broader — e.g. just \'binder\' or \'rf3\'.'
              }
              action={
                <Button variant="outline" size="sm" onClick={clearAllFilters}>
                  <X className="mr-1.5 h-3.5 w-3.5" /> Clear filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 stagger-children">
              {visible.map((t) => (
                <TemplateCard
                  key={t.id}
                  template={t}
                  isFavorite={isFavorite(t.id)}
                  onToggleFavorite={() => toggleFavorite(t.id)}
                  onPreview={() => openPreview(t)}
                  onOpen={() => openInDesigner(t)}
                  onCopy={() => copyJson(t)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Preview dialog */}
      <PreviewDialog
        template={previewTemplate}
        onClose={() => setPreviewTemplate(null)}
        onOpen={(t) => openInDesigner(t)}
        onCopy={(t) => copyJson(t)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Template card
// ---------------------------------------------------------------------------

interface TemplateCardProps {
  template: JobTemplate;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onPreview: () => void;
  onOpen: () => void;
  onCopy: () => void;
}

function TemplateCard({
  template,
  isFavorite,
  onToggleFavorite,
  onPreview,
  onOpen,
  onCopy,
}: TemplateCardProps) {
  const Icon = TEMPLATE_ICONS[template.icon] ?? Atom;
  const accentVar = MODEL_CHART_VAR[template.modelType];
  const diffMeta = DIFFICULTY_META[template.difficulty];
  const isNew = NEW_TEMPLATE_IDS.has(template.id);

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-lg border bg-card',
        'hover-tilt-23r hover-glow-24r depth-shadow-17r card-hover-lift hover-lift-card-19r card-sheen-19r tilt-card hover-lift-16e hover-ripple-18r',
      )}
    >
      {/* "NEW" corner ribbon (Task 18-d) — only on templates in the
          NEW_TEMPLATE_IDS set. The article already has overflow-hidden
          so the ribbon's rotated corners clip cleanly against the card. */}
      {isNew && (
        <span className="badge-glow-strong-22r ribbon-corner-18r" aria-label="New template">
          NEW
        </span>
      )}
      {/* Favorite toggle (Task 16-b) — absolute top-right so it doesn't
          interfere with the title/icon header layout. Stops propagation so
          clicking the star never triggers the card body / preview button. */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? `Remove ${template.title} from favorites` : `Add ${template.title} to favorites`}
        title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        className={cn(
          'absolute right-2.5 top-2.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border bg-card/80 backdrop-blur transition-colors btn-press',
          isFavorite
            ? 'border-amber-500/40 text-amber-500 hover:bg-amber-500/10'
            : 'border-border text-muted-foreground hover:bg-accent/50 hover:text-foreground',
        )}
      >
        {isFavorite ? (
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
        ) : (
          <StarOff className="h-3.5 w-3.5" />
        )}
      </button>

      <CardHeader className="pb-3 pr-12">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: `color-mix(in oklch, ${accentVar} 14%, transparent)`,
              color: accentVar,
            }}
            aria-hidden
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
              {template.title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <ModelTypeBadge modelType={template.modelType} />
              <Badge variant="outline" className={cn('gap-1 border text-[10px]', diffMeta.cls)}>
                <span className={cn('h-1.5 w-1.5 rounded-full', diffMeta.dot)} aria-hidden />
                {diffMeta.label}
              </Badge>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-2 pb-3">
        <p className="line-clamp-2 text-xs text-muted-foreground">{template.description}</p>

        <div className="flex flex-wrap gap-1">
          {template.tags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="inline-block rounded-sm bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground"
            >
              {tag}
            </span>
          ))}
          {template.tags.length > 4 && (
            <span className="inline-block rounded-sm bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              +{template.tags.length - 4}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
          <Terminal className="h-3 w-3" aria-hidden />
          <span className="font-mono">{template.estimatedRuntime}</span>
        </div>
      </CardContent>

      <CardFooter className="flex items-center gap-1.5 border-t bg-muted/30 px-4 py-2.5">
        <Button
          variant="outline"
          size="sm"
          className="h-7 flex-1 text-xs"
          onClick={onPreview}
          aria-label={`Preview ${template.title}`}
        >
          <Info className="mr-1.5 h-3.5 w-3.5" /> Preview
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onCopy}
          aria-label={`Copy JSON payload for ${template.title}`}
          title="Copy input JSON"
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="default"
          size="sm"
          className="btn-halo h-7 flex-1 text-xs"
          onClick={onOpen}
          aria-label={`Open ${template.title} in designer`}
        >
          Open <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      </CardFooter>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Preview dialog
// ---------------------------------------------------------------------------

interface PreviewDialogProps {
  template: JobTemplate | null;
  onClose: () => void;
  onOpen: (t: JobTemplate) => void;
  onCopy: (t: JobTemplate) => void;
}

function PreviewDialog({ template, onClose, onOpen, onCopy }: PreviewDialogProps) {
  const Icon = template ? (TEMPLATE_ICONS[template.icon] ?? Atom) : Atom;
  const accentVar = template ? MODEL_CHART_VAR[template.modelType] : 'var(--primary)';
  const diffMeta = template ? DIFFICULTY_META[template.difficulty] : DIFFICULTY_META.beginner;

  return (
    <Dialog open={!!template} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="card-glow-16e max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {template && (
          <>
            <DialogHeader>
              <div className="flex items-start gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: `color-mix(in oklch, ${accentVar} 14%, transparent)`,
                    color: accentVar,
                  }}
                  aria-hidden
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <DialogTitle className="text-base leading-snug">
                    {template.title}
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-xs">
                    {template.description}
                  </DialogDescription>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <ModelTypeBadge modelType={template.modelType} />
                    <Badge variant="outline" className={cn('gap-1 border text-[10px]', diffMeta.cls)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', diffMeta.dot)} aria-hidden />
                      {diffMeta.label}
                    </Badge>
                    <Badge variant="outline" className="gap-1 text-[10px]">
                      <Terminal className="h-3 w-3" />
                      <span className="font-mono">{template.estimatedRuntime}</span>
                    </Badge>
                  </div>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4">
              {/* Tags */}
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Tags
                </div>
                <div className="flex flex-wrap gap-1">
                  {template.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-block rounded-sm bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Author note */}
              {template.authorNote && (
                <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                    <Sparkles className="h-3 w-3" /> Author note
                  </div>
                  <p className="text-xs leading-relaxed text-foreground/90">
                    {template.authorNote}
                  </p>
                </div>
              )}

              {/* Input payload code block */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Input payload (JSON)
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopy(template)}
                    className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground btn-press"
                    aria-label="Copy JSON to clipboard"
                  >
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
                <pre
                  className="scanlines relative overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:bg-slate-950"
                  aria-label="Template input JSON payload"
                >
                  <code>{formatPayload(template.inputPayload)}</code>
                </pre>
              </div>

              {/* CLI args code block */}
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  CLI args (Hydra key=value)
                </div>
                <pre
                  className="scanlines relative overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:bg-slate-950"
                  aria-label="Template CLI arguments"
                >
                  <code>{prettyCliArgs(template.cliArgs)}</code>
                </pre>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button
                variant="default"
                size="sm"
                className="btn-halo"
                onClick={() => onOpen(template)}
              >
                Open in Designer <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
