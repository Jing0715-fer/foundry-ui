/**
 * CSV / JSON export utilities — shared by the Jobs and Analytics views.
 *
 * All download helpers are browser-only (they touch `document`, `URL`, and
 * `Blob`). They are safe to call from event handlers in client components;
 * each one guards with `typeof window !== 'undefined'` so it no-ops if it
 * ever ends up running on the server (e.g. during SSR of a page that uses
 * these utils directly).
 */

import type { Job, JobResult } from '@/lib/types';

// ---------------------------------------------------------------------------
// Filename helpers
// ---------------------------------------------------------------------------

/**
 * Format a Date as `YYYY-MM-DD-HHmm` (local time) for use in download
 * filenames. Kept local (not ISO) so a user exporting at 3pm sees "1500"
 * rather than a UTC-offset value that might look like "tomorrow".
 */
export function exportTimestamp(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}-${hh}${mm}`;
}

/**
 * Build a timestamped filename like `foundry-jobs-2025-09-18-1430.csv`.
 * `ext` should be `'csv'` or `'json'` (without leading dot).
 */
export function exportFilename(prefix: string, ext: 'csv' | 'json'): string {
  return `${prefix}-${exportTimestamp()}.${ext}`;
}

// ---------------------------------------------------------------------------
// CSV serialization (RFC 4180-ish)
// ---------------------------------------------------------------------------

/**
 * Escape a single CSV cell value. Strings are wrapped in double quotes iff
 * they contain a comma, double-quote, CR, or LF. Embedded double-quotes are
 * doubled (`"` → `""`). Dates are emitted as ISO strings. Objects/arrays are
 * serialized with `JSON.stringify` and then quoted (so a payload containing
 * newlines/commas doesn't break the surrounding row).
 */
function escapeCSVCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s: string;
  if (typeof value === 'string') {
    s = value;
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    s = String(value);
  } else if (value instanceof Date) {
    s = value.toISOString();
  } else {
    try {
      s = JSON.stringify(value) ?? String(value);
    } catch {
      s = String(value);
    }
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Build a CSV string from a list of row objects. Column order is taken from
 * the keys of the FIRST row. Empty input → empty string. Each row's values
 * are looked up by header name (missing keys are emitted as empty cells).
 *
 * The output uses `\n` row separators (no trailing newline) — Excel/Sheets
 * and Numbers all handle this. A leading BOM is intentionally NOT prepended;
 * we set `charset=utf-8` on the Blob and modern spreadsheets detect it.
 */
function rowsToCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  // Preserve insertion order of keys from the first row; collect any extra
  // keys from later rows so we don't silently drop data.
  const seen = new Set<string>();
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }
  const lines: string[] = [];
  lines.push(headers.map(escapeCSVCell).join(','));
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCSVCell(row[h])).join(','));
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Download primitive (Blob + invisible anchor)
// ---------------------------------------------------------------------------

/** Trigger a browser download of `content` with the given filename + mime. */
function downloadBlob(filename: string, content: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Give the browser a tick to actually dispatch the download before we
  // revoke the object URL. 0ms timeout pushes it past the current task.
  setTimeout(() => {
    if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(url);
    }
  }, 0);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generate and download a CSV file from a list of row objects. Column
 * headers come from the keys of the first row. Empty `rows` produces an
 * empty file (still triggers a download — callers should check first).
 */
export function downloadCSV(filename: string, rows: Record<string, unknown>[]): void {
  downloadBlob(filename, rowsToCSV(rows), 'text/csv;charset=utf-8;');
}

/**
 * Serialize `data` to pretty-printed JSON (2-space indent) and trigger a
 * `.json` download. Non-circular only — caller's responsibility.
 */
