# Task 22-a — Extend Job Diff view with 3 result-side diff sections

## Task summary
Extended the Job Diff view (created by 21-a) with three new diff sections comparing two completed jobs' result.metrics, result.outputFiles, and result.sequences. Reworked the summary card row to a 2-row layout (input payload + result metrics counts side-by-side).

## Files modified (owned)
- `src/lib/job-diff.ts` (333 -> 627 lines, +294)
- `src/components/views/job-diff.tsx` (610 -> 1191 lines, +581)

## Helpers added to src/lib/job-diff.ts
1. `MetricDiff` interface — { label, leftValue, rightValue, leftHint?, rightHint?, status: 'equal'|'changed'|'only-left'|'only-right' }
2. `diffMetrics(left, right): MetricDiff[]` — case-insensitive label match, left-then-right ordering, defensive null/undefined inputs
3. `OutputFileDiff` interface — { name, leftKind?, rightKind?, leftSize?, rightSize?, status, sizeDelta? }
4. `diffOutputFiles(left, right): OutputFileDiff[]` — exact name match, equal if same name+kind+size, changed otherwise with sizeDelta = rightSize - leftSize
5. `SequenceDiff` interface — { label, leftSequence, rightSequence, leftDescription?, rightDescription?, status, hammingDistance? }
6. `diffSequences(left, right): SequenceDiff[]` — exact label match, equal if identical sequence, changed otherwise with hammingDistance populated when lengths match
7. `computeHammingDistance(a, b): number | null` — null if lengths differ, else count of differing positions

All parameter types accept `JobResult['X'] | undefined | null` so callers can safely pass `job.result?.metrics` etc.

## UI sections added to src/components/views/job-diff.tsx
1. `ResultMetricsDiffSection` — 3-col grid (Label | Job A value+hint | Job B value+hint). Empty-state "Both jobs must be completed to diff result metrics." when !bothHaveResult. Count summary at top.
2. `OutputFilesDiffSection` — 5-col grid (Name | A kind | A size | B kind | B size). Uses formatBytes() from @/lib/export-utils. Size delta shown as amber/green chip with ArrowRight icon, wrapped in Tooltip showing raw byte delta, when changed and sizeDelta != 0.
3. `SequencesDiffSection` — 3-col grid (Label | Job A sequence | Job B sequence). Sequences in <pre> with max-h-32 overflow-y-auto, whitespace-pre-wrap, break-all, font-mono. "hamming N" amber badge + "length differs" cyan badge in Label column. Hidden entirely (returns null) when !bothHaveResult OR !anyHasSequences (per spec, no empty state for the no-sequences case).
4. Reworked `SummaryRow` — now 2-row layout: top row "Input payload" (5 cards: Added/Removed/Changed/Type-changed/Equal) + bottom row "Result metrics" (4 cards: Equal/Changed/Only-A/Only-B) — bottom row skipped when either job has no result. Added MetricSummary interface + summarizeMetricDiff() local helper.
5. Added `RESULT_ROW_META` constant — per-status classes (border, rowBg, leftCellBg, rightCellBg, label) used by all 3 new sections. equal=muted, changed=amber bg, only-left=rose bg on left cell, only-right=emerald bg on right cell.

## Imports added
- lucide-react: FileBox, ListOrdered, Dna, ArrowRight
- @/components/ui/tooltip: Tooltip, TooltipContent, TooltipProvider, TooltipTrigger
- @/lib/export-utils: formatBytes
- @/lib/job-diff: diffMetrics, diffOutputFiles, diffSequences, MetricDiff, OutputFileDiff, SequenceDiff

## Verification
- `bun run lint` -> 0 errors, 0 warnings (clean)
- `npx tsc --noEmit` -> 3 pre-existing errors only (examples/websocket/server.ts, skills/image-edit/scripts/image-edit.ts, skills/stock-analysis-skill/src/analyzer.ts). ZERO new errors. `grep -E "job-diff"` returns empty.
- `curl http://localhost:3000/` -> HTTP 200 in 502ms (compile: 57ms, render: 445ms — fresh compile picked up the changes)
- dev.log shows successful polling (GET /api/jobs 200) with no compile errors

## Constraints respected
- Did NOT touch any forbidden files (pipeline-builder.tsx, globals.css, other views, store, page.tsx, etc.)
- 'use client' preserved
- No `any` types
- No emojis in code or UI
- cn() from @/lib/utils used for all conditional classes
- shadcn/ui components preferred (Card, Badge, Tooltip, Button, Select)
- No blue/indigo (used emerald/rose/amber/cyan/muted — cyan is teal-family for the length-differs badge)
- All diff computations memoized via React.useMemo with proper deps
- max-h-96 overflow-y-auto on all scrollable lists (per UI rules)
- max-h-32 overflow-y-auto on sequence <pre> blocks per spec

## Notes for sibling agents
- The Job Diff view now has 6 diff sections total: SummaryRow (input payload + result metrics) -> PayloadDiffSection -> CliArgsDiffSection -> ResultMetricsDiffSection -> OutputFilesDiffSection -> SequencesDiffSection.
- The result-metrics summary cards share styling tokens with the input-payload cards (emerald/rose/amber/muted) for visual consistency. Only-A is rose (matches "Removed" / "Only in A"), Only-B is emerald (matches "Added" / "Only in B").
- The new helpers accept `JobResult['X'] | undefined | null` parameter types — call sites pass `jobA!.result!.metrics` inside a bothHaveResult guard, or `jobA.result?.sequences` directly.
- AppView union unchanged. No header.tsx/sidebar.tsx/page.tsx changes needed.
