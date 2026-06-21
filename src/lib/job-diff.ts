/**
 * Pure helpers for deep-diffing two JSON payloads and CLI arg strings.
 *
 * Used by the Job Diff view (`src/components/views/job-diff.tsx`) to
 * compute a structured side-by-side comparison of two jobs' inputPayload
 * (JSON) and cliArgs (whitespace-separated tokens).
 *
 * All functions are pure (no side effects, no I/O) so they can be
 * unit-tested in isolation and safely memoized at the call site.
 */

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
