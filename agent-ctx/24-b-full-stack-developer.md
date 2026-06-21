# Task 24-b — Job Diff: per-stage inputPayload diff + Exclude timestamps toggle + tree expanded-state persistence

Agent: full-stack-developer
Round: 24
Task ID: 24-b

## Files owned (modified)
- `src/lib/job-diff.ts` (1031 → 1071 lines, +40)
- `src/components/views/job-diff.tsx` (2064 → 2327 lines, +263)

## Features delivered

### Feature 1: Per-stage inputPayload diff in pipelines mode
- Extended `PipelineStageDiff` interface in `src/lib/job-diff.ts` to carry optional `leftInputPayload?: string` and `rightInputPayload?: string`.
- Added new `PipelineStageInput` interface (structural shape with optional `inputPayload`) and widened `diffPipelines()` parameter type to accept it. For stages present in both pipelines, the raw inputPayload JSON strings are surfaced on the diff row.
- In `src/components/views/job-diff.tsx`, added new `StageInputPayloadDiff` component: compact 4-column inline diff (path | A value | B value | status badge). Handles 4 cases: both undefined → "Input payloads identical"; only one defined → "Only in A"/"Only in B" badge + raw JSON; both defined & all equal → "Input payloads identical"; both defined with diffs → flat list of non-equal entries (filtered for compactness).
- Updated `PipelineStagesDiffSection` to track expanded stage titles in `Set<string>` state. Added a chevron button (`ChevronRight` with `motion-safe:transition-transform` + `rotate-90` when expanded) at the start of each stage title cell, only for stages present in BOTH pipelines with at least one defined inputPayload. One-sided stages (`only-left`/`only-right`) have no chevron. Expanded row renders below the stage row with matching colored left border.

### Feature 2: "Exclude timestamps" toggle for pipeline spec JSON diff
- Added `stripTimestamps(spec: unknown): unknown` helper inline in `job-diff.tsx` (NOT in `job-diff.ts` — keeps the lib pure of view concerns). Recursively strips `createdAt`/`updatedAt` keys from objects and arrays.
- Added `excludeTimestamps: boolean` state in `PipelinesDiffMode` (default `true` — exclude by default since timestamps are noise).
- Added `headerExtra?: React.ReactNode` prop to `PayloadDiffSection`, rendered after the Flat/Tree toggle in the CardTitle.
- Passed a shadcn `Switch` + "Exclude timestamps" label via `headerExtra`. The switch has `aria-label="Exclude timestamps from diff"`.
- When `excludeTimestamps === true`, `stripTimestamps()` is applied to both pipeline specs before `diffJsonPayloads()`. Toggle immediately re-renders (state change).

### Feature 3: Persist tree expanded-state across Flat/Tree toggles
- Moved `expandedPaths: Set<string>` state from `DiffTreeRenderer` up to `PayloadDiffSection`.
- `PayloadDiffSection` passes `expanded` + `onTogglePath` down to `DiffTreeRenderer` as props.
- `DiffTreeRenderer` is now a controlled component (no internal state for expanded paths).
- Verified: switching Flat→Tree→Flat preserves previously-expanded nodes.

## Verification

### Lint
- `cd /home/z/my-project && bun run lint` → 0 errors, 0 warnings (exit code 0).

### TypeScript
- `cd /home/z/my-project && npx tsc --noEmit` → 3 pre-existing errors only (examples/websocket/server.ts, skills/image-edit/scripts/image-edit.ts, skills/stock-analysis-skill/src/analyzer.ts). 0 NEW errors introduced.

### agent-browser QA
- Navigated to Job Diff view.
- Jobs mode: verified all 5 diff sections present (Input payload diff, CLI args diff, Result metrics diff, Output files diff; Sequences diff correctly hidden because neither RF3 fold nor RFD3NA design jobs produce sequences). Flat/Tree toggle present.
- Injected 2 test pipelines into localStorage (Test Pipeline A with 3 stages: Design binder/Fold binder/Inverse fold; Test Pipeline B with 3 stages: Design binder/Fold binder/Extra MPNN step — the first two have differing/identical inputPayloads respectively, the third differs by title).
- Pipelines mode:
  - Summary cards correct: Stages added 1, removed 1, changed 0, identical 2.
  - Stages diff table: 4 rows. "Design binder" and "Fold binder" have chevrons (both in pipelines). "Inverse fold" (Only-A) and "Extra MPNN step" (Only-B) have NO chevrons.
  - Expanded "Design binder" → inline diff shows 2 changed fields (contig_str, num_designs) with target_pdb correctly filtered out (equal).
  - Expanded "Fold binder" → "Input payloads identical." message (both inputPayloads are equal).
  - "Exclude timestamps" switch visible, default ON. Diff shows 22 fields (no createdAt/updatedAt).
  - Toggled switch OFF → diff shows 24 fields with createdAt/updatedAt rows visible.
  - Toggled switch back ON → diff back to 22 fields, no timestamp rows.
- Tree persistence:
  - Switched full-spec JSON diff to Tree mode. Expanded "stages" folder, then "[0]" folder. Recorded state: 4 folders visible, 2 expanded.
  - Switched to Flat mode (verified flatPressed=true).
  - Switched back to Tree mode. Verified: 4 folders visible, SAME 2 expanded ("stages", "[0]"). Persistence confirmed.
- Cleaned up test pipelines from localStorage after testing.
- Screenshots saved:
  - `/home/z/my-project/download/round24-qa/jobdiff-pipelines-stages.png` (pipelines mode stages table)
  - `/home/z/my-project/download/round24-qa/jobdiff-tree-persistence.png` (tree mode with persisted expanded nodes)
- dev.log: clean compilation, all HTTP 200, no errors.

## Deviations from spec
- None. All 3 features implemented as specified.

## Line counts
- `src/lib/job-diff.ts`: 1031 → 1071 lines (+40, under 1300 limit)
- `src/components/views/job-diff.tsx`: 2064 → 2327 lines (+263, under 2400 limit)
