/**
 * Pure helpers for deep-diffing two JSON payloads and CLI arg strings.
 *
 * Used by the Job Diff view (`src/components/views/job-diff.tsx`) to
 * compute a structured side-by-side comparison of two jobs' inputPayload
 * (JSON) and cliArgs (whitespace-separated tokens).
 *
 * Also includes match-by-label helpers for diffing two completed jobs'
 * result surfaces: `metrics`, `outputFiles`, and `sequences`. These power
 * the three result-side diff sections added after the CLI args diff.
 *
 * All functions are pure (no side effects, no I/O) so they can be
 * unit-tested in isolation and safely memoized at the call site.
 */

import type { JobResult } from '@/lib/types';

/** Status of a single diff entry — drives row styling in the UI. */
export type DiffStatus = 'equal' | 'added' | 'removed' | 'changed' | 'type-changed';

/** A single row in a deep diff between two JSON payloads. */
export interface DiffEntry {
  /** Dotted key path, e.g. `contigmap.contig_str` or `inputs[0].pdb`. */
  key: string;
  /** Type name of the left value (`undefined` for added rows). */
  leftType: string;
  /** Type name of the right value (`undefined` for removed rows). */
  rightType: string;
  /** Raw left value (unknown — JSON.parse result). */
  left: unknown;
  /** Raw right value (unknown — JSON.parse result). */
  right: unknown;
  /** Diff status — drives row border color. */
  status: DiffStatus;
}

/** Counts of each diff status, for the summary card row. */
export interface DiffSummary {
  added: number;
  removed: number;
  changed: number;
  typeChanged: number;
  equal: number;
}

/**
 * Return a short type name for a JSON-parsed value. We deliberately avoid
 * `typeof`'s quirks (e.g. `null` is `object`) and use a stricter scheme:
 *  - `null` -> "null"
 *  - arrays -> "array"
 *  - plain objects -> "object"
 *  - everything else -> typeof result
 */
export function typeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Deep equality check via JSON.stringify. Sufficient for JSON-parsed values
 * (no functions / symbols / circular refs). Both undefined values are equal.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    // Should never happen for JSON-parsed values, but guard against weirdness.
    return a === b;
  }
}

/**
 * Recursively diff two parsed JSON values and push DiffEntry rows into `out`.
 *
 * - For plain objects: iterate over the union of keys (sorted for stable
 *   ordering), recurse into keys present in both, or emit added/removed
 *   entries for keys present in only one side.
 * - For arrays: compare index-by-index up to the longer length. Trailing
 *   indices on the longer side become added/removed entries. If lengths
 *   differ, we emit a synthetic `[length]` row noting the mismatch.
 * - For primitives (or mismatched types): emit a single leaf entry.
 */
function diffRecursive(
  left: unknown,
  right: unknown,
  path: string,
  out: DiffEntry[],
): void {
  const lt = typeName(left);
  const rt = typeName(right);

  // Type mismatch -> single type-changed leaf (no recursion).
  if (lt !== rt) {
    out.push({
      key: path,
      leftType: lt,
      rightType: rt,
      left,
      right,
      status: 'type-changed',
    });
    return;
  }

  // Both null or both primitives -> compare for equality.
  if (lt !== 'array' && lt !== 'object') {
    out.push({
      key: path,
      leftType: lt,
      rightType: rt,
      left,
      right,
      status: deepEqual(left, right) ? 'equal' : 'changed',
    });
    return;
  }

  // Both arrays -> index-by-index comparison + length mismatch note.
  if (lt === 'array') {
    const la = left as unknown[];
    const ra = right as unknown[];
    const max = Math.max(la.length, ra.length);
    for (let i = 0; i < max; i++) {
      const childPath = `${path}[${i}]`;
      const lItem = i < la.length ? la[i] : undefined;
      const rItem = i < ra.length ? ra[i] : undefined;
      if (i >= la.length) {
        out.push({
          key: childPath,
          leftType: 'undefined',
          rightType: typeName(rItem),
          left: undefined,
          right: rItem,
          status: 'added',
        });
      } else if (i >= ra.length) {
        out.push({
          key: childPath,
          leftType: typeName(lItem),
          rightType: 'undefined',
          left: lItem,
          right: undefined,
          status: 'removed',
        });
      } else {
        diffRecursive(lItem, rItem, childPath, out);
      }
    }
    // If lengths differ, surface it as an explicit synthetic row so the
    // summary "changed" count captures the structural mismatch.
    if (la.length !== ra.length) {
      out.push({
        key: `${path}.length`,
        leftType: 'number',
        rightType: 'number',
        left: la.length,
        right: ra.length,
        status: 'changed',
      });
    }
    return;
  }

  // Both plain objects -> union of keys, sorted for stable ordering.
  const lo = left as Record<string, unknown>;
  const ro = right as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(lo), ...Object.keys(ro)])).sort();
  for (const key of keys) {
    const childPath = path ? `${path}.${key}` : key;
    const hasL = Object.prototype.hasOwnProperty.call(lo, key);
    const hasR = Object.prototype.hasOwnProperty.call(ro, key);
    if (hasL && !hasR) {
      out.push({
        key: childPath,
        leftType: typeName(lo[key]),
        rightType: 'undefined',
        left: lo[key],
        right: undefined,
        status: 'removed',
      });
    } else if (!hasL && hasR) {
      out.push({
        key: childPath,
        leftType: 'undefined',
        rightType: typeName(ro[key]),
        left: undefined,
        right: ro[key],
        status: 'added',
      });
    } else {
      diffRecursive(lo[key], ro[key], childPath, out);
    }
  }
}

