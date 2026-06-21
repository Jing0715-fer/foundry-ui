'use client';

import * as React from 'react';
import { Copy, Dna, ScrollText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Standard amino acid one-letter codes grouped by property for color coding
const AA_GROUPS: Record<string, { color: string; label: string }> = {
  // Hydrophobic
  A: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  V: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  L: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  I: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  M: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  F: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Aromatic' },
  W: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Aromatic' },
  P: { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
  // Polar
  S: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
  T: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
  N: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
  Q: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
  Y: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Aromatic' },
  C: { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
  // Positive
  K: { color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', label: 'Basic' },
  R: { color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', label: 'Basic' },
  H: { color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', label: 'Basic' },
  // Negative
  D: { color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', label: 'Acidic' },
  E: { color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', label: 'Acidic' },
  // Special
  G: { color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', label: 'Glycine' },
  X: { color: 'bg-muted text-muted-foreground', label: 'Any / unknown' },
  // Non-standard (MSE etc., shown as M)
};

// Three-letter to one-letter mapping for common residues
const THREE_TO_ONE: Record<string, string> = {
  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G',
  HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P', SER: 'S',
  THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
  MSE: 'M', SEC: 'U', PYL: 'O',
};

export interface SequenceRow {
  id: string;
  label: string; // e.g. "Chain A" or "seq_0"
  sequence: string;
  description?: string;
}

interface SequenceViewerProps {
  rows: SequenceRow[];
  title?: string;
  /** Wrap width — residues per line (defaults to 60) */
  wrapWidth?: number;
  /** Show position ruler every N residues */
  rulerEvery?: number;
  className?: string;
}

export function SequenceViewer({
  rows,
  title,
  wrapWidth = 60,
  rulerEvery = 10,
  className,
}: SequenceViewerProps) {
  if (!rows || rows.length === 0) {
    return (
      <div className="rounded-md border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
        No sequence output.
      </div>
    );
  }

  return (
    <div className={cn('space-y-3', className)}>
      {title && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Dna className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-medium">{title}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const fasta = rows
                .map(
                  (r) =>
                    `>${r.label}${r.description ? ' ' + r.description : ''}\n${r.sequence}`,
                )
                .join('\n');
              navigator.clipboard.writeText(fasta).then(() => toast.success('FASTA copied'));
            }}
          >
            <Copy className="mr-1 h-3 w-3" /> Copy FASTA
          </Button>
        </div>
      )}
      <div className="space-y-3">
        {rows.map((row) => (
          <SequenceBlock
            key={row.id}
            row={row}
            wrapWidth={wrapWidth}
            rulerEvery={rulerEvery}
          />
        ))}
      </div>
      <Legend />
    </div>
  );
}

function SequenceBlock({
  row,
  wrapWidth,
  rulerEvery,
}: {
  row: SequenceRow;
  wrapWidth: number;
  rulerEvery: number;
}) {
  const seq = row.sequence.toUpperCase();
  const lines: string[] = [];
  for (let i = 0; i < seq.length; i += wrapWidth) {
    lines.push(seq.slice(i, i + wrapWidth));
  }
  return (
    <div className="overflow-x-auto rounded-md border bg-background/60">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-[10px]">{row.label}</Badge>
          {row.description && (
            <span className="truncate text-[11px] text-muted-foreground">{row.description}</span>
          )}
        </div>
        <span className="text-[10px] text-muted-foreground">{seq.length} residues</span>
      </div>
      <div className="space-y-0.5 p-3 font-mono text-xs leading-relaxed">
        {lines.map((line, lineIdx) => {
          const start = lineIdx * wrapWidth;
          return (
            <div key={lineIdx} className="flex items-start gap-2">
              <span className="select-none text-right text-[10px] text-muted-foreground/70 w-10 shrink-0 pt-1">
                {start + 1}
              </span>
              <div className="flex flex-wrap items-start gap-0">
                {line.split('').map((aa, i) => {
                  const idx = start + i;
                  const group = AA_GROUPS[aa] ?? AA_GROUPS['X'];
                  const showRuler = (idx + 1) % rulerEvery === 0;
                  return (
                    <span key={i} className="inline-flex flex-col items-center">
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-semibold',
                          group.color,
                        )}
                        title={`${aa} · ${group.label} · #${idx + 1}`}
                      >
                        {aa}
                      </span>
                      {showRuler && (
                        <span className="mt-0.5 h-1 text-[8px] text-muted-foreground/60">
                          {idx + 1}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Legend() {
  const items: { color: string; label: string }[] = [
    { color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', label: 'Hydrophobic' },
    { color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', label: 'Polar' },
    { color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', label: 'Basic (+)' },
    { color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', label: 'Acidic (−)' },
    { color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', label: 'Glycine' },
    { color: 'bg-muted text-muted-foreground', label: 'Any / X' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 px-3 py-2">
      <ScrollText className="h-3 w-3 text-muted-foreground" />
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Legend
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((it) => (
          <span key={it.label} className="flex items-center gap-1">
            <span className={cn('inline-flex h-3 w-3 rounded', it.color)} />
            <span className="text-[10px] text-muted-foreground">{it.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// Helper to parse a FASTA string into SequenceRow[]
export function parseFasta(fasta: string): SequenceRow[] {
  const rows: SequenceRow[] = [];
  let current: SequenceRow | null = null;
  for (const line of fasta.split(/\r?\n/)) {
    if (line.startsWith('>')) {
      const header = line.slice(1).trim();
      const [label, ...rest] = header.split(/\s+/);
      current = {
        id: label || `seq_${rows.length}`,
        label: label || `seq_${rows.length}`,
        sequence: '',
        description: rest.join(' '),
      };
      rows.push(current);
    } else if (current) {
      current.sequence += line.trim();
    }
  }
  return rows;
}

// Helper to convert a 3-letter sequence like "MSE ALA GLY" or "(MSE)AAG" into one-letter
export function threeToOne(seq: string): string {
  // Handle (MSE) parenthesized notation
  let out = seq.replace(/\(([^)]+)\)/g, (_, name) => {
    const upper = String(name).toUpperCase();
    return THREE_TO_ONE[upper] ?? 'X';
  });
  // Handle space-separated 3-letter codes
  if (/\s/.test(out)) {
    out = out
      .split(/\s+/)
      .map((tok) => THREE_TO_ONE[tok.toUpperCase()] ?? (tok.length === 1 ? tok.toUpperCase() : 'X'))
      .join('');
  }
  // Keep only valid AA chars
  return out
    .split('')
    .filter((c) => /[A-Z]/.test(c))
    .join('');
}
