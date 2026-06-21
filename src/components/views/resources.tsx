'use client';

import * as React from 'react';
import {
  HelpCircle,
  Search,
  Lightbulb,
  BookOpen,
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  Tag,
  Sparkles,
  Terminal,
  Github,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SectionTitle } from '@/components/shared/ui';
import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Data — FAQ, Troubleshooting, Glossary
// ---------------------------------------------------------------------------

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  tags: string[];
  category: 'getting-started' | 'design' | 'running' | 'results' | 'advanced';
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'How do I install Foundry and download the model weights?',
    answer:
      'Install Foundry via pip: `pip install "rc-foundry[all]"`. Then download base model weights with `foundry install base-models --checkpoint-dir ~/.foundry/checkpoints`. Use `foundry list-available` to see all installable models and `foundry list-installed` to verify what you already have. The Checkpoints view in this UI mirrors these commands and shows progress bars for each download.',
    tags: ['install', 'cli', 'weights', 'checkpoints'],
    category: 'getting-started',
  },
  {
    id: 'faq-2',
    question: 'What is the difference between RFD3, RFD3NA, RF3, and the MPNN family?',
    answer:
      'RFD3 (RFdiffusion3) is an all-atom generative model for de novo protein structure design under complex constraints. RFD3NA extends it to design nucleic acid structures. RF3 (RosettaFold3) is a structure prediction network — given a sequence (and optionally an MSA), it predicts the 3D structure. ProteinMPNN, LigandMPNN, and SolubleMPNN are inverse-folding models: given a structure (backbone), they design a sequence likely to fold into it. A typical workflow: RFD3 designs a backbone → MPNN designs a sequence → RF3 verifies the sequence folds back to the target.',
    tags: ['models', 'rfd3', 'rf3', 'mpnn', 'workflow'],
    category: 'getting-started',
  },
  {
    id: 'faq-3',
    question: 'How do I chain an RFD3 design with MPNN inverse folding and RF3 verification?',
    answer:
      'Open the Pipeline Builder view (G P). Drag in three stages: an RFD3 Designer, an MPNN Inverse Folder, and an RF3 Folder. Connect RFD3\'s `out_dir` output to MPNN\'s `inputs` input — the backbone PDBs flow through. Then connect MPNN\'s sequence output to RF3\'s input. Hit "Run pipeline" and the UI executes each stage sequentially, threading outputs to inputs. You can also do this manually by running each designer, copying output paths, and pasting them as inputs to the next stage.',
    tags: ['pipeline', 'workflow', 'rfd3', 'mpnn', 'rf3'],
    category: 'advanced',
  },
  {
    id: 'faq-4',
    question: 'What input format does RFD3 expect for contigs and hotspots?',
    answer:
      'RFD3 uses a JSON input file specifying `contigs` (the designable regions) and optional `hotspot_res` (residues to target for binder design). A contig entry like `["A1-70/0 70-100"]` means: chain A residues 1-70 are held fixed, then a 70-100 residue linker is designed. The `/0` denotes a chain break. Hotspots are `[chain, resnum]` pairs like `["A", 23]`. Use the RFD3 Designer\'s contig editor to build these visually — it generates valid JSON for you.',
    tags: ['rfd3', 'contigs', 'input', 'json', 'design'],
    category: 'design',
  },
  {
    id: 'faq-5',
    question: 'Why does my job stay in "queued" status for so long?',
    answer:
      'Foundry runs jobs sequentially by default — only one GPU job runs at a time. If a job is queued behind a long-running design, it will wait. Check the Jobs view to see queue position. You can cancel the blocking job (select it → Cancel) to let yours start, or adjust concurrency in Settings → Environment. In simulated mode, the UI adds artificial latency to mimic GPU runtime — real deployments will queue against actual GPU availability.',
    tags: ['jobs', 'queue', 'running', 'gpu'],
    category: 'running',
  },
  {
    id: 'faq-6',
    question: 'How do I read the metrics in the Compare view?',
    answer:
      'The Compare view shows side-by-side metrics across up to 3 selected jobs. Green-highlighted values are "best in class" for that metric (lower is better for clash/RMSD/loss, higher is better for pLDDT/sciDDG). The Radar tab normalizes all metrics to a 0-1 scale for visual comparison. The Diff tab shows parameter differences (input JSON) between jobs — useful for understanding which settings drove a better outcome.',
    tags: ['compare', 'metrics', 'analysis', 'radar'],
    category: 'results',
  },
  {
    id: 'faq-7',
    question: 'What does pLDDT mean and what is a good score?',
    answer:
      'pLDDT (predicted Local Distance Difference Test) is a per-residue confidence score from 0-100 predicting how well the predicted structure matches the true structure. Above 90 = very high confidence (ordered, well-folded). 70-90 = confident. 50-70 = low confidence. Below 50 = very low (likely disordered). For design validation via RF3 self-fold, you generally want mean pLDDT > 80 across the designed region.',
    tags: ['metrics', 'plddt', 'rf3', 'confidence'],
    category: 'results',
  },
  {
    id: 'faq-8',
    question: 'Can I run LigandMPNN with a small molecule instead of a protein?',
    answer:
      'Yes. LigandMPNN was designed for both protein and small-molecule contexts. In the MPNN Designer, switch the model type to `ligand_mpnn` and provide an input PDB with the ligand as a HETATM record. The model will design protein sequence around the ligand. Use `is_legacy_weights=true` if you need backward compatibility with older LigandMPNN checkpoints.',
    tags: ['ligandmpnn', 'mpnn', 'small-molecule', 'design'],
    category: 'design',
  },
  {
    id: 'faq-9',
    question: 'How do I add an MSA to my RF3 folding job?',
    answer:
      'RF3 can fold with or without an MSA. To use an MSA, prepare an A3M-format alignment file and pass its path via the `msa_path` parameter in the RF3 Folder view. Without an MSA, RF3 runs in "single-sequence" mode — faster but less accurate for homologous proteins. Use the MMseqs2 or Jackhmmer to generate MSAs from sequence databases.',
    tags: ['rf3', 'msa', 'alignment', 'folding'],
    category: 'design',
  },
  {
    id: 'faq-10',
    question: 'Where are my job outputs stored?',
    answer:
      'By default, outputs go to the `out_dir` you specify when launching a job — typically `~/.foundry/runs/<job-id>/`. Each job produces a `trajectories/` folder (if `dump_trajectories=true`), a `outputs/` folder with final PDB/CIF files, and a `metrics.json` summary. The Jobs view links to these outputs; click any completed job to see its file list. In simulated mode, the UI generates placeholder output paths.',
    tags: ['outputs', 'files', 'storage', 'jobs'],
    category: 'running',
  },
  {
    id: 'faq-11',
    question: 'How do I resume a cancelled or failed job?',
    answer:
      'In the Jobs view, select the cancelled/failed job and click "Re-run". This creates a new job with the same parameters. If you want to resume from a checkpoint (instead of restarting from scratch), use the `--ckpt_path` flag pointing to a saved checkpoint file. RFD3 dumps checkpoints periodically when `dump_trajectories=true`; RF3 saves final-state checkpoints by default.',
    tags: ['jobs', 'rerun', 'checkpoint', 'cancel'],
    category: 'running',
  },
  {
    id: 'faq-12',
    question: 'What are the keyboard shortcuts for navigating the UI?',
    answer:
      'Press `?` anywhere to see all shortcuts. Highlights: `Cmd/Ctrl+K` opens the command palette. `G` followed by `O/J/C/T/P/A/L/M` jumps to Overview/Jobs/Compare/Timeline/Pipeline/Analytics/Lineage/Templates. `D/R/F/M` jumps to RFD3/RF3/Docs/MPNN designers. `Esc` closes any overlay. `?` toggles the shortcuts cheatsheet.',
    tags: ['shortcuts', 'keyboard', 'navigation'],
    category: 'getting-started',
  },
];