/**
 * Parse two JSON strings and return a flat list of DiffEntry rows.
 *
 * Robustness:
 *  - Empty strings are treated as `null` (so two empty payloads are "equal").
 *  - Invalid JSON on either side returns a single 'changed' entry whose
 *    `left`/`right` carry the raw string (so the UI can still display it).
 *  - Top-level primitives (not object/array) produce a single row at path "".
 */
export function diffJsonPayloads(leftStr: string, rightStr: string): DiffEntry[] {
  const leftTrimmed = (leftStr ?? '').trim();
  const rightTrimmed = (rightStr ?? '').trim();

  let leftVal: unknown = null;
  let rightVal: unknown = null;
  let leftErr: string | null = null;
  let rightErr: string | null = null;

  if (leftTrimmed) {
    try {
      leftVal = JSON.parse(leftTrimmed);
    } catch (e) {
      leftErr = (e as Error).message;
    }
  }
  if (rightTrimmed) {
    try {
      rightVal = JSON.parse(rightTrimmed);
    } catch (e) {
      rightErr = (e as Error).message;
    }
  }

  // If either side failed to parse, surface as a single 'changed' entry
  // carrying the raw text (the UI will render it as a <pre>).
  if (leftErr || rightErr) {
    return [
      {
        key: leftErr && rightErr ? '<invalid JSON on both sides>' : leftErr ? '<invalid JSON on Job A>' : '<invalid JSON on Job B>',
        leftType: leftErr ? 'parse-error' : typeName(leftVal),
        rightType: rightErr ? 'parse-error' : typeName(rightVal),
        left: leftErr ? leftStr : leftVal,
        right: rightErr ? rightStr : rightVal,
        status: 'changed',
      },
    ];
  }

  const out: DiffEntry[] = [];
  diffRecursive(leftVal, rightVal, '', out);
  return out;
}

/** CLI args diff — set operations over whitespace-split tokens. */
export interface CliArgsDiff {
  left: string[];
  right: string[];
  common: string[];
  leftOnly: string[];
  rightOnly: string[];
}

/**
 * Split two CLI arg strings on whitespace and compute set operations.
 *
 * - `left` / `right`: the raw split tokens (deduplicated, order preserved).
 * - `common`: tokens present in BOTH (preserves left's order).
 * - `leftOnly` / `rightOnly`: set differences (preserves each side's order).
 *
 * We use string equality (not key=value parsing) so this stays simple and
 * agnostic to the underlying CLI grammar — a future enhancement could parse
 * `key=value` pairs and compare values per key.
 */
export function diffCliArgs(left: string, right: string): CliArgsDiff {
  const split = (s: string): string[] => {
    const trimmed = (s ?? '').trim();
    if (!trimmed) return [];
    // Match runs of non-whitespace (handles spaces, tabs, newlines).
    const tokens = trimmed.match(/\S+/g) ?? [];
    // Dedupe while preserving insertion order.
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of tokens) {
      if (!seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    }
    return out;
  };

  const leftArr = split(left);
  const rightArr = split(right);

  const rightSet = new Set(rightArr);
  const leftSet = new Set(leftArr);

  const common: string[] = [];
  const leftOnly: string[] = [];
  for (const t of leftArr) {
    if (rightSet.has(t)) common.push(t);
    else leftOnly.push(t);
  }
  const rightOnly = rightArr.filter((t) => !leftSet.has(t));

  return { left: leftArr, right: rightArr, common, leftOnly, rightOnly };
}

/**
 * Tally DiffEntry rows by status. Used by the summary card row in the UI.
 * `type-changed` is counted separately (not folded into `changed`).
 */
