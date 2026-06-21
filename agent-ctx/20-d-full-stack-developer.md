# Task 20-d — Styling polish round 20 (suffix `-20r`)

**Agent:** full-stack-developer
**Scope:** Add 12 new `-20r` utility classes to `globals.css` and apply them surgically across 11 component files.

## Classes added (globals.css, lines 2071–2352, APPEND-only)

1. `.favorite-pill-20r` — rounded-full pill with subtle primary→chart-2 gradient bg, hover lift + primary border glow + focus-visible ring.
2. `.section-rule-20r` — `<hr>` with center `· · ·` ornament via `::before` (background chips the line behind the dots).
3. `.icon-badge-20r` — square icon container frame: 1px primary-tinted border + inset top shadow. Does NOT force dimensions, border-radius, background, or color — consumer sets those (e.g. `h-8 w-8 rounded-md bg-primary/10 text-primary`).
4. `.kbd-key-20r` — keyboard keycap: 1px border + bottom outer shadow + inset bottom shadow + monospace + `::before` top highlight bar.
5. `.tab-active-glow-20r` — 2px primary bottom border + primary-tinted box-shadow halo.
6. `.skeleton-shimmer-20r` — animated gradient sweep (1.8s ease-in-out) with a primary-tinted highlight band at 50%.
7. `.toast-accent-20r` — 3px left border with primary→chart-2 gradient via `border-image`.
8. `.metric-value-20r` — tabular-nums + 600 weight + primary→chart-1 gradient text (background-clip: text).
9. `.breadcrumb-link-20r` — `::after` chevron `›` + hover underline with 3px offset.
10. `.empty-state-icon-20r` — concentric ring `::before`/`::after` (currentColor-based) with staggered 3s pulse animation.
11. `.copy-button-20r` — base transition timing + `[data-state="copied"]` emerald accent (border + text + bg).
12. `.toggle-switch-20r` — slower background-color transition (250ms) + `[data-state="checked"]` primary halo + inset shadow.

Plus a shared `@media (prefers-reduced-motion: reduce)` block that disables animation/transition/transform on every animated `-20r` class and pins the empty-state rings to `opacity: 0.5`.

## Component applications

| File | Class | Target |
| --- | --- | --- |
| `src/components/views/overview.tsx` | `favorite-pill-20r` | Favorite template pill buttons in `FavoriteTemplatesSection` (replaces inline pill classes) |
| `src/components/views/overview.tsx` | `empty-state-icon-20r` | Star icon container in "No favorites yet" empty state (enlarged to h-14 w-14, amber tint preserved via Tailwind utilities) |
| `src/components/recent-templates-row.tsx` | `section-rule-20r` | New `<hr>` between section header and the cards row / empty state |
| `src/components/recent-templates-row.tsx` | `icon-badge-20r` | Clock icon in section header (wrapped in h-8 w-8 rounded-md bg-primary/10 text-primary span) |
| `src/components/views/templates.tsx` | `tab-active-glow-20r` | "Favorites only" filter button when active (added conditionally via `cn()`) |
| `src/components/views/settings.tsx` | `section-rule-20r` | New `<hr>` between `PreferencesSection` and `PreferencesExportImport` |
| `src/components/views/settings.tsx` | `toggle-switch-20r` | Animations toggle `Switch` (via `className` prop) |
| `src/components/smart-recommendations.tsx` | `toast-accent-20r` | High-priority recommendation `Card` (conditional on `rec.priority === 'high'`) |
| `src/components/smart-recommendations.tsx` | `icon-badge-20r` | Sparkles icon in section header (alongside `hero-spotlight-18r`) |
| `src/components/activity-feed-panel.tsx` | `skeleton-shimmer-20r` | "Live" indicator dot (alongside `badge-dot-18r`) |
| `src/components/activity-feed-panel.tsx` | `metric-value-20r` | `visible.length` event count in footer |
| `src/components/preferences-export-import.tsx` | `icon-badge-20r` | Download icon in "Export preferences" section header (wrapped in h-7 w-7 rounded-md bg-primary/10 text-primary span) |
| `src/components/views/compare.tsx` | `metric-value-20r` | `keyMetric.value` in `JobSummaryCard` (replaces `text-primary` + `tabular-nums`) |
| `src/components/views/compare.tsx` | `tab-active-glow-20r` | Each `ToggleGroupItem` (Metrics/Radar/Diff) when active, via `cn()` conditional on `viewMode` |
| `src/components/views/compare.tsx` | `copy-button-20r` | "Copy as JSON" button (via `className` prop) |
| `src/components/views/analytics.tsx` | `metric-value-20r` | KPI card value (alongside `metric-value-glow-15d`, removed redundant `font-semibold tabular-nums`) |
| `src/components/views/analytics.tsx` | `skeleton-shimmer-20r` | KPI value skeleton placeholder in `AnalyticsSkeleton` (alongside `skeleton`) |
| `src/components/layout/sidebar.tsx` | `breadcrumb-link-20r` | "shortcuts" button in footer (replaces `underline` class — chevron `›` added via `::after`, hover underline with offset) |
| `src/components/layout/sidebar.tsx` | `icon-badge-20r` | Brand logo container (alongside `ambient-blob-15d` — adds 1px primary-tinted border + inset shadow on top of existing gradient) |
| `src/components/layout/header.tsx` | `kbd-key-20r` | `⌘K` kbd in search button (replaces inline `rounded border bg-background px-1 py-0.5 font-mono text-[10px] text-muted-foreground` classes) |
| `src/components/layout/header.tsx` | `tab-active-glow-20r` | Active view `h1` title (treats the current view name as the active tab indicator) |

## Design decisions / notable points

