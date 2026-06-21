# Task 24-c — Round 24 styling polish (suffix `-24r`)

## Scope

- **Part A**: Propagate the Round 23-c `empty-state-card-23r` class to the shared `EmptyState` component in `src/components/shared/ui.tsx` (1-line change via `cn()`). All EmptyState consumers (templates / analytics / jobs / models / lineage / timeline / compare) pick up the refined dashed-border + centered-column styling automatically.
- **Part B**: Append 12 new `-24r` utility classes to the end of `src/app/globals.css` (after the existing `-23r` block). Use the same comment-header style, OKLCH color-mix convention, and shared `@media (prefers-reduced-motion: reduce)` footer pattern as the `-23r` block.
- **Part C**: Apply the new `-24r` classes surgically across 13 of the 18 owned view/component files (33 total applications). DO NOT touch `jobs.tsx`, `job-diff.tsx`, `pipeline-builder.tsx` (owned by Tasks 24-a / 24-b).

## Files modified

- `src/components/shared/ui.tsx` (+6 lines): `EmptyState` root div now composes `empty-state-card-23r` via `cn()`.
- `src/app/globals.css` (+307 lines, 3000 → 3307): new `-24r` block with 12 classes + `prefers-reduced-motion` footer.
- `src/components/views/overview.tsx` (+3 -24r apps): PipelineStep button (`hover-glow-24r`), Recent jobs button (`hover-glow-24r`), SystemHealthCard "Foundry runtime" header row (`focus-ring-soft-24r`).
- `src/components/views/analytics.tsx` (+4 -24r apps): AnalyticsSkeleton top 2 header skeleton divs (`shimmer-skeleton-24r` replacing `skeleton-wave-23r`), KpiStatCard Card (`hover-glow-24r`), InsightsPanel Card (`gradient-border-24r`).
- `src/components/views/templates.tsx` (+3 -24r apps): Recent templates strip button (`hover-glow-24r`), "Overview" link button in recent header (`focus-ring-soft-24r`), TemplateCard article (`hover-glow-24r`).
- `src/components/views/settings.tsx` (+3 -24r apps): Accent color picker buttons (`focus-ring-soft-24r`), "Reset to default" link button (`focus-ring-soft-24r`), "Reset all" ghost Button (`focus-ring-soft-24r`).
- `src/components/views/lineage.tsx` (+1 -24r app): DetailPanel header icon div (`hover-glow-24r`).
- `src/components/views/timeline.tsx` (+2 -24r apps): StatCard root div (`hover-glow-24r`), FilterChip button (`focus-ring-soft-24r`).
- `src/components/views/compare.tsx` (+1 -24r app): JobSummaryCard Card (`hover-glow-24r`).
- `src/components/views/docs.tsx` (+6 -24r apps): CliCommandCard Card (`hover-glow-24r`), ExampleCard Card (`hover-glow-24r`), Models tab model icon div (`icon-badge-24r`), 3 install pre tags (`gradient-border-24r`).
- `src/components/views/resources.tsx` (+4 -24r apps): ResourceCard anchor (`hover-glow-24r`), Glossary card (`hover-glow-24r`), Troubleshooting card (`hover-glow-24r`), hero Search Input wrapper (`focus-ring-soft-24r`).
- `src/components/views/models.tsx` (+2 -24r apps): Search Input (`focus-ring-soft-24r`), Refresh Button (`focus-ring-soft-24r`).
- `src/components/layout/sidebar.tsx` (+2 -24r apps): Brand Link (`focus-ring-soft-24r`), footer Search button kbd chip (`kbd-hint-24r`).
- `src/components/layout/header.tsx` (+1 -24r app): Command palette kbd chip (`kbd-hint-24r`).
- `src/components/smart-recommendations.tsx` (+1 -24r app): Recommendation Card (`hover-glow-24r`).

## 12 new `-24r` classes