export function summarizeDiff(entries: DiffEntry[]): DiffSummary {
  const summary: DiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    typeChanged: 0,
    equal: 0,
  };
  for (const e of entries) {
    switch (e.status) {
      case 'added':
        summary.added += 1;
        break;
      case 'removed':
        summary.removed += 1;
        break;
      case 'changed':
        summary.changed += 1;
        break;
      case 'type-changed':
        summary.typeChanged += 1;
        break;
      case 'equal':
        summary.equal += 1;
        break;
    }
  }
  return summary;
}

// ---------------------------------------------------------------------------
// Result-surface diff helpers (metrics / outputFiles / sequences)
// ---------------------------------------------------------------------------

/** A single metric (label-value pair) compared across two jobs' results. */
export interface MetricDiff {
  /** Metric label, matched case-insensitively across the two sides. */
  label: string;
  /** Job A's metric value (null if the metric only exists in Job B). */
  leftValue: string | null;
  /** Job B's metric value (null if the metric only exists in Job A). */
  rightValue: string | null;
  /** Optional hint for Job A's value. */
  leftHint?: string;
  /** Optional hint for Job B's value. */
  rightHint?: string;
  status: 'equal' | 'changed' | 'only-left' | 'only-right';
}

/**
 * Match metrics across two jobs' results by `label` (case-insensitive) and
 * produce a row per union-of-labels.
 *
 *  - Matched labels with string-equal values -> `equal`.
 *  - Matched labels with differing values -> `changed`.
 *  - Labels only in left -> `only-left`.
 *  - Labels only in right -> `only-right`.
 *
 * Labels are rendered in the order: left's original order (preserving the
 * designer's intent), followed by right-only labels in right's order.
 */
export function diffMetrics(
  left: JobResult['metrics'] | undefined | null,
  right: JobResult['metrics'] | undefined | null,
): MetricDiff[] {
  const leftArr = left ?? [];
  const rightArr = right ?? [];

  // Build a case-insensitive lookup of right's metrics, but keep track of
  // the original right labels so we can preserve their casing on render.
  const rightByKey = new Map<string, { value: string; hint?: string; originalLabel: string }>();
  for (const m of rightArr) {
    const key = (m.label ?? '').toLowerCase();
    // First occurrence wins (mirrors left's behavior below).
    if (!rightByKey.has(key)) {
      rightByKey.set(key, { value: m.value, hint: m.hint, originalLabel: m.label });
    }
  }

  const seenKeys = new Set<string>();
  const out: MetricDiff[] = [];

  // Pass 1: walk left's order; emit equal/changed/only-left.
  for (const m of leftArr) {
    const key = (m.label ?? '').toLowerCase();
    if (seenKeys.has(key)) continue; // dedupe within left
    seenKeys.add(key);
    const r = rightByKey.get(key);
    if (r) {
      out.push({
        label: m.label,
        leftValue: m.value,
        rightValue: r.value,
        leftHint: m.hint,
        rightHint: r.hint,
        status: m.value === r.value ? 'equal' : 'changed',
      });
    } else {
      out.push({
        label: m.label,
        leftValue: m.value,
        rightValue: null,
        leftHint: m.hint,
        status: 'only-left',
      });
    }
  }

  // Pass 2: walk right's order; emit only-right for unseen keys.
  for (const m of rightArr) {
    const key = (m.label ?? '').toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push({
      label: m.label,
      leftValue: null,
      rightValue: m.value,
      rightHint: m.hint,
      status: 'only-right',
    });
  }

  return out;
}

/** A single output file compared across two jobs' results. */
export interface OutputFileDiff {
  /** File name — matched exactly across the two sides. */
  name: string;
  /** File kind in Job A (undefined if the file only exists in Job B). */
  leftKind?: string;
  /** File kind in Job B (undefined if the file only exists in Job A). */
  rightKind?: string;
  /** File size in bytes in Job A. */
  leftSize?: number;
  /** File size in bytes in Job B. */
  rightSize?: number;
  status: 'equal' | 'changed' | 'only-left' | 'only-right';
  /** rightSize - leftSize, only present when both sizes are known. */
  sizeDelta?: number;
}

/**
 * Match output files across two jobs' results by `name` and produce a row
 * per union-of-names.
 *
 *  - Matched name + same kind + same size -> `equal`.
 *  - Matched name but kind or size differ -> `changed` (with sizeDelta).
 *  - Names only in left -> `only-left`. Only in right -> `only-right`.
 *
 * Names are rendered in left's order first, then right-only names in right's
 * order (mirroring `diffMetrics`).
 */
