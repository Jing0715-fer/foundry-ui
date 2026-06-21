# Task 23-b — Job Diff tree view toggle + "diff two saved pipelines" mode

**Agent:** full-stack-developer
**Task:** Add a Flat/Tree toggle to the Job Diff input-payload section (with collapse/expand) AND add a "diff two saved pipelines" mode alongside the existing "compare two jobs" mode.

## Files modified (owned by this task)

1. `src/lib/job-diff.ts` (627 → 1031 lines, +404):
   - NEW `DiffTreeNode` interface.
   - NEW `buildDiffTree(entries: DiffEntry[]): DiffTreeNode[]` pure helper — builds a hierarchical trie from flat dotted-path entries, with "worst descendant" status propagation (removed > added > changed > type-changed > equal). Handles object keys, array indices (`[0]`), and the root-level primitive edge case (wraps as a synthetic `(root)` leaf node).
   - NEW `PipelineStageDiff` / `PipelineDiffSummary` / `PipelineDiffResult` interfaces.
   - NEW `diffPipelines(left, right)` pure helper — matches stages by title (case-insensitive), classifies each as `only-left` / `only-right` / `model-changed` / `cli-changed` / `identical`, returns per-stage rows + summary counts. Structural parameter type (subset of `PipelineSpec`) so it stays decoupled from the view layer.
   - Internal helpers: `splitDiffPath`, `joinDiffPath`, `worstStatus`, `newTrieNode`, `convertTrieNode`, `collectSubtreeStatuses`, plus the `STATUS_RANK` constant and `PathSegment` / `DiffTrieNode` internal interfaces.

2. `src/components/views/job-diff.tsx` (1230 → 2059 lines, +829):
   - NEW imports: `ChevronRight`, `ChevronDown`, `Folder`, `FolderOpen`, `File`, `Workflow` from lucide-react; `useAppStore` from `@/lib/store`; `type PipelineSpec` from `@/components/views/pipeline-builder`; `buildDiffTree`, `diffPipelines`, and 4 new types from `@/lib/job-diff`.
   - MODIFIED `PayloadDiffSection` — added optional `title`/`description`/`leftLabel`/`rightLabel`/`emptyText`/`cardClassName` props (default to job-specific strings) and a new local `diffMode: 'flat' | 'tree'` state. Header now includes a small segmented Flat/Tree toggle (active = `bg-primary/10 text-primary`, inactive = `text-muted-foreground`). When `tree`, renders `<DiffTreeRenderer>` instead of the flat list.
   - NEW `DiffTreeRenderer` — memoizes `buildDiffTree(entries)`, holds a `Set<string>` of expanded paths in local state, renders top-level nodes via `DiffTreeRow`. Empty state mirrors the flat list.
   - NEW `DiffTreeRow` (recursive dispatcher), `LeafTreeRow` (leaf at depth < 6), `InternalTreeRow` (collapsible folder row with chevron + folder/folder-open icon + status badge + child count), `FlatLeafRow` (depth-capped row showing the full dotted path). Indentation via `treeIndentStyle(depth)` = `0.75rem + depth * 1.5rem`. Depth cap at 6 levels — deeper nodes render as flat leaf rows + their descendants flat.
   - NEW localStorage helpers (mirror pipeline-builder.tsx keys): `PIPELINE_SAVED_PREFIX`, `PIPELINE_SAVED_INDEX_KEY`, `listSavedPipelines()`, `loadSavedPipeline(name)`. SSR-safe.
   - NEW `PipelineSelect` — saved-pipeline-name dropdown (mirrors `JobSelect` shape, Workflow icon prefix).
   - NEW `PipelineSummaryRow` — 4-card summary (Stages added/removed/changed/identical) using the existing `SummaryStat` + `stat-grid-22r`.
   - NEW `PIPELINE_STAGE_STATUS_META` + `PIPELINE_STAGE_ROW_22R` — per-status styling maps reusing the Round 22-c `-22r` row-polish classes.
   - NEW `truncateCliArgs` helper (60-char ellipsis with full string on hover via `title`).
   - NEW `PipelineStagesDiffSection` — 5-column grid (Stage title | A model | A cliArgs | B model | B cliArgs) with color-coded rows.
   - NEW `PipelinesDiffMode` — full pipeline-comparison mode. Hydrates saved names on mount + on window focus (so a pipeline saved in another tab/view shows up without manual refresh). Default-selects first two saved pipelines. Computes `diffPipelines(specA, specB)` for the stage diff and `diffJsonPayloads(JSON.stringify(specA, null, 2), JSON.stringify(specB, null, 2))` for the full-spec JSON diff (rendered via the SAME `PayloadDiffSection` with pipeline-specific wording). Friendly empty state with "Open Pipeline Builder" button (calls `useAppStore.getState().setActiveView('pipeline')`) when no saved pipelines exist.
   - MODIFIED `JobDiffView` — added a top-level `mode: 'jobs' | 'pipelines'` state (default `'jobs'`) and a two-segment mode toggle in the header (next to the H1). When `pipelines`, renders `<PipelinesDiffMode />`; when `jobs`, renders the existing jobs UI (unchanged). Updated the loading-state subtitle and the main subtitle to mention both modes.

