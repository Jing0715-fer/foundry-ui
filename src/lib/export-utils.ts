/**
 * CSV / JSON export utilities — shared by the Jobs and Analytics views.
 *
 * All download helpers are browser-only (they touch `document`, `URL`, and
 * `Blob`). They are safe to call from event handlers in client components;
 * each one guards with `typeof window !== 'undefined'` so it no-ops if it
 * ever ends up running on the server (e.g. during SSR of a page that uses
 * these utils directly).
 */

import type { Job } from '@/lib/types';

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