interface TroubleItem {
  id: string;
  symptom: string;
  cause: string;
  fix: string;
  severity: 'low' | 'medium' | 'high';
}

const TROUBLE_ITEMS: TroubleItem[] = [
  {
    id: 'tr-1',
    symptom: 'Job immediately fails with "checkpoint not found" error',
    cause:
      'The model checkpoint file is missing or the `--checkpoint-dir` path is wrong. The CLI can\'t find the weights required to run the model.',
    fix: 'Open the Checkpoints view and verify the model shows as "installed". If not, run `foundry install <model>` to download weights. In Settings → Environment, confirm the checkpoint directory path matches where weights are stored (default `~/.foundry/checkpoints`).',
    severity: 'high',
  },
  {
    id: 'tr-2',
    symptom: 'RFD3 design runs but produces only 1 trajectory instead of N',
    cause:
      'The `contig_map` or `num_designs` parameter wasn\'t set correctly, or `skip_existing=true` is causing the model to skip already-generated designs.',
    fix: 'In the RFD3 Designer, check the "Number of designs" field (defaults to 1 — increase to 8-50 for typical runs). Ensure `skip_existing=false` for fresh runs. Also verify the output directory is empty or use a fresh path.',
    severity: 'medium',
  },
  {
    id: 'tr-3',
    symptom: 'MPNN produces sequences but RF3 says they don\'t fold back',
    cause:
      'The inverse-folded sequence may not actually fold to the designed backbone. This is common — MPNN optimizes for sequence likelihood given the backbone, not for folding fidelity. Mean pLDDT < 50 on RF3 self-fold is a red flag.',
    fix: 'Run MPNN with `sampling_temp=0.1` (more deterministic) instead of the default 0.2. Generate 5-10 sequences per backbone and run RF3 on all of them — pick the best. Consider SolubleMPNN if expression is also a concern.',
    severity: 'medium',
  },
  {
    id: 'tr-4',
    symptom: 'Out-of-memory (OOM) errors on long contigs or large proteins',
    cause:
      'RFdiffusion3 and RF3 are memory-intensive. Designs over 600 residues or MSAs over 5000 sequences often exceed GPU memory.',
    fix: 'Reduce contig length, split the design into subdomains, or use a smaller MSA (top 2000 sequences by coverage). RF3 has a `max_seq_len` parameter — lower it. For RFD3, reduce `length_sequence` or use the `chunk_size` argument to trade speed for memory.',
    severity: 'high',
  },
  {
    id: 'tr-5',
    symptom: 'LigandMPNN ignores the ligand in my input PDB',
    cause:
      'The ligand may be missing HETATM records, have non-standard residue names, or be in a separate chain that LigandMPNN isn\'t configured to read.',
    fix: 'Open the PDB and confirm the ligand is in HETATM records with a 3-letter residue code (e.g., `LIG`, `ATP`). Pass `--ligand_chain A` (or whichever chain) explicitly. Use `obabel` or `pdb-tools` to standardize the file format if needed.',
    severity: 'low',
  },
  {
    id: 'tr-6',
    symptom: 'Pipeline Builder stage output doesn\'t flow to next stage',
    cause:
      'Stage connections require explicit input/output mapping. If stage B doesn\'t see stage A\'s output, the connection is missing or the variable name is wrong.',
    fix: 'In the Pipeline Builder, click the connector arrow between stages and verify the "from" output variable matches the "to" input variable. Re-drag the connection if needed. Hover over a stage to see its available inputs/outputs in the tooltip.',
    severity: 'low',
  },
  {
    id: 'tr-7',
    symptom: 'Timeline shows jobs at wrong times or with negative duration',
    cause:
      'This is a known display issue when job `createdAt` and `startedAt` timestamps are very close (under 1 second). The Gantt chart rounds to the nearest pixel.',
    fix: 'Usually harmless. If it bothers you, sort by start time instead of created time. The Compare view shows accurate durations in seconds.',
    severity: 'low',
  },
  {
    id: 'tr-8',
    symptom: 'Live log stream shows "disconnected" and never updates',
    cause:
      'The socket.io service (port 3003 via gateway) isn\'t reachable. This is common in local dev where the gateway isn\'t running — the UI falls back to the seeded `initialLogs` from the job record.',
    fix: 'In production (via the Caddy gateway on port 81), the connection works automatically. In local dev, you can start the events service directly: `cd mini-services/job-events && bun run dev`. The Logs tab still shows the seeded log backlog regardless of socket connection.',
    severity: 'medium',
  },
];