export function downloadJSON(filename: string, data: unknown): void {
  downloadBlob(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8;');
}

/**
 * Flatten a `Job[]` into a CSV string. The column order matches the spec:
 * `id, modelType, title, status, progress, createdAt, completedAt, outDir,
 * cliArgs, inputPayload`. `inputPayload` and `cliArgs` are emitted as
 * (possibly multi-line) strings — they're properly quoted so embedded
 * commas/newlines don't break the row.
 */
export function jobsToCSV(jobs: Job[]): string {
  const rows: Record<string, unknown>[] = jobs.map((j) => ({
    id: j.id,
    modelType: j.modelType,
    title: j.title,
    status: j.status,
    progress: j.progress,
    createdAt: j.createdAt,
    completedAt: j.completedAt ?? '',
    outDir: j.outDir,
    cliArgs: j.cliArgs,
    inputPayload: j.inputPayload,
  }));
  return rowsToCSV(rows);
}

/**
 * Convert a `{ label, value }[]` metric list (the shape used by
 * `JobResult.metrics`) into a two-column CSV string.
 */
export function metricsToCSV(metrics: { label: string; value: string | number }[]): string {
  const rows: Record<string, unknown>[] = metrics.map((m) => ({
    label: m.label,
    value: m.value,
  }));
  return rowsToCSV(rows);
}

// ---------------------------------------------------------------------------
// Markdown report (Task 20-c)
// ---------------------------------------------------------------------------

/**
 * Format a byte count into a human-readable string (B / KB / MB / GB). Used by
 * the Markdown report when listing output file sizes.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Escape a string for safe use inside a Markdown table cell. Pipes (`|`) are
 * escaped as `\|` so they don't break the column layout; newlines are replaced
 * with `<br>` so a multi-line value stays on one row.
 */
function escapeMdTableCell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

/**
 * Try to parse `value` as JSON and pretty-print it with 2-space indent. If the
 * input isn't valid JSON, return the original string unchanged. Used for both
 * the Input Payload section (job.inputPayload is a JSON string) and the Result
 * section (job.result may arrive as a JSON-encoded string in some API shapes).
 */
function tryPrettyJson(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

/**
 * Coerce `job.result` (which is typed as `JobResult | null` but may arrive as
 * a JSON string at runtime depending on the API path) into a `JobResult`
 * object, or `null` if it can't be parsed.
 */
function coerceResult(result: JobResult | string | null | undefined): JobResult | null {
  if (!result) return null;
  if (typeof result === 'string') {
    try {
      const parsed = JSON.parse(result);
      return parsed && typeof parsed === 'object' ? (parsed as JobResult) : null;
    } catch {
      return null;
    }
  }
  return result;
}

/**
 * Build a self-contained Markdown report for a single job. Intended for
 * download via {@link downloadJobReport} (or for clipboard / share flows).
 *
 * Sections (in order):
 *  1. `# {title}` H1
 *  2. Metadata table (model type, status, progress %, created/started/completed ISO)
 *  3. Output directory (fenced code block)
 *  4. `## CLI Arguments` — fenced ```ini
 *  5. `## Input Payload` — fenced ```json (pretty-printed)
 *  6. `## Result` (only if `job.result`):
 *     - `### Summary`
 *     - `### Metrics` — Markdown table (Metric | Value | Hint)
 *     - `### Output Files` — bulleted list with name, kind, formatted size
 *     - `### Sequences` (only if present) — one `#### {label}` subsection per
 *       sequence, each with a fenced ```fasta block (`>{label}\n{sequence}`)
 *  7. `## Output Structure` (only if `job.outputStructure`) — fenced code block
 *  8. `## Logs` — fenced ```text block (or "_(no logs yet)_" if empty)
 *  9. Footer — horizontal rule + `Generated by Foundry UI · {ISO timestamp}`
 */
export function jobToMarkdown(job: Job): string {
  const lines: string[] = [];

  // 1. Title
  lines.push(`# ${job.title}`);
  lines.push('');

  // 2. Metadata table
  lines.push('| Field | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Model type | ${escapeMdTableCell(job.modelType)} |`);
  lines.push(`| Status | ${escapeMdTableCell(job.status)} |`);
  lines.push(`| Progress | ${job.progress}% |`);
  lines.push(`| Created | ${escapeMdTableCell(job.createdAt)} |`);
  lines.push(`| Started | ${escapeMdTableCell(job.startedAt ?? '—')} |`);
  lines.push(`| Completed | ${escapeMdTableCell(job.completedAt ?? '—')} |`);
  lines.push('');

  // 3. Output directory
  lines.push('**Output directory:**');
  lines.push('');
  lines.push('```');
  lines.push(job.outDir);
  lines.push('```');
  lines.push('');

  // 4. CLI Arguments
  lines.push('## CLI Arguments');
  lines.push('');
  lines.push('```ini');
  lines.push(job.cliArgs);
  lines.push('```');
  lines.push('');

  // 5. Input Payload
  lines.push('## Input Payload');
  lines.push('');
  lines.push('```json');
  lines.push(tryPrettyJson(job.inputPayload));
  lines.push('```');
  lines.push('');

  // 6. Result (only if present)
  const result = coerceResult(job.result);
  if (result) {
    lines.push('## Result');
    lines.push('');

    // 6a. Summary
    lines.push('### Summary');
    lines.push('');
    lines.push(result.summary || '_No summary available._');
    lines.push('');

    // 6b. Metrics table
    lines.push('### Metrics');
    lines.push('');
    if (Array.isArray(result.metrics) && result.metrics.length > 0) {
      lines.push('| Metric | Value | Hint |');
      lines.push('| --- | --- | --- |');
      for (const m of result.metrics) {
        const label = escapeMdTableCell(String(m.label ?? ''));
        const value = escapeMdTableCell(String(m.value ?? ''));
        const hint = escapeMdTableCell(m.hint ? String(m.hint) : '—');
        lines.push(`| ${label} | ${value} | ${hint} |`);
      }
      lines.push('');
    } else {
      lines.push('_No metrics._');
      lines.push('');
    }

    // 6c. Output Files
    lines.push('### Output Files');
    lines.push('');
    if (Array.isArray(result.outputFiles) && result.outputFiles.length > 0) {
      for (const f of result.outputFiles) {
        const name = String(f.name ?? 'unknown');
        const kind = String(f.kind ?? 'file');
        const size = formatBytes(Number.isFinite(f.sizeBytes) ? f.sizeBytes : 0);
        lines.push(`- ${name} (${kind}, ${size})`);
      }
      lines.push('');
    } else {
      lines.push('_No output files._');
      lines.push('');
    }

    // 6d. Sequences (only if present)
    if (Array.isArray(result.sequences) && result.sequences.length > 0) {
      lines.push('### Sequences');
      lines.push('');
      for (const seq of result.sequences) {
        const label = String(seq.label ?? 'sequence');
        lines.push(`#### ${label}`);
        lines.push('');
        if (seq.description) {
          lines.push(seq.description);
          lines.push('');
        }
        lines.push('```fasta');
        lines.push(`>${label}`);
        lines.push(seq.sequence ?? '');
        lines.push('```');
        lines.push('');
      }
    }
  }

  // 7. Output Structure (only if present)
  if (job.outputStructure) {
    lines.push('## Output Structure');
    lines.push('');
    lines.push('```');
    lines.push(job.outputStructure);
    lines.push('```');
    lines.push('');
  }

  // 8. Logs
  lines.push('## Logs');
  lines.push('');
  if (job.logs && job.logs.trim().length > 0) {
    lines.push('```text');
    lines.push(job.logs);
    lines.push('```');
  } else {
    lines.push('_(no logs yet)_');
  }
  lines.push('');

  // 9. Footer
  lines.push('---');
  lines.push('');
  lines.push(`Generated by Foundry UI · ${new Date().toISOString()}`);

  return lines.join('\n');
}

/**
 * Generate a Markdown report for `job` and trigger a browser download as
 * `{job.id}-report.md`. No-ops outside the browser (SSR safe).
 */
export function downloadJobReport(job: Job): void {
  downloadBlob(`${job.id}-report.md`, jobToMarkdown(job), 'text/markdown;charset=utf-8;');
}
