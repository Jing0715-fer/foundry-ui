# Task 21-a — Job Diff view (16th view)

## Task summary
Added a NEW 16th view "Job Diff" comparing two jobs' inputPayload JSON + cliArgs string side-by-side with a structured deep-diff. Distinct from the existing Compare Jobs view (which compares high-level metrics).

## Files created
- `src/lib/job-diff.ts` (333 lines) — pure deep-diff helpers
  - `DiffEntry`, `DiffStatus`, `DiffSummary`, `CliArgsDiff` interfaces
  - `typeName(value)` — stricter than `typeof` (null -> "null", arrays -> "array")
  - `diffJsonPayloads(leftStr, rightStr): DiffEntry[]` — JSON.parse with graceful fallback to a single 'changed' entry carrying the raw text on parse error; recursive union-of-keys object diff (sorted for stable ordering), index-by-index array diff with synthetic `[length]` row on length mismatch, primitive deep-equality via JSON.stringify
  - `diffCliArgs(left, right): CliArgsDiff` — whitespace-split + dedupe + set operations (common/leftOnly/rightOnly) preserving left's order
  - `summarizeDiff(entries): DiffSummary` — tallies added/removed/changed/typeChanged/equal counts
- `src/components/views/job-diff.tsx` (610 lines) — the JobDiffView component
  - 'use client', H1 "Job Diff" + subtitle, animate-fade-in-up on outer container
  - Two `<Select>` dropdowns side-by-side (Job A primary ring, Job B chart-3 ring), populated from `useJobs()` (imported from `@/components/shared/hooks` — matching compare.tsx pattern)
  - Default to the two most recently COMPLETED jobs (fallback to two most recent overall) on first jobs-list arrival — one-shot via useRef guard
  - "Swap A ↔ B" button (ArrowLeftRight icon) below the selects, disabled until both are selected
  - Active-selection summary strip showing both jobs' ModelTypeBadge + title
  - Three empty states: (1) no jobs at all; (2) jobs exist but neither selected → "Select two jobs above to see their diff" with GitCompare icon; (3) loading state with RefreshCw spinner
  - After both selected, three vertical sections:
    1. SummaryRow — 5 mini stat cards (Added/Removed/Changed/Type-changed/Equal) with colored borders + bg (emerald/rose/amber/cyan/muted). Responsive: 2 cols mobile, 3 sm, 5 lg
    2. PayloadDiffSection (Card) — 2-col grid (Job A | Job B) of DiffRow entries. Status-colored border-l-2, key path monospace, status Badge chip, values as `<code>` for primitives or `<pre>` JSON.stringify for objects/arrays. `max-h-96 overflow-y-auto`. Identical-payloads empty state shows green Check + "Input payloads are identical"
    3. CliArgsDiffSection (Card) — 3-col layout (Common / Only in A / Only in B) on md+. Each col has title, count Badge, wrapped flex of `<code>` chips with status-colored borders
  - All diff computations memoized via React.useMemo
  - No `any` types; no emojis; uses cn() for conditional classes; uses existing shadcn/ui components throughout

## Files modified
- `src/lib/store.ts` (+1 line) — added `| 'jobdiff'` to AppView union (now 16 entries; 'jobdiff' is the 16th after 'resources')
- `src/app/page.tsx` (+2 lines) — JobDiffView import + VALID_VIEWS entry + conditional render
- `src/components/layout/sidebar.tsx` (+2 lines) — GitCompare import (after FlaskConical) + Job Diff nav entry in Workspace group AFTER `compare` (sits between Compare Jobs and Timeline)
- `src/components/layout/header.tsx` (+1 line) — added `jobdiff: { title: 'Job Diff', subtitle: 'Field-by-field comparison of two jobs' config' }` entry to the `VIEW_TITLES: Record<AppView, ...>` map. **Required for type correctness**: adding 'jobdiff' to the AppView union would break TypeScript otherwise (Record<AppView, X> requires all union members as keys). header.tsx was NOT on the forbidden list (only views/ files were), so this surgical fix was in scope.

## Verification
- `bun run lint` → 0 errors, 0 warnings (clean)
- `npx tsc --noEmit` → 3 pre-existing errors in non-core files (examples/websocket/server.ts, skills/image-edit/scripts/image-edit.ts, skills/stock-analysis-skill/src/analyzer.ts — all out of scope, untouched). 0 new errors in any owned file
- `curl http://localhost:3000/` → HTTP 200 OK in 102ms (compile: 5ms, render: 97ms)
- dev.log shows continuous successful polling (GET /api/jobs 200) with no compile errors after the changes

## Constraints respected
- NO blue/indigo (used emerald/rose/amber/cyan/muted for status colors — cyan is teal-family, not blue)
- NO emojis in code or UI
- NO `any` types
- Used cn() from '@/lib/utils' for conditional classes
- Used existing shadcn/ui components (Card, Select, Badge, Button)
- Used `useJobs` from '@/components/shared/hooks' (matching compare.tsx pattern)
- animate-fade-in-up applied to outer container (class verified to exist in globals.css line 180)
- Did NOT touch any forbidden files (pipeline-builder.tsx, globals.css, the 8 views owned by 21-c, the 6 already-customized views)
- Did NOT touch any files owned by sibling subagents (21-b, 21-c)

## Notes for sibling agents
- The AppView union in src/lib/store.ts now has 16 entries (ends with `'jobdiff'`). Any `Record<AppView, X>` maps elsewhere in the codebase that don't yet have a `jobdiff` key will now fail TypeScript — but I checked header.tsx (the only Record<AppView, X> I could find via grep) and added the missing entry. If other agents add new `Record<AppView, X>` maps, they should include a `jobdiff` key.
- The new view is structurally distinct from the existing Compare Jobs view: Compare Jobs compares high-level RESULT METRICS (radar/table/diff tabs on output metrics); Job Diff compares the INPUT CONFIG (inputPayload JSON deep-diff + cliArgs token set operations). They share the same `useJobs()` data source and ModelTypeBadge UI primitive but otherwise have disjoint code paths.