- **icon-badge-20r is intentionally minimal** — it only sets `display: inline-flex` + `align-items: center` + `justify-content: center` + `border` + `box-shadow`. It does NOT force dimensions, border-radius, background, or color. This lets it compose cleanly on top of existing containers (sidebar brand logo with gradient bg) AND on fresh wrappers (recent-templates Clock icon, smart-recs Sparkles icon, preferences Download icon — all paired with `bg-primary/10 text-primary rounded-md h-{n} w-{n}` Tailwind utilities).
- **empty-state-icon-20r uses `currentColor` for the ring borders** so the rings inherit the consumer's text color (e.g. amber for the Star empty-state in overview.tsx, primary for a generic empty-state). The class itself only sets the structural frame (display / position / border-radius) — the consumer sets the tinted bg + color via Tailwind utilities.
- **tab-active-glow-20r on header h1** — the header has no real tabs; the h1 view title is the closest "active view indicator". The class adds a 2px primary bottom border + soft glow under the title, treating it as the current tab.
- **toast-accent-20r uses `border-image`** for a real gradient border (not a pseudo-element overlay). On the high-priority recommendation Card, this composes with the existing absolute 4px tone stripe — the gradient border sits at the box edge (0-3px) and the tone stripe overlays inside (3-7px), both visible.
- **skeleton-shimmer-20r on analytics skeleton** — applied alongside the existing `.skeleton` class. Since `skeleton-shimmer-20r` is defined later in the stylesheet, its `background` + `animation` win, giving the placeholder a primary-tinted ease-in-out sweep (vs the base `.skeleton`'s linear muted sweep).
- **skeleton-shimmer-20r on Live indicator dot** — applied alongside `badge-dot-18r`. The shimmer's gradient (with primary tint at 50%) replaces the solid `currentColor` background, making the Live dot subtly pulse with a primary-tinted sweep. Acceptable interpretation of the spec's "OR to the 'Live' indicator dot area".
- **breadcrumb-link-20r on "shortcuts" button** — the sidebar has no real breadcrumb path. The footer "UI · v0.2 · simulated CLI · shortcuts" line is the closest breadcrumb-style trail. Applying the class to the "shortcuts" button adds a `›` chevron (hinting at "click to expand") + hover underline with offset. Replaces the previous `underline` class (which made the button always underlined).
- **copy-button-20r on compare "Copy as JSON" button** — the class adds transition timing + a `[data-state="copied"]` emerald accent. The compare view's `copyDiffJson` handler doesn't currently set `data-state="copied"` (no success-state flash), but the class is ready for that future enhancement. For now it just adds smooth color transitions.
- **metric-value-20r is font-size-agnostic** — the class sets `font-variant-numeric: tabular-nums`, `font-weight: 600`, and the gradient text. The consumer sets the font-size (e.g. `text-2xl` for KPI values, `text-lg` for compare keyMetric, default for activity-feed count).

## Verification

- `bun run lint` → 0 errors, 0 warnings.
- `npx tsc --noEmit` → 3 pre-existing errors only (all in unrelated files: `examples/websocket/server.ts`, `skills/image-edit/scripts/image-edit.ts`, `skills/stock-analysis-skill/src/analyzer.ts`). ZERO new errors in owned files.
- `curl -sI http://localhost:3000/` → `HTTP/1.1 200 OK`.
- `agent-browser` QA: opened Overview (verified "No favorites yet" empty state with `empty-state-icon-20r` Star icon), navigated to Templates (clicked "Favorites only" filter — `tab-active-glow-20r` applied when active), Settings (verified `section-rule-20r` divider + `toggle-switch-20r` on Animations Switch — toggled twice, switch responded correctly), Compare (selected 2 jobs, verified `tab-active-glow-20r` on the active Diff tab + `copy-button-20r` on "Copy as JSON" button + `metric-value-20r` on keyMetric value after switching to Metrics tab), Analytics (verified KPI values render with gradient text). `agent-browser errors` → empty. `agent-browser console` → only HMR/Fast Refresh logs, zero warnings/errors.
- 8 screenshots saved to `/home/z/my-project/download/round20-d-qa-*.png`.

## Files modified (12)

1. `src/app/globals.css` — APPEND-only (lines 2071–2352, +282 lines). No existing utility class block touched.
2. `src/components/views/overview.tsx`
3. `src/components/recent-templates-row.tsx`
4. `src/components/views/templates.tsx`
5. `src/components/views/settings.tsx`
6. `src/components/smart-recommendations.tsx`
7. `src/components/activity-feed-panel.tsx`
8. `src/components/preferences-export-import.tsx`
9. `src/components/views/compare.tsx`
10. `src/components/views/analytics.tsx`
11. `src/components/layout/sidebar.tsx`
12. `src/components/layout/header.tsx`

## Constraints respected

- NO blue/indigo colors — all gradients use `var(--primary)` (emerald), `var(--chart-1)` (emerald), `var(--chart-2)` (teal), `var(--chart-4)` (amber), `var(--muted-foreground)`, `oklch(0.65 0.16 145)` (emerald for copy-button success), `var(--border)`, `var(--background)`, `var(--foreground)`, `var(--muted)`, `currentColor`. Zero blue/indigo.
- APPEND-only to globals.css — the existing `-14d`/`-14e`/`-15d`/`-16e`/`-17r`/`-18r`/`-19r` blocks are untouched.
- 1-3 polish touches per file — surgical applications only. Most files got 2 applications; preferences-export-import got 1 (icon-badge-20r on Download section icon — no copy button exists in this file).
- Did NOT touch any file owned by other agents: `views/jobs.tsx` (20-b), `command-palette.tsx` (20-c), `lib/export-utils.ts` (20-c), `job-report-export.tsx` (20-c), `lib/job-meta.ts` (20-b), `hooks/use-job-meta.ts` (20-b), `job-tags-notes.tsx`.