export function diffOutputFiles(
  left: JobResult['outputFiles'] | undefined | null,
  right: JobResult['outputFiles'] | undefined | null,
): OutputFileDiff[] {
  const leftArr = left ?? [];
  const rightArr = right ?? [];

  const rightByName = new Map<string, { kind: string; sizeBytes: number }>();
  for (const f of rightArr) {
    if (!rightByName.has(f.name)) {
      rightByName.set(f.name, { kind: f.kind, sizeBytes: f.sizeBytes });
    }
  }

  const seenNames = new Set<string>();
  const out: OutputFileDiff[] = [];

  for (const f of leftArr) {
    if (seenNames.has(f.name)) continue;
    seenNames.add(f.name);
    const r = rightByName.get(f.name);
    if (r) {
      const sameKind = f.kind === r.kind;
      const sameSize = f.sizeBytes === r.sizeBytes;
      const status: OutputFileDiff['status'] =
        sameKind && sameSize ? 'equal' : 'changed';
      out.push({
        name: f.name,
        leftKind: f.kind,
        rightKind: r.kind,
        leftSize: f.sizeBytes,
        rightSize: r.sizeBytes,
        status,
        sizeDelta: r.sizeBytes - f.sizeBytes,
      });
    } else {
      out.push({
        name: f.name,
        leftKind: f.kind,
        leftSize: f.sizeBytes,
        status: 'only-left',
      });
    }
  }

  for (const f of rightArr) {
    if (seenNames.has(f.name)) continue;
    seenNames.add(f.name);
    out.push({
      name: f.name,
      rightKind: f.kind,
      rightSize: f.sizeBytes,
      status: 'only-right',
    });
  }

  return out;
}

/** A single sequence (label + sequence string) compared across two jobs. */
export interface SequenceDiff {
  /** Sequence label, matched exactly across the two sides. */
  label: string;
  /** Job A's sequence string (null if the label only exists in Job B). */
  leftSequence: string | null;
  /** Job B's sequence string (null if the label only exists in Job A). */
  rightSequence: string | null;
  /** Optional description for Job A's sequence. */
  leftDescription?: string;
  /** Optional description for Job B's sequence. */
  rightDescription?: string;
  status: 'equal' | 'changed' | 'only-left' | 'only-right';
  /**
   * Hamming distance (count of positions where characters differ) when both
   * sequences are present and have the same length. Undefined when lengths
   * differ or when the row is one-sided.
   */
  hammingDistance?: number;
}

/**
 * Compute the Hamming distance between two equal-length strings — i.e. the
 * count of positions where characters differ. Returns `null` if the lengths
 * differ (Hamming distance is undefined for unequal lengths).
 */
export function computeHammingDistance(a: string, b: string): number | null {
  if (a.length !== b.length) return null;
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) count += 1;
  }
  return count;
}

/**
 * Match sequences across two jobs' results by `label` and produce a row per
 * union-of-labels.
 *
 *  - Matched label + identical sequence -> `equal`.
 *  - Matched label + differing sequence -> `changed` (with `hammingDistance`
 *    populated if lengths are equal, otherwise undefined).
 *  - Labels only in left -> `only-left`. Only in right -> `only-right`.
 *
 * Labels are rendered in left's order first, then right-only labels in
 * right's order.
 */
export function diffSequences(
  left: JobResult['sequences'] | undefined | null,
  right: JobResult['sequences'] | undefined | null,
): SequenceDiff[] {
  const leftArr = left ?? [];
  const rightArr = right ?? [];

  const rightByLabel = new Map<string, { sequence: string; description?: string }>();
  for (const s of rightArr) {
    if (!rightByLabel.has(s.label)) {
      rightByLabel.set(s.label, { sequence: s.sequence, description: s.description });
    }
  }

  const seenLabels = new Set<string>();
  const out: SequenceDiff[] = [];

  for (const s of leftArr) {
    if (seenLabels.has(s.label)) continue;
    seenLabels.add(s.label);
    const r = rightByLabel.get(s.label);
    if (r) {
      const same = s.sequence === r.sequence;
      const hamming = same ? undefined : computeHammingDistance(s.sequence, r.sequence) ?? undefined;
      out.push({
        label: s.label,
        leftSequence: s.sequence,
        rightSequence: r.sequence,
        leftDescription: s.description,
        rightDescription: r.description,
        status: same ? 'equal' : 'changed',
        hammingDistance: hamming,
      });
    } else {
      out.push({
        label: s.label,
        leftSequence: s.sequence,
        rightSequence: null,
        leftDescription: s.description,
        status: 'only-left',
      });
    }
  }

  for (const s of rightArr) {
    if (seenLabels.has(s.label)) continue;
    seenLabels.add(s.label);
    out.push({
      label: s.label,
      leftSequence: null,
      rightSequence: s.sequence,
      rightDescription: s.description,
      status: 'only-right',
    });
  }

  return out;
}
