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

// ---------------------------------------------------------------------------
// Tree-view helpers (Task 23-b Feature 1)
// ---------------------------------------------------------------------------

/**
 * A node in a hierarchical view of a flat DiffEntry list. Built by
 * `buildDiffTree` from the flat dotted-path entries produced by
 * `diffJsonPayloads`.
 *
 *  - `key` is the local segment name (e.g. `"contig_str"` or `"[0]"`).
 *  - `path` is the full dotted path (e.g. `"contigmap.contig_str"`).
 *  - `status` is the entry's own status for leaf nodes, or the "worst"
 *    descendant status for internal nodes (so a collapsed parent can show a
 *    colored badge summarizing its subtree).
 *  - `leftValue`/`rightValue`/`leftType`/`rightType` are the entry's data for
 *    leaf nodes. For internal nodes without their own entry, types are
 *    derived (`"object"` or `"array"`) and values are `undefined`.
 *  - `children` is the recursive subtree. Empty for leaves.
 *  - `isLeaf` is `true` when the node has no children (scalar value or
 *    type-changed row).
 */
export interface DiffTreeNode {
  key: string;
  path: string;
  status: DiffStatus;
  leftValue: unknown;
  rightValue: unknown;
  leftType: string;
  rightType: string;
  children: DiffTreeNode[];
  isLeaf: boolean;
}

/** Internal: trie node used while building. */
interface DiffTrieNode {
  segment: string;
  path: string;
  entry: DiffEntry | null;
  children: Map<string, DiffTrieNode>;
}

/** Status severity ranking — higher = worse. Used to pick "worst descendant". */
const STATUS_RANK: Record<DiffStatus, number> = {
  equal: 0,
  'type-changed': 1,
  changed: 2,
  added: 3,
  removed: 4,
};

/**
 * Pick the worst (highest-severity) status from a non-empty list. Returns
 * `'equal'` for an empty list (defensive — should never happen in practice
 * because internal nodes always have at least one descendant).
 */
function worstStatus(statuses: DiffStatus[]): DiffStatus {
  if (statuses.length === 0) return 'equal';
  let worst: DiffStatus = 'equal';
  let worstRank = -1;
  for (const s of statuses) {
    const r = STATUS_RANK[s];
    if (r > worstRank) {
      worst = s;
      worstRank = r;
    }
  }
  return worst;
}

/** Internal: a parsed path segment — either an object key or an array index. */
interface PathSegment {
  /** Raw segment text, e.g. `"contigmap"` or `"[0]"`. */
  raw: string;
  /** True if this segment is an array index like `[0]`. */
  isIndex: boolean;
}

/**
 * Internal: split a dotted path (with optional `[i]` array indices) into
 * segments. Examples:
 *  - `"contigmap.contig_str"` -> `[{raw:"contigmap"}, {raw:"contig_str"}]`
 *  - `"inputs[0].pdb"`        -> `[{raw:"inputs"}, {raw:"[0]", isIndex:true}, {raw:"pdb"}]`
 *  - `""`                     -> `[]` (root-level primitive diff)
 *  - `"length"`               -> `[{raw:"length"}]`
 */
function splitDiffPath(path: string): PathSegment[] {
  const segments: PathSegment[] = [];
  let i = 0;
  while (i < path.length) {
    const ch = path[i];
    if (ch === '.') {
      i++;
      continue;
    }
    if (ch === '[') {
      const end = path.indexOf(']', i);
      if (end === -1) {
        // Malformed — treat the rest as a literal key segment.
        segments.push({ raw: path.slice(i), isIndex: false });
        break;
      }
      segments.push({ raw: path.slice(i, end + 1), isIndex: true });
      i = end + 1;
    } else {
      let end = i;
      while (end < path.length && path[end] !== '.' && path[end] !== '[') {
        end++;
      }
      segments.push({ raw: path.slice(i, end), isIndex: false });
      i = end;
    }
  }
  return segments;
}

