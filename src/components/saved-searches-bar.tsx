'use client';

/**
 * SavedSearchesBar (Task 15-a)
 *
 * Renders a horizontal scrollable row of "chips" — one per saved search.
 * Each chip shows the search's optional lucide icon + name, and a small X
 * (top-right, visible on hover) to delete. Clicking a chip applies the
 * saved search to the Jobs view via `useApplySavedSearch()`.
 *
 * At the end of the row: a "+ Save current" ghost button that opens a small
 * Dialog for naming the current filter combination (with optional icon +
 * color pickers).
 *
 * Empty state: subtle hint text.
 *
 * Styling:
 *   - Chips: rounded-full, border, bg-muted/40, px-3 py-1.5, text-xs
 *   - Hover: bg-muted, border-primary/40, scale-105
 *   - Active (matching current filters): bg-primary/10, border-primary,
 *     text-primary, ring-1 ring-primary
 *   - "+ Save current": ghost variant, dashed border, text-primary
 *
 * Animations:
 *   - The whole bar uses `animate-fade-in-up`
 *   - Chips use Framer Motion AnimatePresence for enter/exit, with
 *     staggered delays for entrance
 *   - `prefers-reduced-motion` disables transforms (CSS handles this via
 *     the `reduce-motion` body class set by the preferences provider, plus
 *     Framer Motion's `useReducedMotion` for the JS-driven animations)
 *
 * Files in this module are EXCLUSIVE to Task 15-a.
 */

import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bookmark,
  Flag,
  Heart,
  Pin,
  Plus,
  Star,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  SAVED_SEARCH_COLORS,
  SAVED_SEARCH_ICONS,
  matchesCurrentFilters,
  type SavedSearch,
  type SavedSearchSortDir,
} from '@/lib/saved-searches';
import {
  useAddSavedSearch,
  useApplySavedSearch,
  useDeleteSavedSearch,
  useSavedSearches,
} from '@/hooks/use-saved-searches';
import { useConfirmDestructive } from '@/hooks/use-confirm-destructive';

/** Map of icon name -> Lucide component (for both the chip + the picker). */
const ICON_MAP: Record<string, LucideIcon> = {
  Star,
  Heart,
  Bookmark,
  Flag,
  Pin,
};

/**
 * Inline swatch map for the 5 chart colors. We use CSS variables so the
 * swatch always matches the active theme (light/dark + accent override).
 */
const COLOR_SWATCH: Record<string, string> = {
  'chart-1': 'var(--chart-1)',
  'chart-2': 'var(--chart-2)',
  'chart-3': 'var(--chart-3)',
  'chart-4': 'var(--chart-4)',
  'chart-5': 'var(--chart-5)',
};

export interface SavedSearchesBarProps {
  /** The current Jobs view filter state — used to (a) highlight the active
   *  chip and (b) seed the "Save current" dialog. */
  currentQuery: string;
  currentStatus: string;
  currentModelType: string;
  currentSortBy: string;
  currentSortDir: SavedSearchSortDir;
}