interface GlossaryItem {
  term: string;
  definition: string;
  category: 'model' | 'metric' | 'input' | 'output' | 'method';
}

const GLOSSARY_ITEMS: GlossaryItem[] = [
  { term: 'Backbone', definition: 'The main chain of a protein (N-CA-C-O atoms), excluding side chains. MPNN designs sequences conditioned on the backbone.', category: 'input' },
  { term: 'Contig', definition: 'A contiguous segment of a protein structure used in RFD3 design. Specifies which residues to keep fixed and which to design.', category: 'input' },
  { term: 'Hotspot residue', definition: 'A specific residue on a target protein that a binder should contact. Used in RFD3 binder design.', category: 'input' },
  { term: 'pLDDT', definition: 'Predicted Local Distance Difference Test. Per-residue confidence score (0-100) from RF3/AlphaFold. Higher = more confident.', category: 'metric' },
  { term: 'pAE', definition: 'Predicted Aligned Error. Per-residue-pair error estimate from RF3. Lower = more confident relative position.', category: 'metric' },
  { term: 'RMSD', definition: 'Root Mean Square Deviation. Measures structural similarity in Angstroms. Lower = more similar to reference.', category: 'metric' },
  { term: 'scTTM', definition: 'Single-chain Total Thiol Modifier. A geometry metric for binder interfaces.', category: 'metric' },
  { term: 'sciDDG', definition: 'Single-chain interface ΔΔG. Predicted binding energy in kcal/mol. Negative = favorable binding.', category: 'metric' },
  { term: 'Clash score', definition: 'Number of atom-atom distances below 0.4× sum of van der Waals radii. Should be near 0 for a valid structure.', category: 'metric' },
  { term: 'MSA', definition: 'Multiple Sequence Alignment. Aligned sequences of homologs. RF3 uses MSAs to inform folding; deeper MSAs = more accurate.', category: 'input' },
  { term: 'A3M', definition: 'A3M is a MSA file format similar to A2M but with lowercase insertions. Used by RF3 and AlphaFold.', category: 'input' },
  { term: 'Inverse folding', definition: 'The task of designing a protein sequence that folds into a given 3D backbone. MPNN family solves this.', category: 'method' },
  { term: 'De novo design', definition: 'Designing a protein from scratch (no template). RFD3 performs de novo backbone design.', category: 'method' },
  { term: 'Self-fold', definition: 'Running RF3 on a sequence (typically the MPNN output for a designed backbone) to verify it folds back to the target structure.', category: 'method' },
  { term: 'Trajectory', definition: 'A single design sample from a generative model run. RFD3 produces N trajectories per design call (N = `num_designs`).', category: 'output' },
  { term: 'Checkpoint', definition: 'A saved model weights file. Foundry downloads these via `foundry install`. Each model has its own checkpoint(s).', category: 'model' },
  { term: 'RFdiffusion3', definition: 'All-atom generative model for protein structure design under complex constraints. Updated from RFdiffusion with multi-modal inputs.', category: 'model' },
  { term: 'RosettaFold3', definition: 'All-atom biomolecular structure prediction network. Predicts 3D structure from sequence + optional MSA + optional templates.', category: 'model' },
  { term: 'ProteinMPNN', definition: 'Inverse-folding neural network for protein sequence design given a backbone. MPNN = Message Passing Neural Network.', category: 'model' },
  { term: 'LigandMPNN', definition: 'Extension of ProteinMPNN that conditions on ligand atoms (small molecules, ions, nucleic acids) in addition to the protein backbone.', category: 'model' },
  { term: 'SolubleMPNN', definition: 'MPNN variant trained to produce soluble proteins (better expressed in E. coli). Use for wet-lab candidates.', category: 'model' },
];