## Files NOT touched (per task constraints)

- `src/components/views/pipeline-builder.tsx` — only READ to learn the saved-pipelines localStorage pattern (`foundry:pipelines:index` + `foundry:pipeline:{name}`) and the `PipelineSpec` interface shape.
- `src/app/globals.css` (owned by 23-c).
- `src/components/views/jobs.tsx` (owned by 23-a).
- All other view files, layout, store, page.tsx, API routes.

## Verification

- `bun run lint` → **0 errors, 0 warnings** (exit 0).
- `npx tsc --noEmit` → **0 new errors** in job-diff files. Only the 3 pre-existing errors remain in non-core files (`examples/websocket/server.ts`, `skills/image-edit/scripts/image-edit.ts`, `skills/stock-analysis-skill/src/analyzer.ts`).
- Dev server: HTTP 200 with fast (3ms) incremental compile after first build; no errors in `dev.log`.
- agent-browser end-to-end QA (with two test pipelines injected via localStorage):
  - **Mode toggle**: "COMPARE TWO JOBS" / "COMPARE TWO PIPELINES" buttons both render; clicking switches modes; aria-pressed correctly reflects active mode.
  - **Empty state**: With zero saved pipelines, "No saved pipelines yet" + "Open Pipeline Builder" button renders.
  - **Pipeline selectors**: Two `<Select>` dropdowns populate from saved pipelines; default to first two.
  - **Pipeline summary**: 4 cards (Stages added=1, removed=1, changed=1, identical=0) render correctly for the test data.
  - **Stages diff**: 5-column table with 3 rows (Design backbone → CLI changed; Inverse fold → Only-A; Fold structure → Only-B) color-coded per status.
  - **Full spec JSON diff (flat)**: 17 fields rendered with dotted paths (`stages[0].cliArgs`, `stages[1].modelType`, etc.).
  - **Full spec JSON diff (tree)**: Clicking TREE renders the hierarchical view with collapsible internal nodes — `stages` (Changed, 2 children) → `[0]` (Changed, 7 children) → leaf rows (`cliArgs` Changed, `id` Equal, etc.). Chevron toggles expand/collapse correctly. Array indices `[0]`/`[1]` recognized and rendered as internal nodes. Worst-descendant status propagation verified (parent `stages` shows "Changed" because its children contain Changed leaves).
  - **Flat/Tree toggle in jobs mode**: Also works — `aria-pressed` flips correctly between FLAT and TREE buttons.
  - **Back-to-jobs toggle**: Clicking "COMPARE TWO JOBS" returns to the existing jobs UI with no state leakage.

## Stage Summary

- 2 existing files modified, 0 new files created, 0 new CSS classes added (reused existing `-22r` and `stat-grid-22r` from Round 22-c).
- Both features shipped behind additive props/state — no existing behavior changed when the user stays in the default "Compare two jobs" mode with the default "Flat" toggle.
- `PayloadDiffSection` is now reusable for any JSON-payload diff (jobs OR pipelines) via its optional title/description/labels props.
- `diffPipelines` uses structural typing on its parameter so the lib stays decoupled from the Pipeline Builder view's `PipelineSpec` export.
- Lint: PASS (0/0). TypeScript: 0 new errors. Dev server: clean compile.

## Unresolved issues / risks

- **Pipeline localStorage keys are duplicated** between `pipeline-builder.tsx` (owner: 23-a) and `job-diff.tsx` (this task). I chose to define local constants (`PIPELINE_SAVED_PREFIX`, `PIPELINE_SAVED_INDEX_KEY`) rather than import them from pipeline-builder, because pipeline-builder doesn't currently export them and the task forbids modifying it. If 23-a ever changes the keys (unlikely — they've been stable since Round 15), this file's constants must be updated to match. A future round could export these constants from a shared lib module to eliminate the duplication.
- **Tree depth cap is hard-coded at 6** — deeper nodes render as flat leaf rows using their full dotted path (their descendants also render flat). This avoids runaway indentation but means a deeply-nested payload shows mixed indentation past level 6. The user can switch to Flat mode for a uniform view. A future enhancement could add a "Expand all" / "Collapse all" button.
- **Tree expanded-state is not persisted** — switching to Flat and back to Tree collapses all nodes (state is held in `DiffTreeRenderer`, which unmounts when Flat is active). A future round could lift the expanded-paths Set up to `PayloadDiffSection` to persist across Flat/Tree toggles.
- **Pipeline spec JSON diff includes timestamps** — `createdAt` and `updatedAt` will almost always show as "Changed" between two pipelines (since they're set on save). This is by design (the spec says "full-spec JSON diff"), but a future round could add a toggle to exclude timestamp fields from the diff.
- **No "Save pipeline" shortcut from the Job Diff view** — if the user has zero saved pipelines, they must navigate to the Pipeline Builder, save a pipeline, then come back. The "Open Pipeline Builder" button in the empty state covers this flow, but a future round could add an inline "Save current pipeline as..." form.
- **Pipeline stages diff doesn't compare `inputPayload`** — only `modelType` and `cliArgs` per stage. The full-spec JSON diff below does cover `inputPayload` differences, so the user can drill down there. A future round could add an inputPayload-diff column or a per-stage expandable detail.
