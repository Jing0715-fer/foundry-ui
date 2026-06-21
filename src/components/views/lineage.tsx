'use client';

// =============================================================================
// Job Lineage DAG View
// -----------------------------------------------------------------------------
// Visualizes job-to-job dependencies as a Directed Acyclic Graph (DAG).
// Foundry UI does not persist explicit job→job links, so we INFER lineage from
// job attributes (input payloads, output structures, sequences, outDirs, and
// creation timestamps) via the heuristic rules in `inferLineage`.
//
// All graph rendering is custom SVG — no external graph library. A simple
// physics simulation (repulsion + spring attraction + centering) produces a
// force-directed layout. Hierarchical (top-to-bottom) and radial layouts are
// also available from the toolbar.
// =============================================================================

import * as React from 'react';
import {
  Atom,
  Beaker,
  Boxes,
  Dna,
  FlaskConical,
  Workflow,
  Share2,
  Info,
  Filter,
  RotateCcw,
  Download,
  Network,
  GitFork,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  FileText,
  Layers,
  Maximize2,
  type LucideIcon,
} from 'lucide-react';
import { useJobs } from '@/components/shared/hooks';
import { useAppStore } from '@/lib/store';
import type { Job, JobStatus, ModelType } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ModelTypeBadge, StatusBadge, EmptyState } from '@/components/shared/ui';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// =============================================================================
// Constants & metadata
// =============================================================================

/** Per-model-type chart color (matches the chart-1..5 theme tokens). */
const MODEL_COLOR: Record<ModelType, string> = {
  rfd3: 'var(--chart-1)', // emerald
  rfd3na: 'var(--chart-3)', // purple
  rf3: 'var(--chart-2)', // teal
  protein_mpnn: 'var(--chart-4)', // amber
  ligand_mpnn: 'var(--chart-5)', // orange
  soluble_mpnn: 'var(--chart-4)', // amber (mpnn family)
};

/** Per-model-type icon component (rendered inside SVG nodes). */
const MODEL_ICON: Record<ModelType, LucideIcon> = {
  rfd3: Atom,
  rfd3na: Dna,
  rf3: Boxes,
  protein_mpnn: Workflow,
  ligand_mpnn: Beaker,
  soluble_mpnn: FlaskConical,
};

const MODEL_LABEL: Record<ModelType, string> = {
  rfd3: 'RFD3',
  rfd3na: 'RFD3NA',
  rf3: 'RF3',
  protein_mpnn: 'ProteinMPNN',
  ligand_mpnn: 'LigandMPNN',
  soluble_mpnn: 'SolubleMPNN',
};

/** Edge-kind color + label. Used for edge styling + legend. */
type EdgeKind = 'sequence' | 'backbone' | 'structure' | 'workspace' | 'sequential';

const EDGE_KIND_META: Record<EdgeKind, { color: string; label: string; description: string }> = {
  sequence: {
    color: 'var(--chart-1)', // emerald — sequence-level link (MPNN→RF3)
    label: 'Sequence',
    description: 'RF3 input sequence matches an MPNN job output sequence.',
  },
  backbone: {
    color: 'var(--chart-2)', // teal — backbone-level link (RFD3→MPNN)
    label: 'Backbone',
    description: 'MPNN input_pdb path matches an RFD3 output structure path.',
  },
  structure: {
    color: '#f59e0b', // amber — structure-level link (RFD3→RF3)
    label: 'Structure',
    description: 'RF3 input_pdb path matches an RFD3 output structure path.',
  },
  workspace: {
    color: '#94a3b8', // slate — same workspace parent dir
    label: 'Workspace',
    description: 'Two jobs share the same parent outDir and ran sequentially.',
  },
  sequential: {
    color: 'var(--muted-foreground)', // muted — same model family, close in time
    label: 'Sequential',
    description: 'Two jobs in the same model family created within 60 seconds.',
  },
};

/** Layout algorithm selection. */
type LayoutMode = 'force' | 'hierarchical' | 'radial';

const LAYOUT_LABEL: Record<LayoutMode, string> = {
  force: 'Force-directed',
  hierarchical: 'Hierarchical',
  radial: 'Radial',
};

/** Model-type groups for the "same family" heuristic (Rule 5). */
const MODEL_FAMILY: Record<ModelType, 'design' | 'fold' | 'inverse-fold'> = {
  rfd3: 'design',
  rfd3na: 'design',
  rf3: 'fold',
  protein_mpnn: 'inverse-fold',
  ligand_mpnn: 'inverse-fold',
  soluble_mpnn: 'inverse-fold',
};

/** Canvas dimensions used as the simulation bounds. */
const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 760;

/** Iterations of the physics simulation. ~300 gives a stable layout. */
const SIM_ITERATIONS = 300;

// =============================================================================
// Path / payload parsing helpers
// =============================================================================

/** Safely parse a JSON string, returning {} on failure. */
function parseJSONSafe<T = Record<string, unknown>>(s: string | null | undefined): T {
  if (!s) return {} as T;
  try {
    return JSON.parse(s) as T;
  } catch {
    return {} as T;
  }
}

/** POSIX-style parent dir of a path: "logs/proj/x" → "logs/proj". */
function parentDir(p: string | null | undefined): string {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx < 0 ? '' : norm.slice(0, idx);
}

/** Basename of a path: "logs/proj/x.cif" → "x.cif". */
function basename(p: string | null | undefined): string {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx < 0 ? norm : norm.slice(idx + 1);
}

/** Filename stem (no extension): "model.cif" → "model". */
function fileStem(p: string | null | undefined): string {
  const b = basename(p);
  if (!b) return '';
  const dot = b.lastIndexOf('.');
  return dot < 0 ? b : b.slice(0, dot);
}