const CATEGORY_LABELS: Record<FaqItem['category'], string> = {
  'getting-started': 'Getting Started',
  design: 'Design',
  running: 'Running Jobs',
  results: 'Interpreting Results',
  advanced: 'Advanced',
};

const GLOSSARY_CATEGORY_META: Record<GlossaryItem['category'], { label: string; cls: string }> = {
  model: { label: 'Model', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' },
  metric: { label: 'Metric', cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/30' },
  input: { label: 'Input', cls: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30' },
  output: { label: 'Output', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30' },
  method: { label: 'Method', cls: 'bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-500/30' },
};

const SEVERITY_META: Record<TroubleItem['severity'], { label: string; cls: string; icon: LucideIcon }> = {
  low: { label: 'Low', cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30', icon: Lightbulb },
  medium: { label: 'Medium', cls: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30', icon: AlertTriangle },
  high: { label: 'High', cls: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30', icon: AlertTriangle },
};

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="rounded-sm bg-primary/30 px-0.5 text-foreground">
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

function ResourceCard({
  icon: Icon,
  title,
  description,
  href,
  external,
  accent,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
  external?: boolean;
  accent: string;
}) {
  return (
    <a
      href={href}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      className="depth-shadow-17r hover-lift-16e hover-glow-24r group block h-full rounded-lg border bg-card p-4 transition-all hover:border-primary/40"
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'icon-tile-17r flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
            accent,
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h4 className="text-sm font-semibold leading-tight">{title}</h4>
            {external && <ExternalLink className="h-3 w-3 text-muted-foreground" />}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </a>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function ResourcesView() {
  const [query, setQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState<FaqItem['category'] | 'all'>('all');
  const setActiveView = useAppStore((s) => s.setActiveView);

  const filteredFaqs = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, activeCategory]);

  const filteredTrouble = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TROUBLE_ITEMS;
    return TROUBLE_ITEMS.filter(
      (t) =>
        t.symptom.toLowerCase().includes(q) ||
        t.cause.toLowerCase().includes(q) ||
        t.fix.toLowerCase().includes(q),
    );
  }, [query]);

  const filteredGlossary = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...GLOSSARY_ITEMS].sort((a, b) => a.term.localeCompare(b.term));
    return GLOSSARY_ITEMS.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q),
    ).sort((a, b) => a.term.localeCompare(b.term));
  }, [query]);

  const totalResults =
    filteredFaqs.length + filteredTrouble.length + filteredGlossary.length;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="gradient-border-17r ambient-glow-17r overflow-hidden border-none bg-gradient-to-br from-chart-3/90 to-primary/90 text-primary-foreground noise-overlay-16e">
        <CardContent className="relative p-6">
          <div className="grid-pattern-16e pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <Badge className="mb-2 border-white/20 bg-white/15 text-primary-foreground">
              <HelpCircle className="mr-1 h-3 w-3" /> Help Center
            </Badge>
            <h2 className="gradient-text-16e shimmer-accent-17r text-2xl font-bold text-white">
              Resources &amp; Knowledge Base
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-primary-foreground/85">
              Searchable FAQs, troubleshooting guides, and a glossary of protein-design terms.
              Find quick answers and learn how to get the most out of Foundry.
            </p>

            {/* Search bar */}
            <div className="mt-4 max-w-xl">
              <div className="focus-ring-soft-24r input-focus-glow-16e relative rounded-lg border border-transparent">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary-foreground/60" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search FAQs, troubleshooting, glossary…"
                  className="border-white/20 bg-white/10 pl-9 text-primary-foreground placeholder:text-primary-foreground/50 focus-visible:border-white/40 focus-visible:ring-white/20"
                  aria-label="Search knowledge base"
                />
                {query && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setQuery('')}
                    className="absolute right-1 top-1/2 h-7 -translate-y-1/2 text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground"
                  >
                    Clear
                  </Button>
                )}
              </div>
              {query && (
                <div className="mt-2 text-[11px] text-primary-foreground/70">
                  <span className="metric-pill-17r !bg-white/15 !text-primary-foreground !border-white/20">
                    {totalResults} result{totalResults === 1 ? '' : 's'}
                  </span>
                  <span className="ml-2">
                    across {filteredFaqs.length} FAQ{filteredFaqs.length === 1 ? '' : 's'},{' '}
                    {filteredTrouble.length} troubleshooting,{' '}
                    {filteredGlossary.length} glossary
                  </span>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick links */}
      <div>
        <SectionTitle
          title="Quick links"
          subtitle="Jump to the most-used resources."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="stagger-fade-17r" style={{ animationDelay: '0ms' }}>
            <ResourceCard
              icon={Github}
              title="GitHub Repository"
              description="Source code, issues, and releases for RosettaCommons/foundry."
              href="https://github.com/RosettaCommons/foundry"
              external
              accent="bg-foreground/10 text-foreground"
            />
          </div>
          <div className="stagger-fade-17r" style={{ animationDelay: '60ms' }}>
            <ResourceCard
              icon={BookOpen}
              title="Official Docs"
              description="Full CLI reference, tutorials, and model papers."
              href="https://rosettacommons.github.io/foundry/"
              external
              accent="bg-primary/10 text-primary"
            />
          </div>
          <div className="stagger-fade-17r" style={{ animationDelay: '120ms' }}>
            <ResourceCard
              icon={Terminal}
              title="CLI Reference"
              description="Built-in reference for foundry, rfd3, rf3, mpnn commands."
              href="#docs"
              accent="bg-chart-3/10 text-chart-3"
            />
          </div>
          <div className="stagger-fade-17r" style={{ animationDelay: '180ms' }}>
            <ResourceCard
              icon={Sparkles}
              title="Take Onboarding Tour"
              description="New here? Walk through the main views in 30 seconds."
              href="#tour"
              accent="bg-chart-4/10 text-chart-4"
            />
          </div>
        </div>
      </div>

      <hr className="section-divider-21r" aria-hidden="true" />

      {/* Tabs: FAQ / Troubleshooting / Glossary */}
      <Tabs defaultValue="faq" className="space-y-4">
        <TabsList className="w-full justify-start gap-1 overflow-x-auto">
          <TabsTrigger value="faq" className="tab-underline-16e gap-1.5">
            <HelpCircle className="h-3.5 w-3.5" /> FAQ
            <Badge variant="secondary" className="ml-1 text-[10px]">
              {filteredFaqs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="trouble" className="tab-underline-16e gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" /> Troubleshooting
            <Badge variant="secondary" className="ml-1 text-[10px]">
              {filteredTrouble.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="glossary" className="tab-underline-16e gap-1.5">
            <BookOpen className="h-3.5 w-3.5" /> Glossary
            <Badge variant="secondary" className="ml-1 text-[10px]">
              {filteredGlossary.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* FAQ tab */}
        <TabsContent value="faq" className="space-y-3">
          {/* Category filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Category:
            </span>
            <Button
              variant={activeCategory === 'all' ? 'default' : 'outline'}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setActiveCategory('all')}
            >
              All
            </Button>
            {(Object.keys(CATEGORY_LABELS) as FaqItem['category'][]).map((cat) => (
              <Button
                key={cat}
                variant={activeCategory === cat ? 'default' : 'outline'}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setActiveCategory(cat)}
              >
                {CATEGORY_LABELS[cat]}
              </Button>
            ))}
          </div>

          {filteredFaqs.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                <Search className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No FAQs match your search. Try a different keyword or clear the filter.
              </CardContent>
            </Card>
          ) : (
            <Card className="depth-shadow-17r">
              <CardContent className="p-2">
                <Accordion type="single" collapsible className="w-full">
                  {filteredFaqs.map((item, idx) => (
                    <AccordionItem
                      key={item.id}
                      value={item.id}
                      className="border-b last:border-b-0"
                    >
                      <AccordionTrigger className="px-3 py-3 text-left text-sm hover:no-underline">
                        <div className="flex flex-1 items-start gap-3">
                          <Badge
                            variant="outline"
                            className="shrink-0 text-[10px] uppercase tracking-wider"
                          >
                            {CATEGORY_LABELS[item.category]}
                          </Badge>
                          <span className="flex-1">
                            <HighlightedText text={item.question} query={query} />
                          </span>
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="px-3 pb-3 pt-1 text-sm text-muted-foreground">
                        <div className="help-callout-21r rounded-md bg-muted/30 p-3 leading-relaxed">
                          <HighlightedText text={item.answer} query={query} />
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Tag className="h-3 w-3 text-muted-foreground" />
                          {item.tags.map((tag) => (
                            <button
                              key={tag}
                              onClick={() => setQuery(tag)}
                              className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                            >
                              {tag}
                            </button>
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Troubleshooting tab */}
        <TabsContent value="trouble" className="space-y-3">
          {filteredTrouble.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                <Search className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No troubleshooting entries match your search.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredTrouble.map((item) => {
                const sev = SEVERITY_META[item.severity];
                const SevIcon = sev.icon;
                return (
                  <Card key={item.id} className="hover-glow-24r depth-shadow-17r card-glow-16e overflow-hidden">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-sm leading-snug">
                          <HighlightedText text={item.symptom} query={query} />
                        </CardTitle>
                        <Badge variant="outline" className={cn('shrink-0 gap-1 text-[10px]', sev.cls)}>
                          <SevIcon className="h-3 w-3" /> {sev.label}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Cause
                        </div>
                        <p className="text-muted-foreground">
                          <HighlightedText text={item.cause} query={query} />
                        </p>
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Fix
                        </div>
                        <p className="text-foreground/90">
                          <HighlightedText text={item.fix} query={query} />
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Glossary tab */}
        <TabsContent value="glossary" className="space-y-3">
          {filteredGlossary.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                <Search className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No glossary terms match your search.
              </CardContent>
            </Card>
          ) : (
            <div className="grid-auto-fit-21r grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGlossary.map((item) => {
                const cat = GLOSSARY_CATEGORY_META[item.category];
                return (
                  <Card
                    key={item.term}
                    className="hover-glow-24r card-glow-16e depth-shadow-17r border-border/60 bg-card/60"
                  >
                    <CardContent className="p-4">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold leading-tight">
                          <HighlightedText text={item.term} query={query} />
                        </h4>
                        <Badge variant="outline" className={cn('shrink-0 text-[9px] uppercase tracking-wider', cat.cls)}>
                          {cat.label}
                        </Badge>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        <HighlightedText text={item.definition} query={query} />
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Still stuck? */}
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 p-6 text-center sm:flex-row sm:text-left">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold">Still stuck?</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Browse the full CLI reference and example inputs, or open a GitHub issue
              for bugs and feature requests.
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="btn-press-16e gap-1.5"
              onClick={() => setActiveView('docs')}
            >
              <BookOpen className="h-3.5 w-3.5" /> Docs &amp; Examples
              <ArrowRight className="h-3 w-3" />
            </Button>
            <a href="https://github.com/RosettaCommons/foundry/issues" target="_blank" rel="noopener noreferrer">
              <Button variant="default" size="sm" className="btn-press-16e gap-1.5">
                <Github className="h-3.5 w-3.5" /> Open an issue
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
