'use client';

import * as React from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { downloadJobReport } from '@/lib/export-utils';
import type { Job } from '@/lib/types';

/**
 * Small outline button that downloads a self-contained Markdown report for the
 * given job (see `jobToMarkdown` in `src/lib/export-utils.ts` for the format).
 *
 * Mounted in the Job detail header by the main agent (Phase 2 wiring). This
 * component is intentionally self-contained: it only needs a `Job` and the
 * `downloadJobReport` browser-side helper.
 */
export function JobReportExport({ job }: { job: Job }) {
  const handle = React.useCallback(() => {
    try {
      downloadJobReport(job);
      toast.success(`Report downloaded: ${job.id}-report.md`);
    } catch (e) {
      toast.error('Failed to generate report');
    }
  }, [job]);
  return (
    <Button variant="outline" size="sm" onClick={handle} className="btn-press-16e">
      <FileDown className="mr-1.5 h-3.5 w-3.5" />
      Report
    </Button>
  );
}

export default JobReportExport;