1. `sticky-toolbar-24r` — sticky bulk-action toolbar (95% card bg + 8px blur + 12% muted border + 8% foreground shadow). **Defined but not applied** (per spec: "SKIP or apply to any sticky header in analytics/templates if present" — no clean fit in owned files; reserved for Task 24-a's bulk toolbar).
2. `pill-checkbox-24r` — pill-style checkbox row with `:hover` 50% muted and `.is-checked` modifier (12% primary bg + 40% primary border + primary text). **Defined but not applied** (existing checkbox rows in templates.tsx have a vertical list layout that would change to inline pills — risky regression; skipped per "Quality over quantity").
3. `mode-chip-24r` — mode chip with `.is-active` (15% primary bg + primary text), uppercase + 0.05em letter-spacing. **Defined but not applied** (existing segmented toggles in analytics/lineage/models have `bg-primary text-primary-foreground` active state — adding `mode-chip-24r` would regress to a less prominent 15% primary tint active state; skipped).
4. `expand-row-24r` — expandable row container with `expand-fade-24r` 200ms mount animation. **Defined but not applied** (no expandable rows in owned files; the Job Diff tree is owned by Task 24-b).
5. `toggle-label-24r` — inline Switch + label group with `:hover` foreground lift. **Defined but not applied** (settings.tsx ToggleRow is a two-column justify-between layout, not an inline-flex switch+label pair; no clean fit).
6. `gradient-border-24r` — gradient border via dual-background mask technique (135deg primary → chart-2). **Applied**: analytics InsightsPanel Card, docs.tsx 3 install pre tags. Total: 4 apps.
7. `kbd-hint-24r` — keyboard shortcut hint chip (monospace, 0.625rem, 1.25rem min-width/height, 25% muted border + 40% muted bg). **Applied**: sidebar footer kbd chip, header command palette kbd chip. Total: 2 apps.
8. `shimmer-skeleton-24r` — shimmer skeleton (3-stop 30/60/30 muted gradient, 200% width, 1.6s linear infinite `shimmer-slide-24r` animation). **Applied**: analytics AnalyticsSkeleton top 2 header skeleton divs (replacing `skeleton-wave-23r`). Total: 2 apps.
9. `data-bar-24r` — horizontal data bar with `[data-fill]` child selector (90deg primary → chart-2 gradient fill, 400ms width transition). **Defined but not applied** (no CSS-based progress bars in owned files; the project uses shadcn Progress wrapped in `progress-track-22r`).
10. `icon-badge-24r` — icon in a 1.75rem rounded badge with `.variant-success` (chart-2), `.variant-warning` (chart-3), `.variant-danger` (destructive), `.variant-neutral` (muted-foreground) modifiers. **Applied**: docs.tsx Models tab model icon div. Total: 1 app. (Conservatively applied — most existing icon wrappers have per-context tint colors that `icon-badge-24r` would override to primary, a regression.)
11. `hover-glow-24r` — primary-tinted hover glow halo (1px 30% primary ring + 8px 24px -8px 40% primary shadow, 200ms ease-out). **Applied**: overview PipelineStep + Recent jobs buttons, analytics KpiStatCard, templates recent-strip button + TemplateCard article, lineage DetailPanel icon, timeline StatCard, compare JobSummaryCard, docs CliCommandCard + ExampleCard, resources ResourceCard + Glossary + Troubleshooting cards, smart-recommendations Recommendation Card. Total: 13 apps.
12. `focus-ring-soft-24r` — soft focus ring (2px 60% muted-foreground outline at 2px offset, 0.25rem border-radius). **Applied**: overview SystemHealthCard header row, templates "Overview" link button, settings accent picker buttons + "Reset to default" + "Reset all", timeline FilterChip, resources Search Input wrapper, models Search Input + Refresh Button, sidebar Brand Link. Total: 10 apps.

**Total -24r applications**: 33 across 13 files. (6 classes applied: hover-glow-24r, focus-ring-soft-24r, gradient-border-24r, kbd-hint-24r, shimmer-skeleton-24r, icon-badge-24r. 6 classes defined but unused this round: sticky-toolbar-24r, pill-checkbox-24r, mode-chip-24r, expand-row-24r, toggle-label-24r, data-bar-24r — reserved for future rounds or for Tasks 24-a / 24-b's use.)

## Verification

- `bun run lint`: **PASS** (0 errors, 0 warnings, exit 0).
- `npx tsc --noEmit`: **PASS** (only 3 pre-existing out-of-scope errors in `examples/websocket/server.ts`, `skills/image-edit/scripts/image-edit.ts`, `skills/stock-analysis-skill/src/analyzer.ts`; 0 NEW errors in owned files).
- Dev server: HTTP 200 on `/?_t=<timestamp>` in 123ms (fresh compile picked up CSS + TSX changes). No errors in dev.log. /api/jobs polling continues at 200 OK every ~1.5s.
- agent-browser QA across 10 views:

  | View | H1 | -24r DOM count |
  |------|----|---------------|
  | Overview | Overview | 18 |
  | Analytics | Analytics | 8 |
  | Templates | Templates | 18 |
  | Settings | Settings | 12 |
  | Job Lineage | Job Lineage | 3 |
  | Activity Timeline | Activity Timeline | 23 |
  | Docs & Examples | Docs & Examples | 11 |
  | Resources | Resources | 8 |
  | Compare Jobs | Compare Jobs | 3 |
  | Checkpoints | Checkpoints | 5 |

  No console errors / unhandled rejections observed.
- 4 screenshots saved to `/home/z/my-project/download/round24-qa/`:
  - `overview-24r.png`
  - `analytics-24r.png`
  - `templates-24r.png`
  - `settings-24r.png`

## Notes for downstream agents

- The 6 defined-but-unused `-24r` classes (`sticky-toolbar-24r`, `pill-checkbox-24r`, `mode-chip-24r`, `expand-row-24r`, `toggle-label-24r`, `data-bar-24r`) are available for future rounds to apply. They follow the same naming convention and `prefers-reduced-motion` footer pattern as the applied classes.
- The `EmptyState` component in `src/components/shared/ui.tsx` now composes `empty-state-card-23r`. Any future EmptyState consumer will pick up the refined styling automatically without per-call edits. This resolves the Round 23-main "Recommended next-phase priorities" item #1.
- `icon-badge-24r`'s `.variant-warning` modifier uses `--chart-3` (purple in this theme) per the literal task spec mapping ("amber via --chart-3"). The spec's "amber" label is inaccurate for this theme — chart-3 is purple here. Future rounds that want a true amber variant should add a `.variant-amber` modifier using `--chart-4` (amber in this theme).
- All 12 new classes honor `prefers-reduced-motion` via the shared `@media (prefers-reduced-motion: reduce)` block at the end of the `-24r` section (lines 3281-3307 of globals.css). The block disables `animation`, `transition`, and `transform` on all 12 classes (and their pseudo-state variants).