/** Internal: join a parent path with a segment, mirroring `splitDiffPath`. */
function joinDiffPath(prefix: string, segment: PathSegment): string {
  if (segment.isIndex) {
    return prefix + segment.raw; // e.g. "inputs" + "[0]" = "inputs[0]"
  }
  return prefix ? `${prefix}.${segment.raw}` : segment.raw;
}

/** Internal: create a fresh empty trie node. */
function newTrieNode(segment: string, path: string): DiffTrieNode {
  return { segment, path, entry: null, children: new Map() };
}

/** Internal: collect all statuses in a subtree (DFS) for "worst descendant". */
function collectSubtreeStatuses(nodes: DiffTreeNode[]): DiffStatus[] {
  const out: DiffStatus[] = [];
  const walk = (ns: DiffTreeNode[]): void => {
    for (const n of ns) {
      out.push(n.status);
      if (n.children.length > 0) walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

/**
 * Internal: convert a trie node into a DiffTreeNode. Recursively converts
 * children. Sorts children so object-key children come first (alphabetical),
 * then array-index children (numeric).
 */
function convertTrieNode(node: DiffTrieNode): DiffTreeNode {
  const childTrieNodes = Array.from(node.children.values()).sort((a, b) => {
    const aIsIdx = a.segment.startsWith('[');
    const bIsIdx = b.segment.startsWith('[');
    if (aIsIdx !== bIsIdx) return aIsIdx ? 1 : -1; // keys before indices
    if (aIsIdx) {
      const aNum = parseInt(a.segment.slice(1, -1), 10);
      const bNum = parseInt(b.segment.slice(1, -1), 10);
      const aN = Number.isNaN(aNum) ? 0 : aNum;
      const bN = Number.isNaN(bNum) ? 0 : bNum;
      return aN - bN;
    }
    return a.segment.localeCompare(b.segment);
  });
  const childNodes = childTrieNodes.map(convertTrieNode);
  const isLeaf = childNodes.length === 0;

  let status: DiffStatus;
  let leftValue: unknown;
  let rightValue: unknown;
  let leftType: string;
  let rightType: string;

  if (node.entry) {
    // The node has its own DiffEntry — use its data.
    status = node.entry.status;
    leftValue = node.entry.left;
    rightValue = node.entry.right;
    leftType = node.entry.leftType;
    rightType = node.entry.rightType;
    // Defensive: if there are also children (rare/never with diffRecursive),
    // bump the status to the worst of self + descendants.
    if (!isLeaf) {
      const childStatuses = collectSubtreeStatuses(childNodes);
      status = worstStatus([status, ...childStatuses]);
    }
  } else {
    // Internal node without its own entry — derive status from descendants.
    const childStatuses = collectSubtreeStatuses(childNodes);
    status = worstStatus(childStatuses);
    leftValue = undefined;
    rightValue = undefined;
    // Derive types: array if any child is an index, else object.
    const hasIndexChild = Array.from(node.children.keys()).some((k) => k.startsWith('['));
    leftType = hasIndexChild ? 'array' : 'object';
    rightType = leftType;
  }

  return {
    key: node.segment,
    path: node.path,
    status,
    leftValue,
    rightValue,
    leftType,
    rightType,
    children: childNodes,
    isLeaf,
  };
}

/**
 * Build a hierarchical tree from a flat list of DiffEntry rows (each with a
 * dotted `key` path). Top-level nodes correspond to the first path segment of
 * each entry; nested nodes correspond to deeper segments.
 *
 * Leaf nodes (no children) carry the entry's own data. Internal nodes carry
 * the "worst descendant" status so a collapsed parent can be color-coded by
 * the most severe change in its subtree.
 *
 * Edge cases:
 *  - Empty input -> empty output.
 *  - A root-level primitive diff (entry with `key === ""`) is wrapped as a
 *    single synthetic top-level leaf node with `key === "(root)"`.
 */
export function buildDiffTree(entries: DiffEntry[]): DiffTreeNode[] {
  const root: DiffTrieNode = newTrieNode('', '');

  for (const entry of entries) {
    const segments = splitDiffPath(entry.key);
    let cur = root;
    let curPath = '';
    for (const seg of segments) {
      curPath = joinDiffPath(curPath, seg);
      let child = cur.children.get(seg.raw);
      if (!child) {
        child = newTrieNode(seg.raw, curPath);
        cur.children.set(seg.raw, child);
      }
      cur = child;
    }
    cur.entry = entry;
  }

  const out: DiffTreeNode[] = Array.from(root.children.values())
    .sort((a, b) => {
      const aIsIdx = a.segment.startsWith('[');
      const bIsIdx = b.segment.startsWith('[');
      if (aIsIdx !== bIsIdx) return aIsIdx ? 1 : -1;
      if (aIsIdx) {
        const aNum = parseInt(a.segment.slice(1, -1), 10);
        const bNum = parseInt(b.segment.slice(1, -1), 10);
        const aN = Number.isNaN(aNum) ? 0 : aNum;
        const bN = Number.isNaN(bNum) ? 0 : bNum;
        return aN - bN;
      }
      return a.segment.localeCompare(b.segment);
    })
    .map(convertTrieNode);

  // If the root itself carries an entry (top-level primitive or type-mismatch
  // diff), wrap it as a synthetic top-level leaf node so it shows up in the
  // tree. In practice this case has no siblings (diffRecursive emits a single
  // leaf at path "" and doesn't recurse), so we prepend it standalone.
  if (root.entry) {
    return [
      {
        key: '(root)',
        path: '',
        status: root.entry.status,
        leftValue: root.entry.left,
        rightValue: root.entry.right,
        leftType: root.entry.leftType,
        rightType: root.entry.rightType,
        children: [],
        isLeaf: true,
      },
      ...out,
    ];
  }

  return out;
}

// ---------------------------------------------------------------------------
// Pipeline diff helpers (Task 23-b Feature 2)
// ---------------------------------------------------------------------------

/**
 * A single stage compared across two saved pipelines. Stages are matched by
 * `title` (case-insensitive).
 *
 *  - `only-left`  : stage exists only in pipeline A.
 *  - `only-right` : stage exists only in pipeline B.
 *  - `model-changed` : stage in both, but `modelType` differs.
 *  - `cli-changed`   : stage in both, same `modelType`, but `cliArgs` differs.
 *  - `identical`     : stage in both, same `modelType` AND same `cliArgs`.
 *
 * `leftInputPayload` / `rightInputPayload` carry the raw JSON strings for
 * stages present in both pipelines (Task 24-b Feature 1). The view layer
 * diffs these inline via `diffJsonPayloads` when the user expands a stage
 * row. For one-sided stages (`only-left` / `only-right`), both are
 * `undefined` because there is nothing to compare.
 */
export interface PipelineStageDiff {
  title: string;
  leftModelType?: string;
  rightModelType?: string;
  leftCliArgs?: string;
  rightCliArgs?: string;
  /** Raw JSON string of the stage's inputPayload on pipeline A (stages present in both only). */
  leftInputPayload?: string;
  /** Raw JSON string of the stage's inputPayload on pipeline B (stages present in both only). */
  rightInputPayload?: string;
  status: 'only-left' | 'only-right' | 'model-changed' | 'cli-changed' | 'identical';
}

/** Summary counts for a pipeline stage diff. */
export interface PipelineDiffSummary {
  /** Stages only in pipeline B (= only-right count). */
  added: number;
  /** Stages only in pipeline A (= only-left count). */
  removed: number;
  /** Stages in both with differing modelType OR cliArgs. */
  changed: number;
  /** Stages in both with identical modelType AND cliArgs. */
  identical: number;
}

/** Result of `diffPipelines` — the per-stage rows + summary counts. */
export interface PipelineDiffResult {
  stages: PipelineStageDiff[];
  summary: PipelineDiffSummary;
}

/**
 * Structural shape of a pipeline stage as accepted by `diffPipelines`. This
 * is a superset-compatible subset of the `PipelineStage` interface exported
 * by the Pipeline Builder view — we only require the fields we actually
 * compare, and treat `inputPayload` as optional (Task 24-b Feature 1).
 */
export interface PipelineStageInput {
  title: string;
  modelType: string;
  cliArgs: string;
  /** Optional raw JSON string — when present on both sides, surfaced on the diff row. */
  inputPayload?: string;
}

/**
 * Compare two saved pipelines' stage lists. Stages are matched by `title`
 * (case-insensitive, first occurrence wins on duplicates within a side).
 *
 *  - Matched title + same modelType + same cliArgs -> `identical`.
 *  - Matched title + different modelType           -> `model-changed`.
 *  - Matched title + same modelType + diff cliArgs -> `cli-changed`.
 *  - Title only in left  -> `only-left`.
 *  - Title only in right -> `only-right`.
 *
 * For stages present in both pipelines, the raw `inputPayload` JSON strings
 * are surfaced on the row (Task 24-b Feature 1) so the view layer can diff
 * them inline via `diffJsonPayloads`. One-sided stages carry no inputPayload.
 *
 * Stages render in left's order first, then right-only stages in right's
 * order (mirrors `diffMetrics` / `diffOutputFiles`).
 *
 * The `left`/`right` parameter shape is structural (a subset of the
 * `PipelineSpec` interface exported by the Pipeline Builder view) so this
 * helper stays decoupled from the view layer.
 */
export function diffPipelines(
  left: { name: string; stages: PipelineStageInput[] },
  right: { name: string; stages: PipelineStageInput[] },
): PipelineDiffResult {
  const rightByTitle = new Map<
    string,
    { modelType: string; cliArgs: string; inputPayload?: string }
  >();
  for (const s of right.stages) {
    const key = (s.title ?? '').toLowerCase();
    if (!rightByTitle.has(key)) {
      rightByTitle.set(key, {
        modelType: s.modelType,
        cliArgs: s.cliArgs,
        inputPayload: s.inputPayload,
      });
    }
  }

  const seenKeys = new Set<string>();
  const out: PipelineStageDiff[] = [];

  // Pass 1: walk left's order — emit identical/model-changed/cli-changed/only-left.
  for (const s of left.stages) {
    const key = (s.title ?? '').toLowerCase();
    if (seenKeys.has(key)) continue; // dedupe within left
    seenKeys.add(key);
    const r = rightByTitle.get(key);
    if (r) {
      const modelSame = s.modelType === r.modelType;
      const cliSame = s.cliArgs === r.cliArgs;
      out.push({
        title: s.title,
        leftModelType: s.modelType,
        rightModelType: r.modelType,
        leftCliArgs: s.cliArgs,
        rightCliArgs: r.cliArgs,
        // Surface raw inputPayload strings for both sides so the view can
        // diff them inline. Only carried for matched stages — one-sided
        // stages have nothing to compare.
        leftInputPayload: s.inputPayload,
        rightInputPayload: r.inputPayload,
        status: modelSame ? (cliSame ? 'identical' : 'cli-changed') : 'model-changed',
      });
    } else {
      out.push({
        title: s.title,
        leftModelType: s.modelType,
        leftCliArgs: s.cliArgs,
        status: 'only-left',
      });
    }
  }

  // Pass 2: walk right's order — emit only-right for unseen titles.
  for (const s of right.stages) {
    const key = (s.title ?? '').toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push({
      title: s.title,
      rightModelType: s.modelType,
      rightCliArgs: s.cliArgs,
      status: 'only-right',
    });
  }

  const summary: PipelineDiffSummary = { added: 0, removed: 0, changed: 0, identical: 0 };
  for (const r of out) {
    if (r.status === 'only-right') summary.added += 1;
    else if (r.status === 'only-left') summary.removed += 1;
    else if (r.status === 'model-changed' || r.status === 'cli-changed') summary.changed += 1;
    else summary.identical += 1;
  }

  return { stages: out, summary };
}