export function SavedSearchesBar({
  currentQuery,
  currentStatus,
  currentModelType,
  currentSortBy,
  currentSortDir,
}: SavedSearchesBarProps) {
  const searches = useSavedSearches();
  const applySearch = useApplySavedSearch();
  const deleteSearch = useDeleteSavedSearch();
  const addSearch = useAddSavedSearch();
  const { confirm: confirmDestructive, dialog: confirmDestructiveDialog } =
    useConfirmDestructive();
  const prefersReducedMotion = useReducedMotion();

  // "Save current" dialog state.
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [iconChoice, setIconChoice] = React.useState<string | undefined>(
    undefined,
  );
  const [colorChoice, setColorChoice] = React.useState<string | undefined>(
    undefined,
  );

  // Reset the dialog form whenever it opens.
  React.useEffect(() => {
    if (saveOpen) {
      setName('');
      setIconChoice(undefined);
      setColorChoice(undefined);
    }
  }, [saveOpen]);

  const handleApply = React.useCallback(
    (s: SavedSearch) => {
      applySearch(s);
      toast.success(`Applied filter: ${s.name}`);
    },
    [applySearch],
  );

  const handleDeleteClick = React.useCallback(
    (s: SavedSearch) => {
      // Delegates to the shared `useConfirmDestructive` hook, which respects
      // the user's `confirmDestructive` preference: if the preference is off,
      // the action runs immediately; otherwise an AlertDialog opens first.
      confirmDestructive(
        () => {
          deleteSearch(s.id);
          toast.success(`Removed filter: ${s.name}`);
        },
        {
          title: 'Delete smart filter?',
          description: `This will permanently remove "${s.name}". This action cannot be undone.`,
          confirmText: 'Delete',
          cancelText: 'Keep',
        },
      );
    },
    [confirmDestructive, deleteSearch],
  );

  const handleSave = React.useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Please give this filter a name');
      return;
    }
    addSearch({
      name: trimmed,
      query: currentQuery,
      status: currentStatus,
      modelType: currentModelType,
      sortBy: currentSortBy,
      sortDir: currentSortDir,
      icon: iconChoice,
      color: colorChoice,
    });
    toast.success(`Saved filter: ${trimmed}`);
    setSaveOpen(false);
  }, [
    addSearch,
    colorChoice,
    currentModelType,
    currentQuery,
    currentSortBy,
    currentSortDir,
    currentStatus,
    iconChoice,
    name,
  ]);

  const isEmpty = searches.length === 0;

  return (
    <div
      className={cn(
        'animate-fade-in-up flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible',
        prefersReducedMotion && 'animate-none',
      )}
      role="toolbar"
      aria-label="Saved searches"
    >
      {/* Chips row */}
      <div className="stagger-children flex items-center gap-1.5">
        <AnimatePresence initial={false} mode="popLayout">
          {searches.map((s) => {
            const Icon = s.icon ? ICON_MAP[s.icon] : null;
            const isActive = matchesCurrentFilters(s, {
              query: currentQuery,
              status: currentStatus,
              modelType: currentModelType,
              sortBy: currentSortBy,
              sortDir: currentSortDir,
            });
            const colorVar =
              s.color && COLOR_SWATCH[s.color] ? COLOR_SWATCH[s.color] : null;
            return (
              <motion.div
                key={s.id}
                layout={!prefersReducedMotion}
                initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.85, y: 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="group relative inline-flex"
              >
                <button
                  type="button"
                  onClick={() => handleApply(s)}
                  aria-pressed={isActive}
                  aria-label={`Apply saved filter: ${s.name}`}
                  title={`Apply: ${s.name}`}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all',
                    'hover:scale-105 hover:border-primary/40 hover:bg-muted',
                    !isActive &&
                      'border-border bg-muted/40 text-foreground/80',
                    isActive &&
                      'border-primary bg-primary/10 text-primary ring-1 ring-primary',
                    prefersReducedMotion && 'hover:scale-100',
                  )}
                  style={
                    colorVar
                      ? ({ ['--tw-ring-color' as string]: colorVar } as React.CSSProperties)
                      : undefined
                  }
                >
                  {Icon && (
                    <Icon
                      className="h-3 w-3 shrink-0"
                      style={
                        colorVar
                          ? ({ color: colorVar } as React.CSSProperties)
                          : undefined
                      }
                    />
                  )}
                  <span className="max-w-[180px] truncate">{s.name}</span>
                  {/* Delete X — appears on hover, top-right of chip */}
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Delete filter: ${s.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteClick(s);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDeleteClick(s);
                      }
                    }}
                    className={cn(
                      'ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-rose-500 opacity-0 transition-all',
                      'hover:bg-rose-500/15 hover:text-rose-700',
                      'group-hover:opacity-100 group-focus-within:opacity-100',
                    )}
                  >
                    <Trash2 className="h-3 w-3" />
                  </span>
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* "+ Save current" button */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setSaveOpen(true)}
        className={cn(
          'shrink-0 rounded-full border border-dashed border-primary/50 px-3 py-1.5 text-xs font-medium text-primary',
          'hover:border-primary hover:bg-primary/5',
        )}
        aria-label="Save current filter combination as a smart filter"
      >
        <Plus className="h-3.5 w-3.5" />
        Save current
      </Button>

      {/* Empty state hint — only when no saved searches AND no save dialog open */}
      {isEmpty && !saveOpen && (
        <span className="shrink-0 text-xs text-muted-foreground/80">
          Save your current filter combination as a smart filter for one-click access.
        </span>
      )}

      {/* Save dialog */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="max-w-sm animate-fade-in-up p-5">
          <DialogHeader>
            <DialogTitle className="text-base">Save smart filter</DialogTitle>
            <DialogDescription className="text-xs">
              Save the current filter combination for one-click access. Applies to the Jobs view.
            </DialogDescription>
          </DialogHeader>

          {/* Read-only preview of what's being saved */}
          <div className="rounded-md border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
            <div className="mb-1 font-medium text-foreground/80">Will save:</div>
            <div className="flex flex-wrap gap-1.5 font-mono">
              <PreviewChip label="query" value={currentQuery || '(empty)'} />
              <PreviewChip label="status" value={currentStatus} />
              <PreviewChip label="model" value={currentModelType} />
              <PreviewChip label="sort" value={`${currentSortBy}:${currentSortDir}`} />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="saved-search-name" className="text-xs">
                Name
              </Label>
              <Input
                id="saved-search-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Failed RFD3 jobs"
                maxLength={80}
                className="h-9 text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSave();
                  }
                }}
              />
            </div>

            {/* Icon picker */}
            <div className="space-y-1.5">
              <Label className="text-xs">Icon (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {SAVED_SEARCH_ICONS.map((iconName) => {
                  const IconCmp = ICON_MAP[iconName];
                  const selected = iconChoice === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() =>
                        setIconChoice(selected ? undefined : iconName)
                      }
                      aria-label={`Icon: ${iconName}`}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex h-8 w-8 items-center justify-center rounded-md border transition-all',
                        selected
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                          : 'border-border bg-background text-muted-foreground hover:border-primary/40 hover:bg-muted',
                      )}
                    >
                      <IconCmp className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color picker */}
            <div className="space-y-1.5">
              <Label className="text-xs">Accent (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {SAVED_SEARCH_COLORS.map((c) => {
                  const selected = colorChoice === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColorChoice(selected ? undefined : c)}
                      aria-label={`Color: ${c}`}
                      aria-pressed={selected}
                      className={cn(
                        'h-7 w-7 rounded-full border-2 transition-all',
                        selected
                          ? 'border-foreground/80 ring-2 ring-foreground/20'
                          : 'border-border hover:scale-110',
                      )}
                      style={{
                        backgroundColor: COLOR_SWATCH[c],
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSaveOpen(false)}
            >
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={!name.trim()}>
              Save filter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Shared destructive confirm dialog (rendered once for all chip deletes). */}
      {confirmDestructiveDialog}
    </div>
  );
}

/** Small inline preview chip used in the save dialog. */
function PreviewChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[10px]">
      <span className="text-muted-foreground">{label}:</span>
      <span className="max-w-[120px] truncate text-foreground/80">{value}</span>
    </span>
  );
}
