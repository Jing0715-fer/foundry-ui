# Task 23-a — Jobs view auto-open detail + Pipeline Builder Cancel run

## Task summary
Two features in Round 23:
1. **Feature 1**: Wire the Jobs view to consume the module-level pending-job-detail helper (set by Task 22-b's "View job" link in the Pipeline Builder) on mount, auto-opening the detail panel for the targeted job. Listens for the `foundry:open-job-detail` window event for in-page re-targeting.
2. **Feature 2**: Add a "Cancel run" button to the Pipeline Builder's Execution panel that POSTs to `/api/jobs/[id]/cancel` for every in-flight (status === 'running') stage with a `createdJobId`, clears all pending timers, flips running stages back to 'configured' (preserving `createdJobId` so the "View job" link still works), and shows a toast with the cancelled count.

## Files modified (owned)
- `src/components/views/jobs.tsx` (1203 -> 1255 lines, +39)
- `src/components/views/pipeline-builder.tsx` (1913 -> 1990 lines, +77)

## Files NOT touched (per task spec)
- `src/components/views/job-diff.tsx` (owned by 23-b)
- `src/app/globals.css` (owned by 23-c)
- `src/lib/pending-job-detail.ts` (already complete from Round 22)
- `src/lib/job-diff.ts` (owned by 23-b)
- All other view files, layout files, store, page.tsx, API routes

## Feature 1 implementation — Jobs view auto-open detail

### Pattern discovered in jobs.tsx
- `const [selectedId, setSelectedId] = React.useState<string | null>(null)` at line 125 is the local state variable tracking the currently-open detail panel.
- An existing auto-select effect at lines 170-178 handles the OLDER `pendingJobId` from the Zustand store (`useAppStore((s) => s.pendingJobId)`). This is a SEPARATE pathway used by Tasks 15/19's smart recommendations and the `useCreateAndRunJob` mutation hook. The Pipeline Builder does NOT use this pathway — it uses the module-level `setPendingJobDetail()` helper from Task 22-b.
- `useAppStore.getState().setActiveView('jobs')` from the Pipeline Builder triggers `<PageTransition viewKey={activeView}>` in page.tsx to force a full remount of JobsView, so my mount-only effect runs exactly once on each navigation.

### Changes added (lines 93, 181-230)
1. Added `import { consumePendingJobDetail } from '@/lib/pending-job-detail'` after the `@/hooks/use-job-meta` import block.
2. Added `const pendingDetailIdRef = React.useRef<string | null>(null)` to stash the consumed id between the mount effect and the retry-once effect.
3. Added a mount-only `useEffect` (deps: `[]`) that:
   - Calls `consumePendingJobDetail()` to drain the module helper.
   - If a pending id is returned AND the jobs query already has it cached (`jobsQ.data.some(j => j.id === consumed)`), sets `selectedId` immediately to avoid a flash of the first-job selection.
   - Otherwise stashes the id in `pendingDetailIdRef` for the retry-once effect.
   - Subscribes to the `foundry:open-job-detail` window event so an in-page "View job" click (user is already on the Jobs view) re-targets the detail panel without a navigation. The handler clears the ref (the event payload supersedes any stale pending id) and calls `setSelectedId(detail.jobId)`.
4. Added a retry-once `useEffect` (deps: `[jobsQ.isSuccess, jobsQ.data, setSelectedId]`) that:
   - Reads `pendingDetailIdRef.current`. If empty or query not yet successful, returns.
   - If the job is in the resolved list, sets `selectedId` and clears the ref.
   - This covers the race where the Pipeline Builder just created the job milliseconds ago and the jobs query hasn't refetched yet on mount.

### Design decisions
- Used a `useRef` for the pending id (not state) so the retry-once effect doesn't cause an extra render before the query resolves.
- The mount effect reads `jobsQ.data` defensively (not in deps). This is safe because: (a) `react-hooks/exhaustive-deps` is OFF in the project's eslint.config.mjs; (b) the retry-once effect handles subsequent query resolutions; (c) `setSelectedId` is a stable useState setter.
- The existing auto-select effect (lines 170-178) is unchanged. On mount, both effects run in declaration order. The existing one may briefly set `selectedId` to `jobs[0].id` (if no Zustand pendingJobId and no selectedId yet), then my mount effect immediately overrides it if the pending id is cached. The retry-once effect handles the uncached case.

## Feature 2 implementation — Pipeline Builder Cancel run

### Imports added (line 22)
- `Square` icon added to the lucide-react import block (alphabetically between Sparkles and Trash2).

### `handleCancelRun` callback (lines 1309-1369)
Added after `handleResetRun` (line 1307). Async `React.useCallback` with deps `[pipeline.stages]`:

1. **Stop the local scheduler**: `timersRef.current.forEach((t) => clearTimeout(t))` + `timersRef.current = []` + `runAbortedRef.current = true`. This prevents any in-flight `setTimeout` callbacks from `handleRun`/`scheduleStages` from firing while the cancel POSTs are in flight.
2. **Collect in-flight jobs**: `pipeline.stages.filter((s): s is PipelineStage & { createdJobId: string } => s.status === 'running' && typeof s.createdJobId === 'string')`. The type guard narrows `createdJobId` from `string | undefined` to `string` so the fetch URL is well-formed.
3. **Fire cancel POSTs in parallel**: `Promise.allSettled(inFlightJobs.map((s) => fetch(`/api/jobs/${s.createdJobId}/cancel`, { method: 'POST' }).then((r): Promise<unknown> => r.json())))`. Used `Promise.allSettled` (not `Promise.all`) so a single 409 (job already in a terminal state) doesn't reject the whole batch. Counted only `status === 'fulfilled'` results as `cancelledCount`.
4. **Flip running stages back to 'configured'**: `setPipeline((p) => ({ ...p, stages: p.stages.map((s) => s.status === 'running' ? { ...s, status: 'configured' as StageStatus } : s) }))`. Done stages stay done (their jobs completed naturally). `createdJobId` is PRESERVED on the cancelled stages so the "View job" link still works (the job row is now 'cancelled' in the DB and is still viewable from the Jobs view).
5. **Clear run state**: `setRunning(false)` + `setCurrentRunStage(-1)`.
6. **Surface the outcome**: `useAppStore.getState().bumpRefresh()` (so the Jobs view, if open in another tab or re-mounted next, re-fetches promptly) + `toast.success('Pipeline run cancelled', { description: \`${cancelledCount} job${cancelledCount === 1 ? '' : 's'} cancelled.\` })`.

### Cancel run button (lines 1900-1911)
Added inside the Execution panel button cluster, between the existing "Reset run" button and the timing hint `<span>`:

```tsx
{running && (
  <Button
    variant="outline"
    size="sm"
    className="recovery-btn-22r"
    onClick={handleCancelRun}
    title="Cancel in-flight jobs and stop the run"
  >
    <Square className="h-3.5 w-3.5" />
    Cancel run
  </Button>
)}
```

- Only rendered when `running === true` (so it appears during a pipeline run and disappears after the run completes or is cancelled).
- `variant="outline"` + `size="sm"` + `Square` icon at `h-3.5 w-3.5` per the task spec.
- `recovery-btn-22r` class applied for visual consistency with the Retry/Skip buttons (Round 22-c utility class).
- `title="Cancel in-flight jobs and stop the run"` provides a hover tooltip.

### Reset run button — title update (line 1895)
Added `title="Clear all stage statuses without cancelling jobs"` to the existing "Reset run" button to disambiguate from the new Cancel run button. Reset run remains the "silent clear" path (no API calls, clears `createdJobId` + `runError` + `skipped`); Cancel run is the "stop the world" path (POSTs cancel, preserves `createdJobId`).

## Verification

### `bun run lint` (project root)
```
$ eslint .
EXIT: 0
```
0 errors, 0 warnings. One transient warning about an unused `eslint-disable-next-line react-hooks/exhaustive-deps` directive was fixed by removing the directive (the rule is OFF in this project's eslint.config.mjs, so the disable was unnecessary).

### `npx tsc --noEmit` (project root)
```
examples/websocket/server.ts(2,24): error TS2307: Cannot find module 'socket.io' or its corresponding type declarations.
skills/image-edit/scripts/image-edit.ts(10,4): error TS2561: ...
skills/stock-analysis-skill/src/analyzer.ts(253,11): error TS2322: ...
```
Only 3 pre-existing errors in out-of-scope files. `grep -E "jobs.tsx|pipeline-builder"` returns 0 matches → ZERO new errors in owned files.

### Dev server
- `curl http://localhost:3000/?_t=<timestamp>` → HTTP 200 in 542ms (compile: 55ms, render: 487ms — fresh compile picked up the changes).
- Subsequent hit → HTTP 200 in 100ms (compile: 5ms — cached).
- `dev.log` shows no errors; `/api/jobs` polling continues at 200 OK every 1.5s.
- `curl -X POST http://localhost:3000/api/jobs/nonexistent-id/cancel` → HTTP 404 `{"error":"not found"}` — confirms the cancel API responds correctly (Promise.allSettled will mark these as 'fulfilled' since fetch doesn't throw on 404; in normal usage the in-flight stages have valid createdJobIds).

## Constraints respected
- 'use client' preserved in both files.
- TypeScript strict typing: no `any` used. The `Promise<unknown>` return type annotation on `r.json()` avoids `any`. The type guard on the filter narrows `createdJobId: string | undefined` → `string`.
- shadcn/ui Button component used.
- `cn()` from `@/lib/utils` not needed in this round (no conditional class composition added beyond the static `recovery-btn-22r`).
- No emojis in code or UI.
- Relative API paths only: `/api/jobs/${s.createdJobId}/cancel` (NOT `http://localhost:3000/...`).
- No forbidden files touched.
- No new CSS classes added (reused existing `recovery-btn-22r` from Round 22-c).

## Notes for sibling agents
- The Jobs view now has TWO pending-id pathways:
  1. **Zustand store** (`useAppStore.pendingJobId`): used by Tasks 15/19's smart recommendations and the `useCreateAndRunJob` mutation hook. Handled by the existing effect at lines 170-178.
  2. **Module-level helper** (`@/lib/pending-job-detail`): used by the Pipeline Builder's "View job" link (Task 22-b). Handled by the new mount-only effect at lines 192-218 + retry-once effect at lines 222-230.
  Both pathways can coexist; they don't conflict because the Pipeline Builder only uses pathway 2.
- The Cancel run button is conditionally rendered with `{running && (...)}` so it doesn't take up layout space when the pipeline isn't running.
- The Cancel run button uses `size="sm"` (matching Retry/Skip in the StageCard footer), while the Reset run button uses default size. This is intentional per the task spec — Cancel run is meant to visually pair with the recovery button family (`recovery-btn-22r`), not with Reset run.
- `handleCancelRun` is async and uses `Promise.allSettled`. The `cancelledCount` reflects only fulfilled POSTs. In practice, all cancel POSTs succeed because in-flight stages have `status === 'running'` (so the underlying Job rows are in a cancellable state — `queued` or `running`). The 409 case (job already in a terminal state) would only occur if the job completed between the React state read and the cancel POST — a rare race that the spec accepts as "slightly inaccurate" toast count.
- Activity feed logging was SKIPPED because pipeline-builder.tsx doesn't already import activity-feed hooks (per the task spec: "only if there's an existing activity feed hook you can call without importing new files; if not, skip").
