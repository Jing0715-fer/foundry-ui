// Module-level pending-job-detail helper.
//
// When a user clicks "View job" in the Pipeline Builder, we want to navigate
// them to the Jobs view AND have the Jobs view automatically open the detail
// panel for that specific job. Because the Jobs view is mounted fresh on
// navigation, we stash the target job id in a module-level variable here, and
// the Jobs view (in a future round) can call `consumePendingJobDetail()` on
// mount to read — and clear — the pending id.
//
// This file is intentionally framework-agnostic (no React, no Next.js) so it
// can be imported from anywhere — client components, event handlers, etc.

let pendingJobId: string | null = null;

export function setPendingJobDetail(jobId: string | null): void {
  pendingJobId = jobId;
}

export function consumePendingJobDetail(): string | null {
  const id = pendingJobId;
  pendingJobId = null;
  return id;
}
