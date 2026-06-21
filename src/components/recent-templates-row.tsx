'use client';

/**
 * Recent Templates Row widget — Task 19-b.
 *
 * A horizontally-scrollable "Recent templates" row shown on the Overview page
 * (inserted immediately after the Recent jobs section). Surfaces the 5 most
 * recently used templates pulled from the `foundry:template-usage` localStorage
 * entry (managed by `hooks/use-template-usage.ts` — Task 16-b).
 *
 * Each card shows:
 *   - ModelTypeBadge (top)
 *   - Title (line-clamp-1)
 *   - Description (line-clamp-2)
 *   - Footer row: difficulty badge + "Open" ghost button that applies the
 *     template directly into the matching designer (rfd3 / rf3 / mpnn) via
 *     `setPendingTemplate` + `setActiveView`.
 *   - A "×" icon button in the top-right corner that removes the template
 *     from recents.
 *
 * Empty state: a subtle muted card with a Sparkles icon, "No templates used
 * yet — browse the gallery to get started." text, and a "Browse templates"
 * button.
 *
 * Entrance animation uses Framer Motion with staggered delays (idx * 0.06s)
 * and respects `prefers-reduced-motion` via `useReducedMotion()`. The global
 * `body.animations-disabled` class disables any CSS-driven animations
 * separately.
 *
 * EXCLUSIVE to Task 19-b. Does NOT modify globals.css, store.ts, sidebar.tsx,
 * header.tsx, page.tsx, command-palette.tsx, shortcuts-overlay.tsx,
 * smart-recommendations.tsx, jobs.tsx, or compare.tsx.
 */

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Clock, Sparkles, X } from 'lucide-react';
import { useAppStore, type AppView } from '@/lib/store';
import {
  useRecentTemplates,
  useTemplateUsageStore,
} from '@/hooks/use-template-usage';
import { saveTemplateUsage, type TemplateUsage } from '@/lib/template-usage';
import type { JobTemplate, JobTemplateDifficulty } from '@/lib/foundry-data';
import type { ModelType } from '@/lib/types';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ModelTypeBadge } from '@/components/shared/ui';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Static config
// ---------------------------------------------------------------------------

/** Number of recent templates to surface on the Overview row. */
const MAX_ROW_ITEMS = 5;

const DIFFICULTY_BADGE_CLS: Record<JobTemplateDifficulty, string> = {
  beginner:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  intermediate:
    'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
  advanced:
    'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30',
};

const DIFFICULTY_LABEL: Record<JobTemplateDifficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns the designer AppView that handles the given model type. Mirrors the
 * dispatch logic in `applyTemplate` in `overview.tsx` and `openInDesigner` in
 * `templates.tsx` so a click on a Recent Templates card lands in the same
 * designer the Templates gallery would send the user to.
 */
function designerViewFor(modelType: ModelType): AppView {
  if (modelType === 'rfd3' || modelType === 'rfd3na') return 'rfd3';
  if (modelType === 'rf3') return 'rf3';
  return 'mpnn';
}

/** Returns true iff the given model type is one of the MPNN variants (which
 *  need their `activeModel` set on the store before navigating to the MPNN
 *  designer tab). */
function isMpnnVariant(modelType: ModelType): boolean {
  return (
    modelType === 'protein_mpnn' ||
    modelType === 'ligand_mpnn' ||
    modelType === 'soluble_mpnn'
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function RecentTemplatesRow() {
  const recent = useRecentTemplates();
  const prefersReducedMotion = useReducedMotion() ?? false;

  const setActiveView = useAppStore((s) => s.setActiveView);
  const setActiveModel = useAppStore((s) => s.setActiveModel);
  const setPendingTemplate = useAppStore((s) => s.setPendingTemplate);

  /**
   * Inline "remove from recents" action. The existing template-usage hook
   * (Task 16-b) exposes `addRecent` and `toggleFavorite` but NOT a
   * `removeFromRecent` action. Task 19-b's constraints forbid modifying the
   * hook file, so we mutate the store + persist directly here. This mirrors
   * the hook's own persist-and-set pattern (see `use-template-usage.ts`).
   */
  const removeFromRecent = React.useCallback((id: string) => {
    const state = useTemplateUsageStore.getState();
    const usage: TemplateUsage = state.usage;
    if (!usage.recentIds.includes(id)) return;
    const next: TemplateUsage = {
      favoriteIds: usage.favoriteIds,
      recentIds: usage.recentIds.filter((x) => x !== id),
    };
    saveTemplateUsage(next);
    useTemplateUsageStore.setState({ usage: next, hydrated: true });
  }, []);

  /** Apply a template directly into the matching designer (mirrors the
   *  Templates view's `openInDesigner` action). */
  const openTemplate = React.useCallback(
    (t: JobTemplate) => {
      setPendingTemplate({
        modelType: t.modelType,
        inputPayload: t.inputPayload,
        cliArgs: t.cliArgs,
        title: t.title,
      });
      if (isMpnnVariant(t.modelType)) {
        setActiveModel(t.modelType);
      }
      setActiveView(designerViewFor(t.modelType));
    },
    [setActiveModel, setActiveView, setPendingTemplate],
  );

  const visible = recent.slice(0, MAX_ROW_ITEMS);

  return (
    <section
      aria-label="Recent templates"
      className="space-y-3"
    >
      {/* Section header — H2 with Clock icon + "Browse all" link button */}
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-start gap-2">
          <Clock
            className="mt-0.5 h-4 w-4 text-muted-foreground"
            aria-hidden
          />
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Recent templates
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pick up where you left off — these open directly in the matching designer.
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setActiveView('templates')}
        >
          Browse all <ArrowRight className="ml-1 h-3.5 w-3.5" />
        </Button>
      </div>

      {visible.length === 0 ? (
        /* Empty state — subtle muted card with Sparkles icon + CTA button */
        <Card className="border-dashed bg-card/50">
          <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-medium">
                No templates used yet
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Browse the gallery to get started.
              </p>
            </div>
            <Button size="sm" onClick={() => setActiveView('templates')}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Browse templates
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        /* Horizontal scrollable row of recent template cards */
        <div
          className="scroll-snap-row-19r flex gap-3 overflow-x-auto pb-2 scrollbar-thin-16e"
          role="list"
        >
          {visible.map((t, idx) => {
            const diffCls = DIFFICULTY_BADGE_CLS[t.difficulty];
            return (
              <motion.div
                key={t.id}
                role="listitem"
                initial={prefersReducedMotion ? false : { opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { delay: idx * 0.06, duration: 0.3 }
                }
                className="min-w-[240px] max-w-[260px]"
              >
                <Card className="card-hover-lift hover-lift-card-19r card-sheen-19r relative h-full overflow-hidden py-0">
                  {/* "×" remove button — top-right corner. Stops propagation so
                      the click never reaches the card body / Open button. */}
                  <button
                    type="button"
                    aria-label={`Remove ${t.title} from recents`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromRecent(t.id);
                    }}
                    className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  <CardContent className="space-y-2 p-4 pr-9">
                    <ModelTypeBadge modelType={t.modelType} />
                    <h3 className="line-clamp-1 text-sm font-medium">
                      {t.title}
                    </h3>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {t.description}
                    </p>
                  </CardContent>

                  <CardFooter className="flex items-center justify-between gap-2 border-t bg-muted/30 px-4 py-2.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] uppercase tracking-wide',
                        diffCls,
                      )}
                    >
                      {DIFFICULTY_LABEL[t.difficulty]}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => openTemplate(t)}
                    >
                      Open <ArrowRight className="ml-1 h-3 w-3" />
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default RecentTemplatesRow;