/** Normalize a path for comparison: lowercased, forward slashes, no trailing slash. */
function normPath(p: string | null | undefined): string {
  if (!p) return '';
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

/**
 * Decide whether two file paths "match" for lineage purposes.
 * Strategies, in order of decreasing confidence:
 *  1. Exact normalized-path equality.
 *  2. Basename equality (e.g. "outputs/x.pdb" == "logs/x.pdb").
 *  3. Filename-stem equality (e.g. "x.pdb" matches "x.cif").
 */
function pathsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normPath(a);
  const nb = normPath(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (basename(na) === basename(nb)) return true;
  if (fileStem(na) && fileStem(na) === fileStem(nb)) return true;
  return false;
}

/** Extract input_pdb path from an MPNN / RF3 inputPayload. */
function extractInputPdb(job: Job): string {
  const p = parseJSONSafe<Record<string, unknown>>(job.inputPayload);
  const v = p['input_pdb'] ?? p['pdb'] ?? p['inputPdb'] ?? p['input_pdb_path'];
  return typeof v === 'string' ? v : '';
}

/**
 * Extract candidate input sequences from an RF3 inputPayload.
 * Supports {components:[{seq:"..."}, ...]} and {seq:"..."} and {sequence:"..."}.
 */
function extractInputSeqs(job: Job): string[] {
  const p = parseJSONSafe<Record<string, unknown>>(job.inputPayload);
  const out: string[] = [];
  if (typeof p['seq'] === 'string') out.push(p['seq']);
  if (typeof p['sequence'] === 'string') out.push(p['sequence']);
  const comps = p['components'];
  if (Array.isArray(comps)) {
    for (const c of comps) {
      if (c && typeof c === 'object' && 'seq' in c && typeof (c as Record<string, unknown>).seq === 'string') {
        out.push((c as Record<string, string>).seq);
      }
    }
  }
  // Also scan raw payload for FASTA-like / quoted sequences of >20 AA chars.
  // This catches cases where the payload is non-JSON (e.g. "seq=MKTA...").
  const raw = job.inputPayload ?? '';
  const m = raw.match(/[A-Z][A-Z]{19,}/g);
  if (m) out.push(...m);
  // De-dup
  return Array.from(new Set(out));
}

/** Extract the primary output structure path (outputStructure field or first cif/pdb output). */
function extractOutputStructure(job: Job): string {
  if (job.outputStructure) return job.outputStructure;
  const files = job.result?.outputFiles ?? [];
  const f = files.find((x) => x.kind === 'cif' || x.kind === 'pdb');
  return f?.name ?? '';
}

/** Extract all output structure paths (outputStructure + all cif/pdb output files). */
function extractAllOutputStructures(job: Job): string[] {
  const out: string[] = [];
  if (job.outputStructure) out.push(job.outputStructure);
  for (const f of job.result?.outputFiles ?? []) {
    if ((f.kind === 'cif' || f.kind === 'pdb') && f.name) out.push(f.name);
  }
  return out;
}

/** Extract all output sequences (from result.sequences[]). */
function extractOutputSeqs(job: Job): string[] {
  const seqs = job.result?.sequences ?? [];
  return seqs.map((s) => s.sequence).filter((s) => typeof s === 'string' && s.length > 0);
}

/** Sequences match if equal, or one contains the other (handles truncations). */
function seqsMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  // Require at least 20 residue overlap to avoid spurious short matches.
  if (a.length >= 20 && b.length >= 20) {
    if (a.includes(b) || b.includes(a)) return true;
  }
  return false;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(s: number): string {
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const sec = Math.round(s - m * 60);
  if (m < 60) return `${m}m ${sec}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m - h * 60}m`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// =============================================================================
// Lineage inference
// =============================================================================

export interface LineageEdge {
  from: string; // source job id (upstream)
  to: string; // target job id (downstream)
  kind: EdgeKind;
}

export interface LineageResult {
  nodes: Job[];
  edges: LineageEdge[];
}

/**
 * Infer lineage edges between jobs using heuristic rules. See EDGE_KIND_META
 * for a human-readable summary of each kind.
 *
 * The Foundry CLI does not currently persist explicit parent→child job links,
 * so we infer them from job attributes. Rules are applied in order; multiple
 * edges between the same pair (with different kinds) are kept distinct so the
 * visualization can show the strongest inferred relationship.
 */
export function inferLineage(jobs: Job[]): LineageResult {
  const edges: LineageEdge[] = [];
  const seen = new Set<string>();
  const addEdge = (from: string, to: string, kind: EdgeKind) => {
    if (!from || !to || from === to) return;
    const key = `${from}->${to}:${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ from, to, kind });
  };

  // Indices for fast lookup
  const rf3Jobs = jobs.filter((j) => j.modelType === 'rf3');
  const rfd3Jobs = jobs.filter((j) => j.modelType === 'rfd3' || j.modelType === 'rfd3na');
  const mpnnJobs = jobs.filter(
    (j) => j.modelType === 'protein_mpnn' || j.modelType === 'ligand_mpnn' || j.modelType === 'soluble_mpnn',
  );

  // -------------------------------------------------------------------------
  // Rule 1 — SEQUENCE: An RF3 job whose inputPayload contains a sequence that
  //          matches an MPNN job's output sequence → edge MPNN→RF3.
  // -------------------------------------------------------------------------
  // Typical workflow: MPNN inverse-folds a backbone and emits several candidate
  // sequences. The user then copies one of those sequences into an RF3 fold
  // job to validate the structure. We catch this by comparing every RF3 input
  // sequence against every MPNN result.sequences entry.
  for (const rf3 of rf3Jobs) {
    const rf3Seqs = extractInputSeqs(rf3);
    if (rf3Seqs.length === 0) continue;
    for (const mpnn of mpnnJobs) {
      const outSeqs = extractOutputSeqs(mpnn);
      if (outSeqs.length === 0) continue;
      const matched = rf3Seqs.some((a) => outSeqs.some((b) => seqsMatch(a, b)));
      if (matched) addEdge(mpnn.id, rf3.id, 'sequence');
    }
  }

  // -------------------------------------------------------------------------
  // Rule 2 — BACKBONE: An MPNN job whose input_pdb path matches an RFD3
  //          job's output structure path → edge RFD3→MPNN.
  // -------------------------------------------------------------------------
  // Typical workflow: RFD3 designs a backbone and writes a .cif file. The user
  // then runs MPNN with input_pdb=<that .cif path> to design sequences for it.
  // We match on path equality, basename equality, or filename-stem equality
  // (so "model.cif" and "model.pdb" still match).
  for (const mpnn of mpnnJobs) {
    const inPdb = extractInputPdb(mpnn);
    if (!inPdb) continue;
    for (const rfd3 of rfd3Jobs) {
      const outPaths = extractAllOutputStructures(rfd3);
      const matched = outPaths.some((o) => pathsMatch(inPdb, o));
      if (matched) addEdge(rfd3.id, mpnn.id, 'backbone');
    }
  }

  // -------------------------------------------------------------------------
  // Rule 3 — STRUCTURE: An RF3 job whose input_pdb path matches an RFD3
  //          job's output → edge RFD3→RF3.
  // -------------------------------------------------------------------------
  // Typical workflow: RFD3 designs a backbone. The user runs RF3 with
  // input_pdb=<that backbone> to predict its structure as a self-consistency
  // check (a "self-fold"). Same path-matching strategy as Rule 2.
  for (const rf3 of rf3Jobs) {
    const inPdb = extractInputPdb(rf3);
    if (!inPdb) continue;
    for (const rfd3 of rfd3Jobs) {
      const outPaths = extractAllOutputStructures(rfd3);
      const matched = outPaths.some((o) => pathsMatch(inPdb, o));
      if (matched) addEdge(rfd3.id, rf3.id, 'structure');
    }
  }

  // -------------------------------------------------------------------------
  // Rule 4 — WORKSPACE: Two jobs with the same outDir parent dir and
  //          sequential timestamps → edge older→newer.
  // -------------------------------------------------------------------------
  // When a user organizes related jobs into the same parent directory (e.g.
  // "logs/proj1/rfd3_run_a", "logs/proj1/mpnn_run_b"), we infer that the
  // earlier job fed into the later one. "Sequential" here means no other job
  // with the same parent dir was created in between (i.e., the older job is
  // the most-recent prior sibling).
  const byParent = new Map<string, Job[]>();
  for (const j of jobs) {
    const pd = parentDir(j.outDir) || j.outDir;
    if (!pd) continue;
    const arr = byParent.get(pd) ?? [];
    arr.push(j);
    byParent.set(pd, arr);
  }
  for (const [, group] of byParent) {
    if (group.length < 2) continue;
    group.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    for (let i = 1; i < group.length; i++) {
      addEdge(group[i - 1].id, group[i].id, 'workspace');
    }
  }

  // -------------------------------------------------------------------------
  // Rule 5 — SEQUENTIAL: Any two jobs created within 60 seconds of each other
  //          in the same model family → edge older→newer.
  // -------------------------------------------------------------------------
  // Catches rapid-fire follow-up runs within the same family (e.g., two MPNN
  // runs with slightly different sampling temperatures launched back-to-back).
  // "Model family" groups rfd3+rfd3na, all three MPNN variants, and rf3 alone.
  const sorted = [...jobs].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const WINDOW_MS = 60_000;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const ta = new Date(a.createdAt).getTime();
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      const tb = new Date(b.createdAt).getTime();
      const dt = tb - ta;
      if (dt > WINDOW_MS) break; // sorted, so no further matches
      if (MODEL_FAMILY[a.modelType] === MODEL_FAMILY[b.modelType]) {
        addEdge(a.id, b.id, 'sequential');
      }
    }
  }

  return { nodes: jobs, edges };
}

// =============================================================================
// Graph layout algorithms (custom — no external library)
// =============================================================================

interface XY {
  x: number;
  y: number;
}

/**
 * Force-directed layout. Classic Fruchterman–Reingold-style simulation:
 *  - All node pairs repel (Coulomb force ∝ 1/d²).
 *  - Edges attract (spring force ∝ d - k).
 *  - A weak centering force pulls everything toward the canvas midpoint.
 *  - Velocity damps each iteration; an overall "cooling" factor scales steps
 *    so the layout settles rather than oscillates forever.
 *
 * Returns a map of jobId → {x, y}. Runs synchronously; called inside an
 * animation-frame loop in the component so the UI can show a progress bar.
 */
function runForceLayout(
  nodes: Job[],
  edges: LineageEdge[],
  iterations: number,
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
): Map<string, XY> {
  const N = nodes.length;
  const out = new Map<string, XY & { vx: number; vy: number }>();

  if (N === 0) return out as Map<string, XY>;

  // Seed: distribute around a circle so the sim has symmetric starting conditions.
  const seedR = Math.min(width, height) * 0.32;
  nodes.forEach((n, i) => {
    const angle = (i / N) * Math.PI * 2;
    out.set(n.id, {
      x: width / 2 + seedR * Math.cos(angle) + (Math.random() - 0.5) * 16,
      y: height / 2 + seedR * Math.sin(angle) + (Math.random() - 0.5) * 16,
      vx: 0,
      vy: 0,
    });
  });

  const k = Math.sqrt((width * height) / N); // ideal spring length
  const REPULSION = k * k * 1.6;
  const ATTRACTION = 0.05;
  const CENTERING = 0.012;
  const DAMPING = 0.86;
  const MAX_VEL = 40;

  for (let iter = 0; iter < iterations; iter++) {
    const cooling = 1 - iter / iterations;

    // Repulsion (every unordered pair)
    for (let i = 0; i < N; i++) {
      const a = out.get(nodes[i].id)!;
      for (let j = i + 1; j < N; j++) {
        const b = out.get(nodes[j].id)!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          // Snap apart if exactly overlapping to avoid divide-by-zero.
          d2 = 1;
          dx = (Math.random() - 0.5) * 2;
          dy = (Math.random() - 0.5) * 2;
        }
        const d = Math.sqrt(d2);
        const f = REPULSION / d2;
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
    }

    // Attraction (springs along edges)
    for (const e of edges) {
      const a = out.get(e.from);
      const b = out.get(e.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const f = ATTRACTION * (d - k * 1.4);
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // Centering + integration
    for (const n of nodes) {
      const p = out.get(n.id)!;
      p.vx += (width / 2 - p.x) * CENTERING;
      p.vy += (height / 2 - p.y) * CENTERING;
      p.vx *= DAMPING;
      p.vy *= DAMPING;
      const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (v > MAX_VEL) {
        p.vx = (p.vx / v) * MAX_VEL;
        p.vy = (p.vy / v) * MAX_VEL;
      }
      p.x += p.vx * cooling;
      p.y += p.vy * cooling;
    }
  }

  // Strip velocity before returning.
  const result = new Map<string, XY>();
  for (const n of nodes) {
    const p = out.get(n.id)!;
    result.set(n.id, { x: p.x, y: p.y });
  }
  return result;
}

/**
 * Hierarchical layout (top-to-bottom). Compute each node's "rank" as the
 * longest path from any root (a node with no incoming edges), then place
 * nodes in horizontal bands by rank. Within a band, sort by in-degree so the
 * most-connected nodes appear in the center.
 */
function runHierarchicalLayout(
  nodes: Job[],
  edges: LineageEdge[],
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
): Map<string, XY> {
  const out = new Map<string, XY>();
  if (nodes.length === 0) return out;

  const inDeg = new Map<string, number>();
  const adjOut = new Map<string, Set<string>>();
  const adjIn = new Map<string, Set<string>>();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    adjOut.set(n.id, new Set());
    adjIn.set(n.id, new Set());
  }
  for (const e of edges) {
    if (!adjOut.has(e.from) || !adjIn.has(e.to)) continue;
    adjOut.get(e.from)!.add(e.to);
    adjIn.get(e.to)!.add(e.from);
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  // Longest-path layering (Kahn-like with depth tracking).
  const rank = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDeg.get(n.id) ?? 0) === 0) {
      rank.set(n.id, 0);
      queue.push(n.id);
    }
  }
  const indeg2 = new Map(inDeg);
  while (queue.length) {
    const id = queue.shift()!;
    const r = rank.get(id) ?? 0;
    for (const child of adjOut.get(id) ?? []) {
      rank.set(child, Math.max(rank.get(child) ?? 0, r + 1));
      indeg2.set(child, (indeg2.get(child) ?? 0) - 1);
      if ((indeg2.get(child) ?? 0) === 0) queue.push(child);
    }
  }
  // Any nodes not reached (cycles / disconnected) get rank 0.
  for (const n of nodes) if (!rank.has(n.id)) rank.set(n.id, 0);

  // Group by rank.
  const layers = new Map<number, string[]>();
  for (const n of nodes) {
    const r = rank.get(n.id) ?? 0;
    const arr = layers.get(r) ?? [];
    arr.push(n.id);
    layers.set(r, arr);
  }
  const maxRank = Math.max(0, ...Array.from(layers.keys()));
  const bandH = (height - 80) / Math.max(1, maxRank + 1);

  for (const [r, ids] of layers) {
    // Sort by in-degree (desc) so hubs sit in the center.
    ids.sort((a, b) => (inDeg.get(b) ?? 0) - (inDeg.get(a) ?? 0));
    const n = ids.length;
    const bandY = 40 + r * bandH + bandH / 2;
    ids.forEach((id, i) => {
      const x = n === 1 ? width / 2 : (width / (n + 1)) * (i + 1);
      out.set(id, { x, y: bandY });
    });
  }
  return out;
}

/**
 * Radial layout. Roots (no incoming edges) sit at the center; every other
 * node sits on a concentric ring determined by BFS depth from the nearest
 * root. Within a ring, nodes are spaced evenly.
 */
function runRadialLayout(
  nodes: Job[],
  edges: LineageEdge[],
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
): Map<string, XY> {
  const out = new Map<string, XY>();
  if (nodes.length === 0) return out;
  const cx = width / 2;
  const cy = height / 2;

  const adjOut = new Map<string, Set<string>>();
  const inDeg = new Map<string, number>();
  for (const n of nodes) {
    adjOut.set(n.id, new Set());
    inDeg.set(n.id, 0);
  }
  for (const e of edges) {
    if (!adjOut.has(e.from)) continue;
    adjOut.get(e.from)!.add(e.to);
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  const depth = new Map<string, number>();
  const roots = nodes.filter((n) => (inDeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  const queue: string[] = roots.length > 0 ? roots : [nodes[0].id];
  queue.forEach((id) => depth.set(id, 0));

  while (queue.length) {
    const id = queue.shift()!;
    const d = depth.get(id) ?? 0;
    for (const child of adjOut.get(id) ?? []) {
      if (!depth.has(child)) {
        depth.set(child, d + 1);
        queue.push(child);
      }
    }
  }
  for (const n of nodes) if (!depth.has(n.id)) depth.set(n.id, 0);

  // Group by depth, then distribute around a ring.
  const rings = new Map<number, string[]>();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? 0;
    const arr = rings.get(d) ?? [];
    arr.push(n.id);
    rings.set(d, arr);
  }
  const maxDepth = Math.max(0, ...Array.from(rings.keys()));
  const ringStep = Math.min(width, height) / 2 / Math.max(1, maxDepth + 1);

  for (const [d, ids] of rings) {
    const r = d * ringStep;
    const n = ids.length;
    ids.forEach((id, i) => {
      const angle = n === 1 && d === 0 ? 0 : (i / n) * Math.PI * 2 + (d % 2 === 0 ? 0 : Math.PI / n);
      out.set(id, { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
    });
  }
  return out;
}

/** Dispatcher for the active layout mode. */
function runLayout(
  mode: LayoutMode,
  nodes: Job[],
  edges: LineageEdge[],
  iterations: number,
): Map<string, XY> {
  switch (mode) {
    case 'force':
      return runForceLayout(nodes, edges, iterations);
    case 'hierarchical':
      return runHierarchicalLayout(nodes, edges);
    case 'radial':
      return runRadialLayout(nodes, edges);
  }
}

// =============================================================================
// Sub-components
// =============================================================================

interface FilterChipProps {
  active: boolean;
  onClick: () => void;
  dot?: string;
  children: React.ReactNode;
}

function FilterChip({ active, onClick, dot, children }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
          : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground',
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dot }} />}
      {children}
    </button>
  );
}

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
}

function StatCard({ label, value, hint, icon: Icon }: StatCardProps) {
  return (
    <div className="card-glow-16e card-hover-lift rounded-lg border bg-card p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="kpi-number-16e mt-0.5 text-xl font-semibold tabular-nums">{value}</div>
          {hint && <div className="mt-0.5 truncate text-[10px] text-muted-foreground">{hint}</div>}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

/** Floating bottom-left legend showing model + edge kind colors. */
function Legend() {
  return (
    <div className="glass pointer-events-auto absolute bottom-3 left-3 z-10 rounded-lg border p-2.5 text-[11px] shadow-md">
      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-foreground">
        <Layers className="h-3 w-3 text-primary" />
        Legend
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        <div className="space-y-1">
          <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
            Models
          </div>
          {(Object.keys(MODEL_COLOR) as ModelType[]).map((m) => (
            <div key={m} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full border border-white/60"
                style={{ backgroundColor: MODEL_COLOR[m] }}
              />
              <span className="text-muted-foreground">{MODEL_LABEL[m]}</span>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
            Edges
          </div>
          {(Object.keys(EDGE_KIND_META) as EdgeKind[]).map((k) => (
            <div key={k} className="flex items-center gap-1.5">
              <span
                className="h-0.5 w-4 rounded-full"
                style={{ backgroundColor: EDGE_KIND_META[k].color }}
              />
              <span className="text-muted-foreground">{EDGE_KIND_META[k].label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Popover explaining the heuristic inference rules. */
function HowItWorksPopover() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5" aria-label="How lineage is inferred">
          <Info className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">How lineage is inferred</span>
          <span className="sm:hidden">How</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 text-xs">
        <div className="mb-2 flex items-center gap-1.5 font-semibold">
          <Network className="h-3.5 w-3.5 text-primary" />
          How lineage is inferred
        </div>
        <p className="mb-2 text-muted-foreground">
          Foundry does not persist explicit job→job links, so the DAG infers lineage
          from job attributes using these heuristic rules:
        </p>
        <ul className="space-y-1.5">
          {(Object.keys(EDGE_KIND_META) as EdgeKind[]).map((k) => (
            <li key={k} className="flex items-start gap-1.5">
              <span
                className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: EDGE_KIND_META[k].color }}
              />
              <span>
                <span className="font-medium text-foreground">{EDGE_KIND_META[k].label}:</span>{' '}
                <span className="text-muted-foreground">{EDGE_KIND_META[k].description}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10px] text-muted-foreground">
          Edges point from upstream (older) jobs to downstream (newer) jobs. Multiple
          edges can exist between the same pair if several rules match.
        </p>
      </PopoverContent>
    </Popover>
  );
}

// =============================================================================
// Main view
// =============================================================================

export function LineageView() {
  const jobsQ = useJobs();
  const allJobs = jobsQ.data ?? [];
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);

  // ---- Filtering state ----------------------------------------------------
  const [modelFilter, setModelFilter] = React.useState<Set<ModelType>>(new Set());
  const [statusFilter, setStatusFilter] = React.useState<Set<JobStatus>>(new Set());
  const [layoutMode, setLayoutMode] = React.useState<LayoutMode>('force');

  // ---- Graph state --------------------------------------------------------
  const [positions, setPositions] = React.useState<Map<string, XY>>(new Map());
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = React.useState<string | null>(null);
  const [simProgress, setSimProgress] = React.useState(0);
  const [isComputing, setIsComputing] = React.useState(false);
  const [reLayoutToken, setReLayoutToken] = React.useState(0);

  // ---- Pan & zoom state ---------------------------------------------------
  const [pan, setPan] = React.useState<{ tx: number; ty: number; scale: number }>({
    tx: 0,
    ty: 0,
    scale: 1,
  });
  const [isPanning, setIsPanning] = React.useState(false);
  const panRef = React.useRef<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null);
  const svgWrapRef = React.useRef<HTMLDivElement | null>(null);
  const svgRef = React.useRef<SVGSVGElement | null>(null);

  // Reduced motion: skip the per-frame progress animation, just compute final.
  const prefersReducedMotion = React.useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // -------------------------------------------------------------------------
  // Apply filters → filtered job set.
  // -------------------------------------------------------------------------
  const filteredJobs = React.useMemo(() => {
    return allJobs.filter((j) => {
      if (modelFilter.size > 0 && !modelFilter.has(j.modelType)) return false;
      if (statusFilter.size > 0 && !statusFilter.has(j.status)) return false;
      return true;
    });
  }, [allJobs, modelFilter, statusFilter]);

  // -------------------------------------------------------------------------
  // Infer lineage on the filtered set.
  // -------------------------------------------------------------------------
  const lineage = React.useMemo(() => inferLineage(filteredJobs), [filteredJobs]);

  // Edges filtered to those whose endpoints are both in the filtered set.
  const visibleEdges = React.useMemo(() => {
    const ids = new Set(filteredJobs.map((j) => j.id));
    return lineage.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  }, [lineage, filteredJobs]);

  // -------------------------------------------------------------------------
  // Per-node degree + adjacency maps (for hover highlight + stats).
  // -------------------------------------------------------------------------
  const adjacency = React.useMemo(() => {
    const inMap = new Map<string, string[]>();
    const outMap = new Map<string, string[]>();
    for (const j of filteredJobs) {
      inMap.set(j.id, []);
      outMap.set(j.id, []);
    }
    for (const e of visibleEdges) {
      inMap.get(e.to)?.push(e.from);
      outMap.get(e.from)?.push(e.to);
    }
    return { inMap, outMap };
  }, [filteredJobs, visibleEdges]);

  const degreeOf = React.useCallback(
    (id: string): number => (adjacency.inMap.get(id)?.length ?? 0) + (adjacency.outMap.get(id)?.length ?? 0),
    [adjacency],
  );

  // -------------------------------------------------------------------------
  // Run layout in chunks via requestAnimationFrame so we can show a progress
  // bar. For reduced-motion users, we compute synchronously without chunks.
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    if (filteredJobs.length === 0) {
      setPositions(new Map());
      setSimProgress(100);
      return;
    }

    let cancelled = false;

    if (prefersReducedMotion || layoutMode !== 'force') {
      // Hierarchical / radial are deterministic — no need for a progress bar.
      setIsComputing(false);
      const pos = runLayout(layoutMode, filteredJobs, visibleEdges, SIM_ITERATIONS);
      if (!cancelled) {
        setPositions(pos);
        setSimProgress(100);
      }
      return () => {
        cancelled = true;
      };
    }

    // Chunked force simulation: ~30 iterations per frame.
    setIsComputing(true);
    setSimProgress(0);
    const CHUNK = 30;
    const total = SIM_ITERATIONS;
    let done = 0;

    // Use a single growing position map across chunks so the layout evolves
    // smoothly rather than restarting each chunk.
    let running = new Map<string, XY & { vx: number; vy: number }>();
    const seedR = Math.min(CANVAS_WIDTH, CANVAS_HEIGHT) * 0.32;
    filteredJobs.forEach((n, i) => {
      const angle = (i / filteredJobs.length) * Math.PI * 2;
      running.set(n.id, {
        x: CANVAS_WIDTH / 2 + seedR * Math.cos(angle) + (Math.random() - 0.5) * 16,
        y: CANVAS_HEIGHT / 2 + seedR * Math.sin(angle) + (Math.random() - 0.5) * 16,
        vx: 0,
        vy: 0,
      });
    });

    const step = () => {
      if (cancelled) return;
      const iter = Math.min(CHUNK, total - done);
      advanceForce(running, filteredJobs, visibleEdges, iter, done, total);
      done += iter;
      setSimProgress(Math.round((done / total) * 100));
      if (done < total) {
        window.requestAnimationFrame(step);
      } else {
        // Strip velocity & commit final positions.
        const final = new Map<string, XY>();
        for (const [k, v] of running) final.set(k, { x: v.x, y: v.y });
        setPositions(final);
        setIsComputing(false);
      }
    };
    const raf = window.requestAnimationFrame(step);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [filteredJobs, visibleEdges, layoutMode, reLayoutToken, prefersReducedMotion]);

  // -------------------------------------------------------------------------
  // Reset pan/zoom when jobs change significantly.
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    setPan({ tx: 0, ty: 0, scale: 1 });
  }, [layoutMode, reLayoutToken]);

  // -------------------------------------------------------------------------
  // Click node → navigate to Jobs view with that job pre-selected.
  // -------------------------------------------------------------------------
  const handleNodeClick = React.useCallback(
    (id: string) => {
      setPendingJobId(id);
      setActiveView('jobs');
    },
    [setActiveView, setPendingJobId],
  );

  // -------------------------------------------------------------------------
  // Pan & zoom handlers.
  // -------------------------------------------------------------------------
  const onWheel = React.useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setPan((p) => {
      const newScale = Math.min(3, Math.max(0.25, p.scale * factor));
      // Zoom toward cursor (simple version: keep center stable).
      return { ...p, scale: newScale };
    });
  }, []);

  const onPanStart = React.useCallback((e: React.MouseEvent) => {
    // Only pan when the background is clicked (not a node/edge).
    if (e.target !== e.currentTarget && (e.target as Element).tagName !== 'svg') return;
    setIsPanning(true);
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTx: pan.tx,
      startTy: pan.ty,
    };
  }, [pan.tx, pan.ty]);

  const onPanMove = React.useCallback((e: React.MouseEvent) => {
    if (!isPanning || !panRef.current) return;
    const dx = e.clientX - panRef.current.startX;
    const dy = e.clientY - panRef.current.startY;
    setPan((p) => ({
      ...p,
      tx: panRef.current!.startTx + dx,
      ty: panRef.current!.startTy + dy,
    }));
  }, [isPanning]);

  const onPanEnd = React.useCallback(() => {
    setIsPanning(false);
    panRef.current = null;
  }, []);

  const resetView = React.useCallback(() => {
    setPan({ tx: 0, ty: 0, scale: 1 });
  }, []);

  // -------------------------------------------------------------------------
  // Stats summary
  // -------------------------------------------------------------------------
  const stats = React.useMemo(() => {
    const totalNodes = filteredJobs.length;
    const totalEdges = visibleEdges.length;
    let topId: string | null = null;
    let topDeg = -1;
    for (const j of filteredJobs) {
      const d = degreeOf(j.id);
      if (d > topDeg) {
        topDeg = d;
        topId = j.id;
      }
    }
    const topJob = topId ? filteredJobs.find((j) => j.id === topId) ?? null : null;

    // Average chain length: BFS from each root (in-degree 0), find max depth,
    // average across roots. If no roots (all cyclic — shouldn't happen in a
    // DAG, but be defensive), fall back to 0.
    const adjOut = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const j of filteredJobs) {
      adjOut.set(j.id, []);
      inDeg.set(j.id, 0);
    }
    for (const e of visibleEdges) {
      adjOut.get(e.from)?.push(e.to);
      inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
    }
    const roots = filteredJobs.filter((j) => (inDeg.get(j.id) ?? 0) === 0);
    let chainSum = 0;
    let chainCount = 0;
    if (roots.length > 0) {
      for (const r of roots) {
        let maxDepth = 0;
        const queue: { id: string; d: number }[] = [{ id: r.id, d: 0 }];
        const seen = new Set<string>([r.id]);
        while (queue.length) {
          const { id, d } = queue.shift()!;
          maxDepth = Math.max(maxDepth, d);
          for (const child of adjOut.get(id) ?? []) {
            if (!seen.has(child)) {
              seen.add(child);
              queue.push({ id: child, d: d + 1 });
            }
          }
        }
        chainSum += maxDepth;
        chainCount += 1;
      }
    } else if (filteredJobs.length > 0) {
      // No roots (cyclic graph or all nodes have incoming edges).
      chainCount = 1;
      chainSum = 0;
    }
    const avgChain = chainCount > 0 ? chainSum / chainCount : 0;
    return { totalNodes, totalEdges, topJob, topDeg, avgChain };
  }, [filteredJobs, visibleEdges, degreeOf]);

  // -------------------------------------------------------------------------
  // Selected job + its upstream/downstream neighbors.
  // -------------------------------------------------------------------------
  const selectedJob = React.useMemo(
    () => (selectedId ? filteredJobs.find((j) => j.id === selectedId) ?? null : null),
    [filteredJobs, selectedId],
  );
  const upstream = selectedId ? adjacency.inMap.get(selectedId) ?? [] : [];
  const downstream = selectedId ? adjacency.outMap.get(selectedId) ?? [] : [];
  const upstreamJobs = upstream
    .map((id) => filteredJobs.find((j) => j.id === id))
    .filter((j): j is Job => !!j);
  const downstreamJobs = downstream
    .map((id) => filteredJobs.find((j) => j.id === id))
    .filter((j): j is Job => !!j);

  // -------------------------------------------------------------------------
  // Connected-component set for the hovered node (for hover-dim).
  // -------------------------------------------------------------------------
  const hoveredNeighbors = React.useMemo(() => {
    const id = hoveredId;
    if (!id) return null;
    const set = new Set<string>([id]);
    for (const u of adjacency.inMap.get(id) ?? []) set.add(u);
    for (const d of adjacency.outMap.get(id) ?? []) set.add(d);
    return set;
  }, [hoveredId, adjacency]);

  // -------------------------------------------------------------------------
  // Connected set for the selected node (for selection-dim).
  // -------------------------------------------------------------------------
  const selectedNeighborSet = React.useMemo(() => {
    if (!selectedId) return null;
    const s = new Set<string>([selectedId]);
    for (const u of adjacency.inMap.get(selectedId) ?? []) s.add(u);
    for (const d of adjacency.outMap.get(selectedId) ?? []) s.add(d);
    return s;
  }, [selectedId, adjacency]);

  // -------------------------------------------------------------------------
  // Export SVG → PNG.
  // -------------------------------------------------------------------------
  const exportPng = React.useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) {
      toast.error('Nothing to export', { description: 'The graph canvas is empty.' });
      return;
    }
    try {
      // Clone & inline computed styles so the exported PNG matches the on-screen colors.
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(CANVAS_WIDTH));
      clone.setAttribute('height', String(CANVAS_HEIGHT));
      // White background rect so transparent PNGs don't render as black.
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('x', '0');
      bg.setAttribute('y', '0');
      bg.setAttribute('width', String(CANVAS_WIDTH));
      bg.setAttribute('height', String(CANVAS_HEIGHT));
      bg.setAttribute('fill', 'white');
      clone.insertBefore(bg, clone.firstChild);

      const xml = new XMLSerializer().serializeToString(clone);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });

      const canvas = document.createElement('canvas');
      const scale = 2; // 2x for crisp output.
      canvas.width = CANVAS_WIDTH * scale;
      canvas.height = CANVAS_HEIGHT * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);

      canvas.toBlob((pngBlob) => {
        if (!pngBlob) {
          toast.error('Export failed', { description: 'Could not generate PNG.' });
          return;
        }
        const dl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = dl;
        a.download = `foundry-lineage-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(dl);
        toast.success('Lineage exported', { description: a.download });
      }, 'image/png');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      toast.error('Export failed', { description: msg });
    }
  }, []);

  // -------------------------------------------------------------------------
  // Empty states
  // -------------------------------------------------------------------------
  if (allJobs.length === 0) {
    return (
      <div className="animate-fade-in-up space-y-4">
        <SectionHeader
          onReLayout={() => setReLayoutToken((t) => t + 1)}
          onExport={exportPng}
          onResetView={resetView}
          layoutMode={layoutMode}
          setLayoutMode={setLayoutMode}
          nodeCount={0}
          edgeCount={0}
          modelFilter={modelFilter}
          setModelFilter={setModelFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
        />
        <EmptyState
          icon={Share2}
          title="No jobs to analyze"
          description="Run a few jobs (e.g. an RFD3 design, an MPNN inverse-fold, an RF3 fold) and the lineage DAG will appear here."
          action={
            <Button size="sm" onClick={() => setActiveView('rfd3')} className="gap-1.5">
              <Atom className="h-3.5 w-3.5" />
              Start a design
            </Button>
          }
        />
      </div>
    );
  }

  if (filteredJobs.length === 0) {
    return (
      <div className="animate-fade-in-up space-y-4">
        <SectionHeader
          onReLayout={() => setReLayoutToken((t) => t + 1)}
          onExport={exportPng}
          onResetView={resetView}
          layoutMode={layoutMode}
          setLayoutMode={setLayoutMode}
          nodeCount={0}
          edgeCount={0}
          modelFilter={modelFilter}
          setModelFilter={setModelFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
        />
        <EmptyState
          icon={Filter}
          title="No jobs match your filters"
          description="Try clearing the model-type or status filters to see more jobs."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setModelFilter(new Set());
                setStatusFilter(new Set());
              }}
            >
              Clear filters
            </Button>
          }
        />
      </div>
    );
  }

  if (visibleEdges.length === 0) {
    // Jobs exist but no edges were inferred — show empty state with the job list.
    return (
      <div className="animate-fade-in-up space-y-4">
        <SectionHeader
          onReLayout={() => setReLayoutToken((t) => t + 1)}
          onExport={exportPng}
          onResetView={resetView}
          layoutMode={layoutMode}
          setLayoutMode={setLayoutMode}
          nodeCount={filteredJobs.length}
          edgeCount={0}
          modelFilter={modelFilter}
          setModelFilter={setModelFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
        />
        <EmptyState
          icon={Network}
          title="No lineage detected between these jobs"
          description="Foundry infers lineage heuristically from job inputs/outputs. None of the current jobs reference each other's outputs. Try running an MPNN inverse-fold that consumes an RFD3 design, or an RF3 self-fold of an RFD3 backbone — those patterns will produce edges here."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={() => setActiveView('rfd3')} className="gap-1.5">
                <Atom className="h-3.5 w-3.5" />
                Design with RFD3
              </Button>
              <Button size="sm" variant="outline" onClick={() => setActiveView('jobs')}>
                View all jobs
              </Button>
            </div>
          }
        />
        {/* Still list the jobs that were analyzed so the user can see the inputs. */}
        <div className="rounded-lg border bg-card/40 p-3">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Analyzed jobs ({filteredJobs.length})
          </div>
          <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredJobs.map((j) => (
              <li
                key={j.id}
                className="flex items-center gap-2 rounded-md border bg-background/60 px-2 py-1.5 text-xs"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: MODEL_COLOR[j.modelType] }}
                />
                <span className="truncate font-medium">{j.title}</span>
                <span className="ml-auto text-[10px] text-muted-foreground">
                  {MODEL_LABEL[j.modelType]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Main render — graph canvas + detail panel + legend + tooltips
  // -------------------------------------------------------------------------
  return (
    <div className="animate-fade-in-up space-y-3">
      {/* ---- Toolbar ---- */}
      <SectionHeader
        onReLayout={() => setReLayoutToken((t) => t + 1)}
        onExport={exportPng}
        onResetView={resetView}
        layoutMode={layoutMode}
        setLayoutMode={setLayoutMode}
        nodeCount={filteredJobs.length}
        edgeCount={visibleEdges.length}
        modelFilter={modelFilter}
        setModelFilter={setModelFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      {/* ---- Stats summary ---- */}
      <div className="stagger-children grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard
          label="Nodes"
          value={stats.totalNodes}
          hint="jobs in graph"
          icon={Network}
        />
        <StatCard
          label="Edges"
          value={stats.totalEdges}
          hint="inferred dependencies"
          icon={GitFork}
        />
        <StatCard
          label="Most connected"
          value={stats.topJob ? truncate(stats.topJob.title, 18) : '—'}
          hint={stats.topJob ? `degree ${stats.topDeg} · ${MODEL_LABEL[stats.topJob.modelType]}` : 'no edges'}
          icon={Layers}
        />
        <StatCard
          label="Avg chain length"
          value={stats.avgChain.toFixed(1)}
          hint="BFS depth from roots"
          icon={Share2}
        />
      </div>

      {/* ---- Graph + detail panel layout ---- */}
      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        {/* Graph canvas */}
        <div
          ref={svgWrapRef}
          className="glass bg-grid grid-pattern-16e relative h-[560px] overflow-hidden rounded-lg border lg:h-[640px]"
          style={{ cursor: isPanning ? 'grabbing' : 'grab' }}
          aria-label="Job lineage graph canvas"
          role="application"
        >
          {/* Loading progress bar */}
          {isComputing && (
            <div className="absolute left-3 right-3 top-3 z-20">
              <div className="glass-strong flex items-center gap-2 rounded-md border px-3 py-1.5 shadow-sm">
                <span className="text-[11px] text-muted-foreground">Computing layout…</span>
                <Progress value={simProgress} className="h-1.5 flex-1" />
                <span className="font-mono text-[10px] text-muted-foreground">{simProgress}%</span>
              </div>
            </div>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
            preserveAspectRatio="xMidYMid meet"
            className="h-full w-full"
            onWheel={onWheel}
            onMouseDown={onPanStart}
            onMouseMove={onPanMove}
            onMouseUp={onPanEnd}
            onMouseLeave={onPanEnd}
            onClick={(e) => {
              // Click on background clears selection.
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
            aria-label="Job lineage DAG"
          >
            <defs>
              {/* Arrowhead markers, one per edge kind color */}
              {(Object.keys(EDGE_KIND_META) as EdgeKind[]).map((k) => (
                <marker
                  key={k}
                  id={`arrow-${k}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={EDGE_KIND_META[k].color} />
                </marker>
              ))}
              {/* Radial gradients per model type — light center → solid edge */}
              {(Object.keys(MODEL_COLOR) as ModelType[]).map((m) => (
                <radialGradient key={m} id={`node-grad-${m}`} cx="35%" cy="35%" r="70%">
                  <stop offset="0%" stopColor={lighten(MODEL_COLOR[m], 0.35)} />
                  <stop offset="100%" stopColor={MODEL_COLOR[m]} />
                </radialGradient>
              ))}
            </defs>

            <g
              transform={`translate(${pan.tx} ${pan.ty}) scale(${pan.scale})`}
              style={{ transition: isPanning ? 'none' : 'transform 80ms ease-out' }}
            >
              {/* Edges */}
              <g>
                {visibleEdges.map((e) => {
                  const a = positions.get(e.from);
                  const b = positions.get(e.to);
                  if (!a || !b) return null;
                  const meta = EDGE_KIND_META[e.kind];
                  const edgeKey = `${e.from}->${e.to}:${e.kind}`;
                  const isSelectedEndpoint =
                    selectedId && (e.from === selectedId || e.to === selectedId);
                  const isHovered = hoveredEdgeKey === edgeKey;
                  const dimmed =
                    (selectedId && !isSelectedEndpoint) ||
                    (hoveredId && !(e.from === hoveredId || e.to === hoveredId));
                  const stroke = meta.color;
                  const opacity = dimmed ? 0.2 : isHovered || isSelectedEndpoint ? 1 : 0.6;
                  const width = isHovered || isSelectedEndpoint ? 2.5 : 1.5;
                  const d = bezierPath(a, b);
                  return (
                    <path
                      key={edgeKey}
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={width}
                      strokeOpacity={opacity}
                      markerEnd={`url(#arrow-${e.kind})`}
                      className={cn(
                        (isSelectedEndpoint || isHovered) && !prefersReducedMotion && 'animate-flow',
                      )}
                      style={{ cursor: 'pointer', transition: 'stroke-opacity 120ms, stroke-width 120ms' }}
                      onMouseEnter={() => setHoveredEdgeKey(edgeKey)}
                      onMouseLeave={() => setHoveredEdgeKey(null)}
                    />
                  );
                })}
              </g>

              {/* Nodes */}
              <g>
                {filteredJobs.map((job) => {
                  const p = positions.get(job.id);
                  if (!p) return null;
                  const r = nodeRadius(job);
                  const isSelected = job.id === selectedId;
                  const isHovered = job.id === hoveredId;
                  const dimmed =
                    (selectedId && selectedNeighborSet && !selectedNeighborSet.has(job.id)) ||
                    (hoveredId && hoveredNeighbors && !hoveredNeighbors.has(job.id));
                  const Icon = MODEL_ICON[job.modelType];
                  const fill = `url(#node-grad-${job.modelType})`;
                  return (
                    <g
                      key={job.id}
                      transform={`translate(${p.x} ${p.y})`}
                      style={{
                        cursor: 'pointer',
                        opacity: dimmed ? 0.2 : 1,
                        transition: 'opacity 160ms',
                        filter: isHovered || isSelected
                          ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.18))'
                          : 'drop-shadow(0 1px 2px rgba(0,0,0,0.08))',
                      }}
                      onMouseEnter={() => setHoveredId(job.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(job.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleNodeClick(job.id);
                      }}
                      role="button"
                      aria-label={`${MODEL_LABEL[job.modelType]} job: ${job.title}`}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(job.id);
                        }
                      }}
                    >
                      {/* Pulsing glow ring for selected node */}
                      {isSelected && !prefersReducedMotion && (
                        <circle
                          r={r + 6}
                          fill="none"
                          stroke="var(--primary)"
                          strokeWidth="2"
                          className="animate-glow-ring"
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                      {/* Outer selection stroke */}
                      {isSelected && (
                        <circle
                          r={r + 3}
                          fill="none"
                          stroke="var(--primary)"
                          strokeWidth="3"
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                      {/* Main filled circle */}
                      <circle
                        r={r}
                        fill={fill}
                        stroke="white"
                        strokeWidth="2"
                      />
                      {/* Model icon (white, centered, 16px) */}
                      <g transform="translate(-8 -8)" style={{ pointerEvents: 'none' }}>
                        <Icon width={16} height={16} className="text-white" />
                      </g>
                      {/* Label below the circle */}
                      <text
                        y={r + 14}
                        textAnchor="middle"
                        className="select-none fill-foreground"
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          pointerEvents: 'none',
                        }}
                      >
                        {truncate(job.title, 22)}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>

          {/* Hover tooltip */}
          {hoveredId && (
            <NodeTooltip
              jobId={hoveredId}
              jobs={filteredJobs}
              containerRef={svgWrapRef}
            />
          )}
          {hoveredEdgeKey && !hoveredId && (
            <EdgeTooltip
              edgeKey={hoveredEdgeKey}
              edges={visibleEdges}
              jobs={filteredJobs}
            />
          )}

          {/* Reset view button */}
          <Button
            variant="outline"
            size="sm"
            className="glass absolute right-3 top-3 z-10 gap-1.5"
            onClick={resetView}
            aria-label="Reset pan and zoom"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset view</span>
          </Button>

          <Legend />
        </div>

        {/* Detail panel */}
        <div className="glass card-glow-16e overflow-hidden rounded-lg border border-l-2 border-l-primary/40">
          <ScrollArea className="scrollbar-thin-16e h-[560px] lg:h-[640px]">
            {selectedJob ? (
              <DetailPanel
                job={selectedJob}
                upstreamJobs={upstreamJobs}
                downstreamJobs={downstreamJobs}
                onSelectJob={setSelectedId}
                onOpenInJobs={(id) => handleNodeClick(id)}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <Share2 className="h-7 w-7 text-muted-foreground/60" />
                <div className="text-sm font-medium">No job selected</div>
                <div className="text-xs text-muted-foreground">
                  Click a node to see its details, upstream and downstream jobs.
                </div>
              </div>
            )}
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Section header (toolbar)
// =============================================================================

interface SectionHeaderProps {
  onReLayout: () => void;
  onExport: () => void;
  onResetView: () => void;
  layoutMode: LayoutMode;
  setLayoutMode: (m: LayoutMode) => void;
  nodeCount: number;
  edgeCount: number;
  modelFilter: Set<ModelType>;
  setModelFilter: (s: Set<ModelType>) => void;
  statusFilter: Set<JobStatus>;
  setStatusFilter: (s: Set<JobStatus>) => void;
}

function SectionHeader({
  onReLayout,
  onExport,
  layoutMode,
  setLayoutMode,
  nodeCount,
  edgeCount,
  modelFilter,
  setModelFilter,
  statusFilter,
  setStatusFilter,
}: SectionHeaderProps) {
  const toggleModel = (m: ModelType) => {
    const next = new Set(modelFilter);
    if (next.has(m)) next.delete(m);
    else next.add(m);
    setModelFilter(next);
  };
  const toggleStatus = (s: JobStatus) => {
    const next = new Set(statusFilter);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setStatusFilter(next);
  };

  return (
    <div className="glass-strong view-hero-21r sticky top-0 z-30 -mx-1 rounded-lg border px-3 py-2.5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        {/* Title + count badge */}
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">Job Lineage</span>
          <Badge variant="secondary" className="gap-1 text-[10px]">
            <Network className="h-2.5 w-2.5" />
            {nodeCount} nodes
          </Badge>
          <Badge variant="outline" className="gap-1 text-[10px]">
            <GitFork className="h-2.5 w-2.5" />
            {edgeCount} edges
          </Badge>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {/* Layout selector */}
          <div className="flex items-center gap-0.5 rounded-md border bg-background/60 p-0.5">
            {(Object.keys(LAYOUT_LABEL) as LayoutMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setLayoutMode(m)}
                aria-pressed={layoutMode === m}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  layoutMode === m
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {LAYOUT_LABEL[m]}
              </button>
            ))}
          </div>

          {/* Filters popover */}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <Filter className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Filters</span>
                {(modelFilter.size > 0 || statusFilter.size > 0) && (
                  <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                    {modelFilter.size + statusFilter.size}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Filter jobs
                </span>
                {(modelFilter.size > 0 || statusFilter.size > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setModelFilter(new Set());
                      setStatusFilter(new Set());
                    }}
                    className="text-[10px] text-primary hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>
              <div className="mb-2">
                <div className="mb-1 text-[10px] font-medium text-muted-foreground">Model type</div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(MODEL_LABEL) as ModelType[]).map((m) => (
                    <FilterChip
                      key={m}
                      active={modelFilter.has(m)}
                      onClick={() => toggleModel(m)}
                      dot={MODEL_COLOR[m]}
                    >
                      {MODEL_LABEL[m]}
                    </FilterChip>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] font-medium text-muted-foreground">Status</div>
                <div className="flex flex-wrap gap-1">
                  {(['queued', 'running', 'completed', 'failed', 'cancelled'] as JobStatus[]).map((s) => (
                    <FilterChip key={s} active={statusFilter.has(s)} onClick={() => toggleStatus(s)}>
                      {s[0].toUpperCase() + s.slice(1)}
                    </FilterChip>
                  ))}
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <Button variant="outline" size="sm" className="gap-1.5" onClick={onReLayout}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Re-layout</span>
          </Button>

          <Button variant="outline" size="sm" className="gap-1.5" onClick={onExport}>
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export PNG</span>
          </Button>

          <HowItWorksPopover />
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Detail panel
// =============================================================================

interface DetailPanelProps {
  job: Job;
  upstreamJobs: Job[];
  downstreamJobs: Job[];
  onSelectJob: (id: string) => void;
  onOpenInJobs: (id: string) => void;
}

function DetailPanel({ job, upstreamJobs, downstreamJobs, onSelectJob, onOpenInJobs }: DetailPanelProps) {
  const Icon = MODEL_ICON[job.modelType];
  const outFiles = job.result?.outputFiles ?? [];
  return (
    <div className="space-y-3 p-3">
      {/* Header */}
      <div className="flex items-start gap-2">
        <div
          className="hover-glow-24r flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
          style={{ backgroundColor: MODEL_COLOR[job.modelType] }}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{job.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <ModelTypeBadge modelType={job.modelType} />
            <StatusBadge status={job.status} progress={job.progress} />
          </div>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-md border bg-background/60 px-2 py-1.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            <Clock className="h-3 w-3" /> Duration
          </div>
          <div className="mt-0.5 text-xs font-medium">
            {job.result?.durationSec ? formatDuration(job.result.durationSec) : '—'}
          </div>
        </div>
        <div className="rounded-md border bg-background/60 px-2 py-1.5">
          <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
            <FileText className="h-3 w-3" /> Outputs
          </div>
          <div className="mt-0.5 text-xs font-medium">{outFiles.length} files</div>
        </div>
      </div>

      <div className="rounded-md border bg-background/60 px-2 py-1.5">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Created</div>
        <div className="mt-0.5 text-xs">{fmtDate(job.createdAt)}</div>
      </div>

      {/* Input payload */}
      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Input payload
        </div>
        <pre className="scrollbar-thin max-h-32 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed text-foreground/80">
{truncate(job.inputPayload || '(empty)', 600)}
        </pre>
      </div>

      {/* CLI args */}
      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          CLI args
        </div>
        <pre className="scrollbar-thin max-h-24 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed text-foreground/80">
{truncate(job.cliArgs || '(default)', 400)}
        </pre>
      </div>

      {/* Output files */}
      {outFiles.length > 0 && (
        <div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Output files ({outFiles.length})
          </div>
          <ul className="space-y-1">
            {outFiles.map((f, i) => (
              <li
                key={`${f.name}-${i}`}
                className="flex items-center gap-2 rounded-md border bg-background/60 px-2 py-1 text-[10px]"
              >
                <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate font-mono">{f.name}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upstream jobs */}
      <div>
        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <ArrowUpRight className="h-3 w-3" /> Upstream ({upstreamJobs.length})
        </div>
        {upstreamJobs.length === 0 ? (
          <div className="text-[10px] text-muted-foreground">No upstream jobs detected.</div>
        ) : (
          <ul className="space-y-1">
            {upstreamJobs.map((u) => (
              <NeighborRow key={u.id} job={u} onClick={() => onSelectJob(u.id)} />
            ))}
          </ul>
        )}
      </div>

      {/* Downstream jobs */}
      <div>
        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <ArrowDownRight className="h-3 w-3" /> Downstream ({downstreamJobs.length})
        </div>
        {downstreamJobs.length === 0 ? (
          <div className="text-[10px] text-muted-foreground">No downstream jobs detected.</div>
        ) : (
          <ul className="space-y-1">
            {downstreamJobs.map((d) => (
              <NeighborRow key={d.id} job={d} onClick={() => onSelectJob(d.id)} />
            ))}
          </ul>
        )}
      </div>

      <Button
        variant="outline"
        size="sm"
        className="w-full gap-1.5"
        onClick={() => onOpenInJobs(job.id)}
      >
        Open in Jobs view
      </Button>
    </div>
  );
}

function NeighborRow({ job, onClick }: { job: Job; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="card-hover-21r flex w-full items-center gap-1.5 rounded-md border bg-background/60 px-2 py-1 text-left text-[11px] transition-colors hover:bg-accent"
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: MODEL_COLOR[job.modelType] }}
        />
        <span className="truncate">{job.title}</span>
        <span className="ml-auto shrink-0 text-[9px] text-muted-foreground">
          {MODEL_LABEL[job.modelType]}
        </span>
      </button>
    </li>
  );
}

// =============================================================================
// Floating tooltips
// =============================================================================

function NodeTooltip({
  jobId,
  jobs,
  containerRef,
}: {
  jobId: string;
  jobs: Job[];
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const job = jobs.find((j) => j.id === jobId);
  const [pos, setPos] = React.useState<{ x: number; y: number }>({ x: 16, y: 16 });
  React.useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setPos({ x: x + 14, y: y + 14 });
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [containerRef]);

  if (!job) return null;
  const Icon = MODEL_ICON[job.modelType];

  return (
    <div
      className="tooltip-card-16e pointer-events-none absolute z-30 w-60"
      style={{ left: pos.x, top: pos.y }}
      role="tooltip"
    >
      <div className="flex items-center gap-2">
        <div
          className="flex h-6 w-6 items-center justify-center rounded text-white"
          style={{ backgroundColor: MODEL_COLOR[job.modelType] }}
        >
          <Icon className="h-3 w-3" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold">{job.title}</div>
          <div className="text-[10px] text-muted-foreground">{MODEL_LABEL[job.modelType]}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <StatusBadge status={job.status} progress={job.progress} />
        {job.result?.durationSec && (
          <Badge variant="outline" className="gap-1 text-[10px]">
            <Clock className="h-2.5 w-2.5" />
            {formatDuration(job.result.durationSec)}
          </Badge>
        )}
      </div>
      <div className="mt-1.5 text-[10px] text-muted-foreground">
        Created {fmtDate(job.createdAt)}
      </div>
      <div className="mt-1.5 text-[10px] text-muted-foreground">
        Click to select · Double-click to open in Jobs
      </div>
    </div>
  );
}

function EdgeTooltip({
  edgeKey,
  edges,
  jobs,
}: {
  edgeKey: string;
  edges: LineageEdge[];
  jobs: Job[];
}) {
  const edge = edges.find((e) => `${e.from}->${e.to}:${e.kind}` === edgeKey);
  if (!edge) return null;
  const from = jobs.find((j) => j.id === edge.from);
  const to = jobs.find((j) => j.id === edge.to);
  const meta = EDGE_KIND_META[edge.kind];
  return (
    <div
      className="tooltip-card-16e pointer-events-none absolute bottom-3 left-1/2 z-30 -translate-x-1/2"
      role="tooltip"
    >
      <div className="flex items-center gap-1.5">
        <span className="h-1 w-3 rounded-full" style={{ backgroundColor: meta.color }} />
        <span className="font-semibold">{meta.label}</span>
        <span className="text-muted-foreground">· {meta.description}</span>
      </div>
      <div className="mt-0.5 text-[10px] text-muted-foreground">
        {from?.title.slice(0, 24)} → {to?.title.slice(0, 24)}
      </div>
    </div>
  );
}

// =============================================================================
// Layout-helpers
// =============================================================================

const NODE_RADIUS_BASE = 18;
const NODE_RADIUS_STEP = 1.4;

/** Node radius grows with the number of output files (more outputs = bigger). */
function nodeRadius(job: Job): number {
  const n = job.result?.outputFiles?.length ?? 0;
  return NODE_RADIUS_BASE + Math.min(14, n * NODE_RADIUS_STEP);
}

/**
 * Build a curved cubic-Bezier path between two points. Control points sit on
 * the perpendicular bisector at 25% of the chord length, giving a gentle arc.
 * The endpoints are inset by ~22px (typical node radius) so the arrowhead
 * lands cleanly on the rim of the target circle rather than its center.
 */
function bezierPath(a: XY, b: XY): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 1) return `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
  const ux = dx / d;
  const uy = dy / d;
  // Inset endpoints by ~22px (typical node radius) so the curve starts/ends
  // on the circle rim rather than the center.
  const insetA = 22;
  const insetB = 22;
  const sx = a.x + ux * insetA;
  const sy = a.y + uy * insetA;
  const ex = b.x - ux * insetB;
  const ey = b.y - uy * insetB;
  // Perpendicular offset for control points.
  const px = -uy;
  const py = ux;
  const bend = d * 0.18;
  const cx1 = sx + (ex - sx) * 0.35 + px * bend;
  const cy1 = sy + (ey - sy) * 0.35 + py * bend;
  const cx2 = sx + (ex - sx) * 0.65 + px * bend;
  const cy2 = sy + (ey - sy) * 0.65 + py * bend;
  return `M ${sx} ${sy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${ex} ${ey}`;
}

/** Truncate a string to n chars with an ellipsis. */
function truncate(s: string, n: number): string {
  if (!s) return '';
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/**
 * Lighten a CSS color by mixing it with white. Accepts var(--...) tokens by
 * resolving them at call time; falls back to the original color if resolution
 * fails (e.g. during SSR). Result is a hex string suitable for SVG stop-color.
 */
function lighten(color: string, amount: number): string {
  if (typeof window === 'undefined') return color;
  // Resolve CSS variable to a computed color value.
  let resolved = color;
  if (color.startsWith('var(')) {
    const name = color.slice(4, color.indexOf(')'));
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (value) resolved = value;
  }
  // Parse oklch / hex / rgb.
  const rgb = toRgb(resolved);
  if (!rgb) return color;
  const r = Math.round(rgb[0] + (255 - rgb[0]) * amount);
  const g = Math.round(rgb[1] + (255 - rgb[1]) * amount);
  const b = Math.round(rgb[2] + (255 - rgb[2]) * amount);
  return `rgb(${r} ${g} ${b})`;
}

function toRgb(color: string): [number, number, number] | null {
  if (!color) return null;
  const s = color.trim();
  // #rrggbb or #rgb
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const num = parseInt(h, 16);
    return [(num >> 16) & 0xff, (num >> 8) & 0xff, num & 0xff];
  }
  // rgb(r g b) / rgb(r, g, b)
  const rgbMatch = s.match(/^rgba?\(([^)]+)\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(/[ ,]+/).map((p) => parseFloat(p));
    if (parts.length >= 3) return [parts[0], parts[1], parts[2]];
  }
  return null;
}

/**
 * Advance a force-layout simulation in place by `iter` iterations, starting
 * from `done` of `total` (used to compute the cooling factor). Mutates the
 * input `pos` map. Extracted so the chunked rAF loop can resume smoothly.
 */
function advanceForce(
  pos: Map<string, XY & { vx: number; vy: number }>,
  nodes: Job[],
  edges: LineageEdge[],
  iter: number,
  done: number,
  total: number,
  width = CANVAS_WIDTH,
  height = CANVAS_HEIGHT,
): void {
  const N = nodes.length;
  if (N === 0) return;
  const k = Math.sqrt((width * height) / N);
  const REPULSION = k * k * 1.6;
  const ATTRACTION = 0.05;
  const CENTERING = 0.012;
  const DAMPING = 0.86;
  const MAX_VEL = 40;

  for (let it = 0; it < iter; it++) {
    const overallIter = done + it;
    const cooling = 1 - overallIter / total;

    // Repulsion
    for (let i = 0; i < N; i++) {
      const a = pos.get(nodes[i].id)!;
      for (let j = i + 1; j < N; j++) {
        const b = pos.get(nodes[j].id)!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          d2 = 1;
          dx = (Math.random() - 0.5) * 2;
          dy = (Math.random() - 0.5) * 2;
        }
        const d = Math.sqrt(d2);
        const f = REPULSION / d2;
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
    }
    // Attraction
    for (const e of edges) {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const f = ATTRACTION * (d - k * 1.4);
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }
    // Centering + integrate
    for (const n of nodes) {
      const p = pos.get(n.id)!;
      p.vx += (width / 2 - p.x) * CENTERING;
      p.vy += (height / 2 - p.y) * CENTERING;
      p.vx *= DAMPING;
      p.vy *= DAMPING;
      const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      if (v > MAX_VEL) {
        p.vx = (p.vx / v) * MAX_VEL;
        p.vy = (p.vy / v) * MAX_VEL;
      }
      p.x += p.vx * cooling;
      p.y += p.vy * cooling;
    }
  }
}
