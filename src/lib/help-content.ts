import type { AppView } from './store';

/**
 * Searchable in-app help content for the Foundry UI Help & Search overlay.
 *
 * Articles are written in a tiny markdown-ish subset:
 *   - "# H1", "## H2", "### H3"  → headings
 *   - "- " or "* "               → unordered list items
 *   - "1. " / "2. " ...          → ordered list items
 *   - ``` on its own line        → fenced code block (until next ```)
 *   - `inline code`              → inline code span
 *   - **bold**                   → bold
 *
 * The renderer in src/components/help-overlay.tsx parses this subset and
 * emits semantic React elements. There is no @tailwindcss/typography
 * dependency — all styling is plain Tailwind utilities on the emitted nodes.
 */

export type HelpCategory =
  | 'getting-started'
  | 'rfd3'
  | 'rf3'
  | 'mpnn'
  | 'pipeline'
  | 'cli'
  | 'troubleshooting'
  | 'faq';

export interface HelpArticle {
  id: string;
  title: string;
  category: HelpCategory;
  /** 1-2 sentence summary shown in result rows. */
  excerpt: string;
  /** Markdown-ish content. 100-300 words per article. */
  body: string;
  /** Lowercase keywords that should boost search relevance. */
  keywords: string[];
  /** If set, the article panel offers an "Open related view" button. */
  relatedView?: AppView;
  /** Optional: links to related articles (ids). */
  relatedArticleIds?: string[];
  /** Optional: pin weight for the "Popular articles" empty state. Higher = more popular. */
  popularity?: number;
}

export const HELP_CATEGORY_LABELS: Record<HelpCategory, string> = {
  'getting-started': 'Getting started',
  rfd3: 'RFD3',
  rf3: 'RF3',
  mpnn: 'MPNN',
  pipeline: 'Pipeline',
  cli: 'CLI',
  troubleshooting: 'Troubleshooting',
  faq: 'FAQ',
};

export const HELP_ARTICLES: HelpArticle[] = [
  // --------------------------------------------------------------------------
  // Getting started (3)
  // --------------------------------------------------------------------------
  {
    id: 'welcome',
    title: 'Welcome to Foundry UI',
    category: 'getting-started',
    excerpt:
      'A 60-second tour of what the Foundry UI is, who it is for, and what each main view does.',
    keywords: ['welcome', 'intro', 'overview', 'start', 'tour', 'foundry ui', 'dashboard'],
    relatedView: 'overview',
    relatedArticleIds: ['quick-start', 'keyboard-shortcuts', 'what-is-rfd3'],
    popularity: 100,
    body: `# Welcome to Foundry UI

Foundry UI is an unofficial, browser-based frontend for the
[RosettaCommons/foundry](https://github.com/RosettaCommons/foundry) protein-design
toolkit. It wraps the **real** foundry CLI (\`rfd3 design\`, \`rf3 fold\`, \`mpnn\`, …)
behind a friendlier interface so you can configure jobs, run them, and inspect
results without leaving the browser.

## The four pillars

1. **Designers** — RFD3, RF3, MPNN. Pick a model, fill in inputs, click Run.
2. **Job management** — Jobs queue, Timeline, Compare, Lineage, Analytics.
3. **Checkpoints** — install and manage model weights via \`foundry install\`.
4. **Docs & Help** — the Docs view plus this Help & Search panel.

## Where to go next

- New here? Read **Quick start: your first design**.
- Want the lay of the land? Press **\`?\`** for the keyboard cheat sheet, or click
  **Take tour** in the header for a guided walkthrough.
- Looking for something specific? Use the search box at the top of this panel.

## A note on simulation

By default, jobs run against a **simulated** backend so you can explore the UI
without GPU hardware. Every job still records real CLI args, real Hydra
overrides, and realistic metrics — so what you see is what the real CLI would
print. See **Can I use real CLI instead of simulated?** to switch.\
`,
  },

  {
    id: 'quick-start',
    title: 'Quick start: your first design',
    category: 'getting-started',
    excerpt:
      'Step-by-step: install checkpoints, design a backbone with RFD3, design its sequence with MPNN, and predict the structure with RF3.',
    keywords: ['quickstart', 'tutorial', 'first job', 'design', 'workflow', 'getting started'],
    relatedView: 'rfd3',
    relatedArticleIds: ['welcome', 'what-is-rfd3', 'mpnn-variants', 'interpreting-plddt'],
    popularity: 95,
    body: `# Quick start: your first design

This walkthrough produces a complete design — backbone → sequence → structure —
in three jobs. Estimated time: 5 minutes in simulation mode.

## 1. Install the base checkpoints

Open **Checkpoints** (\`G C\`) and click **Install base models**. This runs the
equivalent of:

\`\`\`bash
foundry install base-models
\`\`\`

Wait for the spinner on each card to flip to **Installed**.

## 2. Design a backbone with RFD3

1. Open **RFD3 Designer** (\`G R\`).
2. Click one of the example chips at the top — e.g. **Small helical bundle**.
3. Pick a checkpoint variant (Latest is fine).
4. Optionally bump \`num_designs\` to 4 to get more candidates.
5. Click **Run** (or press **⌘+Enter**).

The job appears in **Jobs** (\`G J\`) almost immediately with a live log feed.

## 3. Design a sequence with ProteinMPNN

1. Open the RFD3 job in Jobs and click **Send to MPNN** (or open **MPNN
   Designer** with \`G M\` and paste the output PDB path).
2. Set \`num_seqs=8\` and leave temperature at 0.1.
3. Run.

## 4. Predict the structure with RF3

1. Send any MPNN sequence to RF3 (\`G F\`).
2. Use the Latest checkpoint.
3. Run. Inspect the **pLDDT** and **pTM** scores in the result card — both
   should be above 0.7 for a confident design.

## 5. Compare and iterate

Open **Compare Jobs** (\`G B\`), select your RFD3 / MPNN / RF3 trio, and the
view will fuzzy-match common metrics across models.`,
  },

  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard shortcuts',
    category: 'getting-started',
    excerpt:
      'Cheat sheet: ⌘K for command palette, ? for shortcuts, G+letter for view navigation, Shift+? for help.',
    keywords: ['keyboard', 'shortcut', 'hotkey', 'cheat sheet', 'accessibility'],
    relatedArticleIds: ['welcome', 'quick-start'],
    popularity: 80,
    body: `# Keyboard shortcuts

## Global

- **\`⌘K\`** (or \`Ctrl+K\`) — open the command palette. Type to search every
  view, model, CLI command and example in the app.
- **\`?\`** — open this shortcuts cheat sheet.
- **\`Shift + ?\`** — open the Help & Search panel (this panel).
- **\`Esc\`** — close whatever overlay or dialog is open.

## Navigation (\`G\` then a letter)

Press \`G\`, release, then press the next key within 800 ms.

| Keys | Goes to |
| --- | --- |
| \`G O\` | Overview |
| \`G J\` | Jobs |
| \`G B\` | Compare |
| \`G T\` | Timeline |
| \`G P\` | Pipeline Builder |
| \`G A\` | Analytics |
| \`G L\` | Job Lineage |
| \`G R\` | RFD3 Designer |
| \`G F\` | RF3 Folder |
| \`G M\` | MPNN Designer |
| \`G C\` | Checkpoints |
| \`G D\` | Docs |
| \`G S\` | Settings |

## Inside designers

- **\`⌘+Enter\`** in any designer form — Run the job (same as the Run button).
- **\`Tab\` / \`Shift+Tab\`** — move between fields in declared order.

## Inside this Help panel

- **\`↑\` / \`↓\`** — move the selection between result rows.
- **\`Enter\`** — open the selected article in the right panel.
- **\`Esc\`** — close the panel.`,
  },

  // --------------------------------------------------------------------------
  // RFD3 (3)
  // --------------------------------------------------------------------------
  {
    id: 'what-is-rfd3',
    title: 'What is RFdiffusion3?',
    category: 'rfd3',
    excerpt:
      'RFdiffusion3 (RFD3) is a diffusion model for all-atom generative protein design under complex constraints — binders, enzymes, symmetric assemblies.',
    keywords: ['rfd3', 'rfdiffusion3', 'diffusion', 'design', 'all-atom', 'binder', 'symmetric'],
    relatedView: 'rfd3',
    relatedArticleIds: ['rfd3-binders', 'rfd3-symmetric', 'quick-start'],
    popularity: 90,
    body: `# What is RFdiffusion3?

**RFdiffusion3** (commonly abbreviated **RFD3**) is an all-atom diffusion model
for *de novo* protein design. Unlike earlier RFdiffusion variants that operated
on backbone-only representations, RFD3 conditions on the full atomic context —
including side-chains, small-molecule ligands, ions and nucleic acids — which
makes it suitable for designing proteins that need to recognise non-protein
partners.

## What it can do

- **Protein binder design** — both rigid and flexible targets.
- **Small-molecule binder design** — binders for drug-like compounds.
- **Enzyme active-site scaffolding** — place a catalytic motif and design a
  stable scaffold around it.
- **Symmetric assemblies** — C, N and D point-group symmetries.
- **Motif scaffolding / inpainting** — fill in missing structural context.
- **Nucleic-acid design** (via the **RFD3NA** checkpoint variant).

## How the UI drives it

The RFD3 Designer view produces a command of the form:

\`\`\`bash
rfd3 design \\
  out_dir=logs/demo \\
  inputs=models/rfd3/docs/examples/demo.json \\
  skip_existing=False \\
  dump_trajectories=True \\
  prevalidate_inputs=True
\`\`\`

Every visible form field maps to a Hydra key on that command line. Anything
you type in the **Hydra overrides** box is appended verbatim, so you can pass
arbitrary additional keys without UI support.

## Checkpoints

Two checkpoints are typically installed:
- \`rfd3-latest\` — recommended, includes bugfixes.
- \`rfd3-preprint\` — original preprint version, for reproducibility.

Install with \`foundry install base-models\` or pick individually in the
Checkpoints view.`,
  },

  {
    id: 'rfd3-binders',
    title: 'Designing binders with RFD3',
    category: 'rfd3',
    excerpt:
      'How to design a protein binder against a target structure using RFD3: contig syntax, target hotspots, and post-design validation with RF3.',
    keywords: ['binder', 'design', 'rfd3', 'contig', 'target', 'hotspot', 'interface'],
    relatedView: 'rfd3',
    relatedArticleIds: ['what-is-rfd3', 'interpreting-plddt', 'mpnn-variants'],
    popularity: 85,
    body: `# Designing binders with RFD3

Binder design is the canonical RFD3 use-case: given a target structure, design
a *novel* protein that binds a specific patch on its surface.

## Step 1 — Prepare the target

Provide the target as a PDB or CIF file. The target chain(s) should be clean:
remove waters, ligands you do not want RFD3 to condition on, and any
alternative conformers.

## Step 2 — Write the contig

RFD3 uses a **contig map** to describe what to design and what to keep fixed.
A typical binder contig looks like:

\`\`\`
A1-150/0 100-200
\`\`\`

Read this as: "chain A residues 1-150 are fixed (the target), then design a
new chain of length 100-200 residues". The \`/0\` marks the chain break.

## Step 3 — Pin hotspots

Without hotspots, RFD3 will find *any* interface. To bias toward a specific
epitope, list the target residues RFD3 should contact:

\`\`\`yaml
hotspot_res: [A45, A46, A47, A48, A49]
\`\`\`

## Step 4 — Run

In the UI, paste the contig into the **Contig** field and the hotspot list into
the **Hotspot residues** field (one per line), then click **Run**. Increase
\`num_designs\` to 8-16 to get a diverse pool.

## Step 5 — Validate with RF3

For each candidate binder:

1. Send the RFD3 output PDB to the **MPNN Designer** to design 4-8 sequences.
2. Send each MPNN sequence to the **RF3 Folder** to self-fold.
3. Keep candidates whose RF3 pLDDT > 0.7 *and* whose RF3-predicted interface
   RMSD against the original RFD3 model is < 2 Å.

See **Interpreting pLDDT and pTM scores** for what the confidence numbers mean.`,
  },

  {
    id: 'rfd3-symmetric',
    title: 'Symmetric design with RFD3',
    category: 'rfd3',
    excerpt:
      'Design Cn, Dn, and N-axial symmetric assemblies with RFD3 by setting the symmetry keyword and providing an asymmetric unit contig.',
    keywords: ['symmetric', 'symmetry', 'assembly', 'cyclic', 'dihedral', 'rfd3', 'oligomer'],
    relatedView: 'rfd3',
    relatedArticleIds: ['what-is-rfd3', 'rfd3-binders'],
    popularity: 70,
    body: `# Symmetric design with RFD3

RFD3 can design proteins with **point-group symmetry** — cyclic (Cn), dihedral
(Dn), and other N-axial groups — by replicating a single designed asymmetric
unit (ASU) according to the requested symmetry operation.

## When to use it

- **Cages** for displaying epitopes (vaccine scaffolds).
- **Homomers** with a defined oligomeric state.
- **Pore-forming** assemblies.

## How to enable it

Add the \`symmetry\` key to the Hydra overrides:

\`\`\`bash
rfd3 design \\
  inputs=asu.json \\
  out_dir=logs/cage \\
  symmetry=c3
\`\`\`

Valid values include \`c2\`, \`c3\`, \`c4\`, \`c5\`, \`c6\`, \`d2\`, \`d3\`,
\`d4\`, \`d5\`, \`d6\`, \`h\` (helical), and \`octahedral\` / \`icosahedral\`.

## The asymmetric unit contig

The contig should describe only **one** ASU. RFD3 will apply the symmetry
operation to generate the rest. A common pattern is:

\`\`\`
contigmap.contigs=[A1-20/0 60-80]
\`\`\`

Where \`A1-20\` is a fixed helix that nucleates the interface, and \`60-80\`
is the length of the designed ASU.

## Pitfalls

- **Interface quality** — symmetric designs often have small per-interface
  areas. Increase \`num_designs\` and filter on the per-interface pLDDT.
- **Self-clashes** — RFD3 rejects ASUs that clash under the symmetry
  operation. If you see many "filtered" outputs, shorten the ASU or switch to
  a lower-order symmetry first.
- **Symmetry vs. ligand context** — if you also condition on a ligand, the
  ligand must lie on a symmetry-compatible position (e.g. on the symmetry
  axis for cyclic designs).`,
  },

  // --------------------------------------------------------------------------
  // RF3 (2)
  // --------------------------------------------------------------------------
  {
    id: 'what-is-rf3',
    title: 'What is RosettaFold3?',
    category: 'rf3',
    excerpt:
      'RosettaFold3 (RF3) is an all-atom biomolecular structure prediction network — competitive with AlphaFold3 for proteins, ligands and nucleic acids.',
    keywords: ['rf3', 'rosettafold3', 'structure prediction', 'folding', 'all-atom', 'alphafold'],
    relatedView: 'rf3',
    relatedArticleIds: ['interpreting-plddt', 'what-is-rfd3', 'mpnn-variants'],
    popularity: 88,
    body: `# What is RosettaFold3?

**RoseTTAFold3** (RF3) is an all-atom biomolecular structure prediction
network developed by the Baker lab. It takes a sequence (or set of sequences)
plus optional MSA / templates / ligand context, and predicts the full 3D
coordinates of every atom — including proteins, nucleic acids, small-molecule
ligands, ions and post-translational modifications.

## Where it fits in the workflow

| Stage | Tool | Output |
| --- | --- | --- |
| Backbone design | RFD3 | New protein structure |
| Sequence design | MPNN | Sequence(s) for that backbone |
| **Structure prediction** | **RF3** | **Confidence-scored prediction of the designed sequence** |

RF3 is the standard way to **validate** that a designed sequence actually
folds to the intended structure.

## Checkpoints

RF3 ships with three checkpoints:

- **Latest** (\`rf3-foundry-01-24-latest\`) — bugfixes; recommended.
- **Preprint** (\`rf3-foundry-01-24-preprint\`) — exact weights from the paper.
- **Benchmark** (\`rf3-foundry-09-21-preprint\`) — older training cutoff for
  fair comparison with prior methods.

## Inputs

- **JSON input spec** — the canonical form. Lists sequence, ligand atoms,
  MSA path, optional templates, etc.
- **A3M / FASTA** — for simple single-chain folding with MSA.
- **Folder of JSONs** — batch mode.

## What you get back

- Predicted structure as a CIF file (viewable in the in-app structure viewer).
- **pLDDT** per residue (confidence).
- **pTM** (predicted TM-score — global confidence).
- Optional per-residue pAE matrix for inter-domain confidence.`,
  },

  {
    id: 'interpreting-plddt',
    title: 'Interpreting pLDDT and pTM scores',
    category: 'rf3',
    excerpt:
      'pLDDT measures per-residue confidence (0–100); pTM measures global fold confidence. Both should be > 0.7 for a confident design.',
    keywords: ['plddt', 'ptm', 'pae', 'confidence', 'score', 'rf3', 'quality'],
    relatedView: 'rf3',
    relatedArticleIds: ['what-is-rf3', 'rfd3-binders', 'how-accurate'],
    popularity: 92,
    body: `# Interpreting pLDDT and pTM scores

RF3 returns two main confidence numbers. They measure different things and
you should look at both.

## pLDDT — per-residue confidence

**pLDDT** (predicted Local Distance Difference Test) is reported **per residue**
on a 0-100 scale. It estimates how close the predicted C-α position is to the
true structure, *if the true structure could be experimentally determined*.

| Range | Quality | Colour in viewers |
| --- | --- | --- |
| 90-100 | Very high | blue/green |
| 70-90  | Confident | teal |
| 50-70  | Low       | yellow |
| 0-50   | Very low  | red |

> **In the Foundry UI:** the RF3 result card reports **Mean pLDDT** as a
> single number. A mean pLDDT above 0.7 (70) is a good design; above 0.85 is
> excellent.

## pTM — global fold confidence

**pTM** (predicted TM-score) is a single number between 0 and 1 that estimates
whether the *overall* fold is correct. A pTM > 0.5 means the predicted
structure is likely to share the same overall topology as the true structure.

Rule of thumb:

- pTM > 0.7 — confident fold.
- pTM 0.5-0.7 — plausible but verify.
- pTM < 0.5 — fold is uncertain; design is likely not well-defined.

## When pLDDT and pTM disagree

- **High pLDDT, low pTM** — individual residues are placed confidently, but
  the *relative arrangement* of domains is uncertain. Common for multi-domain
  designs with flexible linkers.
- **Low pLDDT, high pTM** — unusual; suggests a globally correct fold with
  locally disordered regions (often genuine disorder, not error).

## Practical filter for design campaigns

Keep candidates that pass **all** of:

1. Mean pLDDT > 70
2. pTM > 0.7
3. Less than 10% of residues below pLDDT 50
4. (If applicable) interface pLDDT > 80`,
  },

  // --------------------------------------------------------------------------
  // MPNN (3)
  // --------------------------------------------------------------------------
  {
    id: 'what-is-mpnn',
    title: 'What is ProteinMPNN?',
    category: 'mpnn',
    excerpt:
      'ProteinMPNN is a fixed-backbone inverse-folding network — it designs sequences that fold to a given 3D backbone. Fast, lightweight, and complementary to RFD3.',
    keywords: ['mpnn', 'proteinmpnn', 'inverse folding', 'sequence design', 'fixed backbone'],
    relatedView: 'mpnn',
    relatedArticleIds: ['mpnn-variants', 'mpnn-temperature', 'what-is-rfd3'],
    popularity: 87,
    body: `# What is ProteinMPNN?

**ProteinMPNN** is a **fixed-backbone inverse-folding** neural network. Given
a 3D protein backbone (with no sequence information), it produces one or more
amino-acid sequences that are predicted to fold to that exact backbone.

## The "inverse" in inverse folding

Normal structure prediction goes **sequence → structure**. Inverse folding
goes **structure → sequence**. This makes it the natural partner to RFD3:

\`\`\`
RFD3:    (constraints)  →  backbone
MPNN:    backbone        →  sequence(s)
RF3:     sequence        →  predicted structure  ← compare back to RFD3 output
\`\`\`

## Why use it

- **Speed** — MPNN is fast (seconds per sequence on CPU).
- **Diversity** — by tuning the sampling temperature, you can generate
  anywhere from a tight consensus to a wildly diverse pool.
- **Robustness** — empirically, MPNN sequences fold more reliably than the
  raw RFD3-predicted sequence, especially for *de novo* backbones.

## What you control

| Parameter | Meaning | Typical |
| --- | --- | --- |
| \`num_seqs\`     | How many sequences to sample | 8-32 |
| \`sampling_temp\` | Temperature (higher = more diverse) | 0.1 |
| \`designed_residues\` | Which residues to redesign (others fixed) | all |
| \`fixed_residues\` | Which residues to keep from input PDB | catalytic |
| \`omit_AAs\` | Amino acids to forbid | C, M (sometimes) |
| \`model_type\` | protein_mpnn / ligand_mpnn / soluble_mpnn | protein_mpnn |

## Output

MPNN writes a CSV with one row per sampled sequence, including the sequence
itself, a per-residue score, and a global score. The Foundry UI parses this
and shows the sequences in the in-app sequence viewer, ready to send to RF3.`,
  },

  {
    id: 'mpnn-variants',
    title: 'Choosing between Protein / Ligand / Soluble MPNN',
    category: 'mpnn',
    excerpt:
      'Three MPNN flavours — use ProteinMPNN by default, LigandMPNN when there is a small-molecule/ion/NA context, SolubleMPNN for soluble analogues of membrane proteins.',
    keywords: ['proteinmpnn', 'ligandmpnn', 'solublempnn', 'mpnn variants', 'choose', 'compare'],
    relatedView: 'mpnn',
    relatedArticleIds: ['what-is-mpnn', 'mpnn-temperature'],
    popularity: 82,
    body: `# Choosing between Protein / Ligand / Soluble MPNN

The Foundry CLI exposes three MPNN variants. They share the same input format
but differ in what they can "see" when designing a sequence.

## ProteinMPNN

The original. Conditions on **backbone atoms only** (N, Cα, C, O). Use this
when:

- You have a pure-protein backbone.
- There is no ligand in the design.
- You want maximum speed and the simplest setup.

CLI: \`mpnn model_type=protein_mpnn …\`

## LigandMPNN

Extends ProteinMPNN with an **atomic context window** for non-protein atoms —
small molecules, ions, DNA, RNA. Use this when:

- You are designing a binder to a small molecule.
- A cofactor (e.g. haem, PLP, metal) must be preserved.
- You are designing a protein–DNA or protein–RNA interface.

CLI: \`ligandmpnn …\`

LigandMPNN conditions on up to 25 ligand atoms per residue's neighbourhood,
so it can place specific polar residues to make hydrogen bonds to the ligand.

## SolubleMPNN

A ProteinMPNN variant trained on **soluble** proteins. Use this when:

- You are designing a soluble analogue of a membrane protein.
- You want to express a membrane-anchored protein in the periplasm / medium.
- You want to preserve functional sites while making the rest of the surface
  soluble.

CLI: \`mpnn model_type=soluble_mpnn …\` (note: same command as ProteinMPNN —
the \`model_type\` flag switches the checkpoint).

## Decision flowchart

\`\`\`
Is there a ligand / ion / NA in the input PDB?
├─ YES → LigandMPNN
└─ NO  → Is the target a membrane protein you want to solubilise?
        ├─ YES → SolubleMPNN
        └─ NO  → ProteinMPNN
\`\`\`

You can also run **all three** in parallel and pick the consensus sequence —
if all three MPNNs agree on a residue, that residue is very likely correct.`,
  },

  {
    id: 'mpnn-temperature',
    title: 'Sampling temperature explained',
    category: 'mpnn',
    excerpt:
      'MPNN sampling temperature controls sequence diversity: 0.0 = greedy, 0.1 = default, 0.2-0.3 = exploratory. Lower for refinement, higher for diversity.',
    keywords: ['temperature', 'sampling', 'mpnn', 'diversity', 'greedy', 'softmax'],
    relatedView: 'mpnn',
    relatedArticleIds: ['what-is-mpnn', 'mpnn-variants'],
    popularity: 75,
    body: `# Sampling temperature explained

MPNN outputs a probability distribution over the 20 amino acids at every
position. The **sampling temperature** controls how that distribution is
sampled.

## The math, briefly

Given per-position logits \`z\`, MPNN computes softmax probabilities:

\`\`\`
p_i = exp(z_i / T) / Σ exp(z_j / T)
\`\`\`

The temperature \`T\` divides the logits *before* the softmax. So:

- **T → 0** — distribution becomes one-hot on the argmax. Always picks the
  single most-likely residue.
- **T = 1** — uses the raw distribution.
- **T > 1** — flattens the distribution, making low-probability residues
  more likely to be sampled.

## Practical guidance

| Temperature | Use case |
| --- | --- |
| 0.0   | Refinement: you want the single best sequence. |
| 0.1   | Default. Mild diversity; sequences cluster near the mode. |
| 0.2   | Exploration: get a diverse but reasonable pool. |
| 0.3+  | Wide exploration: most sequences will be poor, but you may find novel solutions. |

## A common workflow

1. Run MPNN at **T = 0.1** with \`num_seqs = 8\` to get a tight consensus.
2. If all 8 sequences are nearly identical, the backbone is "MPNN-easy" —
   trust it.
3. If they diverge, run again at **T = 0.2** with \`num_seqs = 32\`, send all
   sequences to RF3, and rank by pLDDT.

## Pitfalls

- **T = 0 is not always best** — for *de novo* backbones, MPNN can be
  over-confident at T = 0 and produce sequences that RF3 then fails to fold.
  A small amount of stochasticity (T = 0.1) often produces more foldable
  sequences.
- **Higher T does not mean "more creative"** — past T = 0.3 you are mostly
  sampling noise. The model's confidence drops sharply.`,
  },

  // --------------------------------------------------------------------------
  // Pipeline (2)
  // --------------------------------------------------------------------------
  {
    id: 'pipeline-multi-stage',
    title: 'Building multi-stage pipelines',
    category: 'pipeline',
    excerpt:
      'The Pipeline Builder chains jobs: each stage\'s output becomes the next stage\'s input. Visualise, edit, and run the whole chain in one click.',
    keywords: ['pipeline', 'multi-stage', 'chain', 'workflow', 'builder', 'automation'],
    relatedView: 'pipeline',
    relatedArticleIds: ['pipeline-patterns', 'quick-start'],
    popularity: 78,
    body: `# Building multi-stage pipelines

A pipeline is a directed acyclic graph of jobs. The Pipeline Builder
(\`G P\`) lets you lay out stages visually, configure each one, and run the
entire chain with a single click — outputs of upstream stages are
automatically wired into downstream stages.

## Adding a stage

1. Open the Pipeline Builder.
2. Drag a stage from the left palette onto the canvas, or click **+ Add stage**.
3. Pick a model type (RFD3 / RF3 / MPNN / LigandMPNN / SolubleMPNN).
4. Configure the stage exactly as you would in the standalone designer.
5. Click **Save**.

## Wiring stages

Drag from a stage's output port (right side) to another stage's input port
(left side). The Builder validates the connection:

- RFD3 → MPNN (uses RFD3's output PDB as MPNN's \`input_pdb\`)
- MPNN → RF3 (uses MPNN's top sequence as RF3's input)
- RFD3 → RF3 (self-fold of the RFD3 backbone)

Invalid connections (e.g. RF3 → RFD3) are rejected with a tooltip.

## Templated inputs

When a stage has an upstream edge, its input field is replaced with a small
chip showing the source stage. You can override this by clicking **Use manual
input** — useful for debugging a single stage in isolation.

## Running

Click **Run pipeline**. The Builder:

1. Validates every stage.
2. Submits jobs in topological order.
3. Pauses on failure (configurable: **Continue on failure** toggle).
4. Streams logs from all running stages into the live log panel.

## Saving and reusing

Pipelines can be saved as templates. Click **Save as template** and give it
a name — it will appear under **Templates** in the sidebar for one-click
re-runs with new inputs.`,
  },

  {
    id: 'pipeline-patterns',
    title: 'Common pipeline patterns',
    category: 'pipeline',
    excerpt:
      'Three battle-tested patterns: Design-Sequence-Fold (the default), Binder-Refine, and Multi-state design.',
    keywords: ['pipeline', 'patterns', 'design sequence fold', 'binder refine', 'multi-state'],
    relatedView: 'pipeline',
    relatedArticleIds: ['pipeline-multi-stage', 'rfd3-binders', 'mpnn-variants'],
    popularity: 72,
    body: `# Common pipeline patterns

These three patterns cover ~80% of real design campaigns. Save them as
templates once and re-use them.

## Pattern 1 — Design → Sequence → Fold

The canonical *de novo* design pipeline.

\`\`\`
RFD3 (backbone)  →  MPNN (sequences)  →  RF3 (self-fold)
\`\`\`

- **RFD3** generates \`num_designs\` backbones (e.g. 8).
- **MPNN** generates \`num_seqs\` sequences per backbone (e.g. 4) → 32 sequences.
- **RF3** folds each of the 32 sequences and reports pLDDT / pTM.

**Filter**: keep the top 5 sequences by RF3 pLDDT, then visually inspect.

## Pattern 2 — Binder → Refine

For binder campaigns where you want to iterate on the interface.

\`\`\`
RFD3 (binder)  →  RF3 (self-fold)  →  MPNN (re-design interface only)
                                →  RF3 (re-fold)
\`\`\`

- The second RF3 stage is a **self-fold** of the MPNN-redesigned binder, this
  time in the presence of the target.
- Compare pLDDT at the interface between the two RF3 stages — if MPNN
  improved it, the binder is converging.

## Pattern 3 — Multi-state design

When the protein must adopt two conformations (e.g. active vs. inactive).

\`\`\`
                   ┌─→ RF3 (state A)
RFD3 (single chain)┤
                   └─→ RF3 (state B, different ligand context)
\`\`\`

RFD3 produces one backbone; two parallel RF3 stages fold it under different
ligand contexts. MPNN then redesigns the sequence so that *both* RF3 stages
score well — implemented via the **Joint score** option in the Pipeline
Builder's MPNN stage, which averages the per-residue log-probabilities across
the two RF3-predicted structures.

## Tips

- **Name your stages** (\`design-1\`, \`mpnn-A\`, \`fold-b\`); this makes the
  saved template self-documenting.
- **Use Continue on failure** for exploration, disable it for production.
- **Pin seeds** in the RFD3 and MPNN stages so re-runs are reproducible.`,
  },

  // --------------------------------------------------------------------------
  // CLI (3)
  // --------------------------------------------------------------------------
  {
    id: 'cli-install',
    title: 'foundry install — managing checkpoints',
    category: 'cli',
    excerpt:
      'foundry install base-models installs every recommended checkpoint; foundry install <name> installs a single one; list-available and list-installed query the registry.',
    keywords: ['install', 'foundry', 'checkpoint', 'weights', 'download', 'cli'],
    relatedView: 'models',
    relatedArticleIds: ['cli-rfd3', 'troubleshooting-checkpoints'],
    popularity: 84,
    body: `# foundry install — managing checkpoints

The \`foundry\` CLI is the canonical way to install and manage model weights.
All commands below are also exposed (in a friendlier form) by the in-app
**Checkpoints** view (\`G C\`).

## Install all base models

\`\`\`bash
foundry install base-models
\`\`\`

Downloads the recommended set of RFD3, RF3 and MPNN weights to
\`~/.foundry/checkpoints\`. Total size ≈ 5 GB.

Install to a custom directory:

\`\`\`bash
foundry install base-models --checkpoint-dir /data/ckpts
\`\`\`

This also sets \`FOUNDRY_CHECKPOINT_DIRS=/data/ckpts\` in your shell config.

## Install a single checkpoint

\`\`\`bash
foundry install rfd3-latest
foundry install rf3-foundry-01-24-latest
foundry install proteinmpnn-v_48_020
\`\`\`

Use \`foundry list-available\` to see all installable names:

\`\`\`bash
foundry list-available
# rfd3-latest              1.2 GB   Latest RFD3 checkpoint
# rfd3-preprint            1.2 GB   Original preprint RFD3 checkpoint
# rf3-foundry-01-24-latest 1.8 GB   Most recent RF3 model
# ...
\`\`\`

## List installed

\`\`\`bash
foundry list-installed
\`\`\`

This is what the Checkpoints view's **Installed** tab calls under the hood.

## Remove a checkpoint

\`\`\`bash
foundry uninstall rfd3-preprint
\`\`\`

In the UI, hover an installed card and click **Remove** — this deletes the
file from disk (you'll see the disk-usage stat drop).

## Environment variable

\`FOUNDRY_CHECKPOINT_DIRS\` (colon-separated) overrides the default search
path. The Checkpoints view reads this on mount and shows every directory
it scans in the header.`,
  },

  {
    id: 'cli-rfd3',
    title: 'rfd3 design — CLI reference',
    category: 'cli',
    excerpt:
      'rfd3 design is the entry point for RFD3 backbone generation. Inputs go in a JSON spec; runtime behaviour is controlled with Hydra key=value overrides.',
    keywords: ['rfd3', 'design', 'cli', 'command', 'hydra', 'reference'],
    relatedView: 'rfd3',
    relatedArticleIds: ['cli-install', 'cli-hydra', 'what-is-rfd3'],
    popularity: 80,
    body: `# rfd3 design — CLI reference

\`rfd3 design\` runs the RFdiffusion3 backbone-design pipeline. The RFD3
Designer view is essentially a structured form that produces this exact
command.

## Basic invocation

\`\`\`bash
rfd3 design \\
  out_dir=logs/demo \\
  inputs=models/rfd3/docs/examples/demo.json \\
  skip_existing=False \\
  dump_trajectories=True \\
  prevalidate_inputs=True
\`\`\`

## Key parameters

| Key | Type | Default | Meaning |
| --- | --- | --- | --- |
| \`out_dir\`            | path  | required | Where to write outputs |
| \`inputs\`             | path  | required | JSON spec or folder of JSON specs |
| \`skip_existing\`      | bool  | True     | Skip inputs whose output already exists |
| \`dump_trajectories\`  | bool  | False    | Save diffusion trajectory (large) for animation |
| \`prevalidate_inputs\` | bool  | False    | Validate the JSON spec before running |
| \`num_designs\`        | int   | 1        | Number of independent designs per input |
| \`seed\`               | int   | random   | RNG seed for reproducibility |
| \`contigmap.contigs\`  | str   | —        | Contig string (e.g. \`A1-150/0 100-200\`) |
| \`ppi.hotspot_res\`    | list  | —        | Target hotspots for binder design |
| \`symmetry\`           | str   | none     | \`c3\`, \`d2\`, \`octahedral\`, … |

## Input JSON spec

A minimal example:

\`\`\`json
{
  "target_chain": "A",
  "target_pdb": "target.pdb",
  "contig": "A1-150/0 100-200",
  "hotspot_res": ["A45", "A46", "A47"]
}
\`\`\`

## Multiple inputs

Pass a folder of JSONs to batch:

\`\`\`bash
rfd3 design inputs=my_specs/ out_dir=logs/batch
\`\`\`

Or a JSON list:

\`\`\`json
[
  { "contig": "…", "hotspot_res": ["A45"] },
  { "contig": "…", "hotspot_res": ["A90"] }
]
\`\`\`

## Outputs

Each design produces:

- \`{out_dir}/{input_name}/{design_idx}.pdb\` — the designed structure
- \`{out_dir}/{input_name}/{design_idx}.trb\` — metadata
- \`{out_dir}/{input_name}/trajectories/{design_idx}.pdb\` — trajectory (if
  \`dump_trajectories=True\`)

The Foundry UI parses these and surfaces them in the Jobs view, with the
structure viewer showing the top design.`,
  },

  {
    id: 'cli-hydra',
    title: 'Hydra-style key=value overrides',
    category: 'cli',
    excerpt:
      'foundry CLIs use Hydra: every config key can be overridden with key=value on the command line. Booleans, lists, nested keys, and quoting rules.',
    keywords: ['hydra', 'override', 'key=value', 'config', 'cli', 'argument'],
    relatedArticleIds: ['cli-rfd3', 'cli-install'],
    popularity: 76,
    body: `# Hydra-style key=value overrides

Every foundry CLI command (\`rfd3 design\`, \`rf3 fold\`, \`mpnn\`, …) uses
[Hydra](https://hydra.cc/) for configuration. That means **any** config key
can be overridden on the command line with \`key=value\` — no \`--\` prefix,
no equals-vs-space ambiguity.

## Basic forms

\`\`\`bash
rfd3 design out_dir=logs/demo num_designs=8 seed=42
\`\`\`

## Booleans

Hydra booleans accept \`True\` / \`False\` (capitalised):

\`\`\`bash
rfd3 design prevalidate_inputs=True dump_trajectories=False
\`\`\`

Not \`true\` / \`false\`, not \`1\` / \`0\`.

## Lists

Use square brackets, comma-separated, no spaces:

\`\`\`bash
rfd3 design ppi.hotspot_res=[A45,A46,A47]
\`\`\`

For string lists with quotes, wrap the whole override in single quotes:

\`\`\`bash
rfd3 design 'ppi.hotspot_res=["A45","A46","A47"]'
\`\`\`

## Nested keys

Dot-notation drills into nested config groups:

\`\`\`bash
rfd3 design contigmap.contigs=[A1-150/0 100-200]
\`\`\`

This sets \`contigmap.contigs\` inside the loaded config. To see the full
config tree (every key you could override), run:

\`\`\`bash
rfd3 design --cfg job
\`\`\`

## Quoting

- Values with spaces or shell metacharacters must be single-quoted:
  \`inputs='my specs/demo.json'\`.
- Hydra overrides containing equal signs *inside the value* are fine inside
  quotes: \`'extra_args=[--foo=bar]'\`.
- Do **not** wrap the whole command in quotes — only the individual value.

## In the Foundry UI

Every designer has a **Hydra overrides** multi-line text box. Anything you
type there is appended to the generated command verbatim, one override per
line. This is the escape hatch when a Hydra key has no UI control — e.g.
setting an obscure loss-weight that only a power-user would touch.

## Common gotchas

- Hydra does not allow overriding a key that doesn't exist in the config —
  you'll get a \`ConfigAttributeError\`. Use \`+key=value\` to add a new key
  or \`++key=value\` to force-override.
- Booleans are case-sensitive: \`true\` is *not* accepted.`,
  },

  // --------------------------------------------------------------------------
  // Troubleshooting (2)
  // --------------------------------------------------------------------------
  {
    id: 'troubleshooting-job-failed',
    title: 'Job failed — what to check',
    category: 'troubleshooting',
    excerpt:
      'A 5-step triage: read the log tail, check the CLI command, verify inputs, check checkpoint paths, look for OOM or CUDA errors.',
    keywords: ['failed', 'error', 'troubleshoot', 'log', 'crash', 'debug'],
    relatedView: 'jobs',
    relatedArticleIds: ['troubleshooting-checkpoints', 'cli-hydra'],
    popularity: 70,
    body: `# Job failed — what to check

When a job transitions to **Failed** in the Jobs view, follow this triage
order. About 80% of failures fall into one of the first three buckets.

## 1. Read the log tail

Open the failed job and scroll to the **bottom** of the log. The actual error
is almost always the last 10-20 lines. Look for:

- \`Traceback (most recent call last):\` — Python exception.
- \`CUDA out of memory.\` — GPU OOM (see step 5).
- \`FileNotFoundError:\` — missing input or checkpoint (see step 4).
- \`hydra.errors.HydraException:\` — bad override syntax (see the
  **Hydra-style overrides** article).

## 2. Verify the CLI command

The job's **CLI command** field shows the exact command that was run. Read it
carefully:

- Are all paths absolute or correctly relative to the working directory?
- Are there unbalanced quotes?
- Is there a typo in a Hydra key? (\`contigmap.contig\` instead of
  \`contigmap.contigs\`?)

## 3. Validate the input

If \`prevalidate_inputs=True\` was set, the error message will name the
specific field that failed validation. Otherwise, open the input JSON and
check:

- Does every referenced file exist?
- Are chain IDs in the contig string present in the PDB?
- Are hotspot residues within the target chain?

## 4. Check checkpoints

\`\`\`bash
foundry list-installed
\`\`\`

If the checkpoint the job needs is not in the list, install it (see the
**foundry install** article). If it *is* installed, check that
\`FOUNDRY_CHECKPOINT_DIRS\` (Settings view) points at the right directory.

## 5. Look for resource exhaustion

- **GPU OOM**: reduce \`num_designs\`, lower the contig length, or run on a
  GPU with more VRAM. RF3 in particular can spike to 20+ GB for large
  complexes.
- **Disk full**: check \`df -h\` — RFD3 trajectories can be several GB each.
- **Timeout**: long RF3 folds can exceed the default wall-time. Bump
  \`max_seq_len\` or split the input.

## Still stuck?

Copy the full log and the CLI command to your clipboard (the Jobs view has a
**Copy log** button) and consult the official docs at
rosettacommons.github.io/foundry.`,
  },

  {
    id: 'troubleshooting-checkpoints',
    title: 'Checkpoint not found errors',
    category: 'troubleshooting',
    excerpt:
      'If a job fails with "checkpoint not found", check FOUNDRY_CHECKPOINT_DIRS, the model_type→checkpoint mapping, and re-install the specific checkpoint.',
    keywords: ['checkpoint', 'not found', 'error', 'install', 'weights', 'missing'],
    relatedView: 'models',
    relatedArticleIds: ['troubleshooting-job-failed', 'cli-install'],
    popularity: 68,
    body: `# Checkpoint not found errors

A common failure mode — the job log ends with something like:

\`\`\`
FileNotFoundError: Could not find checkpoint 'rfd3-latest.ckpt' in any of:
  /home/user/.foundry/checkpoints
  /opt/foundry/weights
\`\`\`

This means the CLI looked in every directory in \`FOUNDRY_CHECKPOINT_DIRS\`
and didn't find the requested weight file.

## Step 1 — Confirm what's installed

\`\`\`bash
foundry list-installed
\`\`\`

Or open the **Checkpoints** view (\`G C\`); the **Installed** tab is the same
data. If the requested checkpoint isn't listed, install it:

\`\`\`bash
foundry install rfd3-latest
\`\`\`

## Step 2 — Check FOUNDRY_CHECKPOINT_DIRS

\`\`\`bash
echo "$FOUNDRY_CHECKPOINT_DIRS"
\`\`\`

If this is empty or points at the wrong path, the CLI can't find weights even
if they're on disk. Fix it:

\`\`\`bash
export FOUNDRY_CHECKPOINT_DIRS=/data/ckpts:$HOME/.foundry/checkpoints
\`\`\`

In the Foundry UI: open **Settings** (\`G S\`) and edit the **Checkpoint
directory** field — this sets \`FOUNDRY_CHECKPOINT_DIRS\` for jobs launched
from the UI.

## Step 3 — Check the model_type → checkpoint mapping

Each model expects a specific checkpoint *variant*. The mapping in the UI is:

| Job model_type | Default checkpoint |
| --- | --- |
| \`rfd3\`     | \`rfd3-latest\` |
| \`rfd3na\`   | \`rfd3na-latest\` |
| \`rf3\`      | \`rf3-foundry-01-24-latest\` |
| \`protein_mpnn\`  | \`proteinmpnn-v_48_020\` |
| \`ligand_mpnn\`   | \`ligandmpnn-v_32_010_25\` |
| \`soluble_mpnn\`  | \`proteinmpnn-v_48_020\` (soluble weights) |

If you've pinned a different variant in the designer (e.g. \`Preprint\`), the
CLI will look for that specific file.

## Step 4 — Re-install

If the file is listed but the job still can't find it, the file may be
corrupt (partial download). Re-install:

\`\`\`bash
foundry uninstall rfd3-latest
foundry install rfd3-latest
\`\`\`

Or, in the UI, click **Remove** on the checkpoint card and then **Install**.

## Step 5 — Permissions

On shared machines, check that the weights file is readable by your user:

\`\`\`bash
ls -l ~/.foundry/checkpoints/rfd3-latest.ckpt
chmod +r ~/.foundry/checkpoints/rfd3-latest.ckpt
\`\`\``,
  },

  // --------------------------------------------------------------------------
  // FAQ (2)
  // --------------------------------------------------------------------------
  {
    id: 'faq-accuracy',
    title: 'How accurate are the simulations?',
    category: 'faq',
    excerpt:
      'RFD3/RF3/MPNN are state-of-the-art models, but predictions are not experiments. Treat RF3 pLDDT as a confidence proxy; validate top candidates experimentally.',
    keywords: ['accuracy', 'faq', 'confidence', 'plddt', 'experimental', 'validation'],
    relatedArticleIds: ['interpreting-plddt', 'what-is-rf3', 'what-is-rfd3'],
    popularity: 74,
    body: `# How accurate are the simulations?

Short answer: **the models are good, but predictions are not experiments.**
Treat every number as a *confidence proxy* and validate top candidates
experimentally before committing to wet-lab work.

## Per-model accuracy expectations

### RFdiffusion3 (RFD3)

- For binder design, published success rates (binders confirmed
  experimentally) are ~1-10% of designs tested, *after* RF3-based filtering.
- Symmetric assemblies and small scaffolds tend to work better than complex
  multi-domain designs.
- A single RFD3 backbone is not "correct" — it's one sample from a
  distribution. Always generate many (\`num_designs\` ≥ 8).

### RosettaFold3 (RF3)

- On the CASP15 / PDB test sets, RF3 attains a median pLDDT within ~3 points
  of AlphaFold3 on single-chain protein targets.
- For protein–ligand complexes, RF3 is competitive but less reliable when
  the ligand is unfamiliar (rare chemistry, large size).
- A high pLDDT (>0.85) is **necessary but not sufficient** for a design to
  work — it means the predicted structure is internally consistent, not that
  it matches the *intended* design.

### ProteinMPNN / LigandMPNN

- MPNN sequences fold to the input backbone ~70-90% of the time (RF3 pLDDT
  > 0.7), depending on backbone quality.
- LigandMPNN improves binding-site sequence quality but does not guarantee
  binding affinity — that depends on shape and electrostatics that MPNN does
  not fully model.

## Recommended validation funnel

1. **In silico filter** — keep candidates with RF3 pLDDT > 0.7 and pTM > 0.5.
2. **Cross-check** — re-fold the designed sequence with RF3 *without* the
   target. If it still folds to the same structure, the design is intrinsic.
3. **Consensus** — run ProteinMPNN, LigandMPNN, and SolubleMPNN; keep
   residues where all three agree.
4. **Wet-lab** — order top 10-50 candidates as gene syntheses; express and
   test.

## A note on simulation mode

In the Foundry UI's default **simulated** mode, all metrics are sampled from
realistic distributions calibrated against published benchmarks — they are
representative of what the real CLI would produce, but they are **not** the
real CLI output. See **Can I use real CLI instead of simulated?** to switch.`,
  },

  {
    id: 'faq-real-cli',
    title: 'Can I use real CLI instead of simulated?',
    category: 'faq',
    excerpt:
      'Yes. Set FOUNDRY_USE_REAL_CLI=1 in Settings, ensure foundry/rfd3/rf3/mpnn are on PATH, and the UI will exec real subprocesses, streaming stdout to the log.',
    keywords: ['real', 'cli', 'subprocess', 'simulation', 'production', 'setup'],
    relatedView: 'settings',
    relatedArticleIds: ['faq-accuracy', 'cli-install', 'troubleshooting-job-failed'],
    popularity: 77,
    body: `# Can I use real CLI instead of simulated?

Yes. The Foundry UI ships with a **simulated** backend by default so you can
explore the interface without GPU hardware. Switching to the **real** CLI
takes two minutes.

## Step 1 — Install the real CLI

Follow the official instructions at
[rosettacommons.github.io/foundry](https://rosettacommons.github.io/foundry/).
Quick version:

\`\`\`bash
# create a conda env
conda create -n foundry python=3.11 -y
conda activate foundry

# install foundry
pip install foundry-cli

# install base checkpoints (~5 GB)
foundry install base-models
\`\`\`

Verify:

\`\`\`bash
which foundry rfd3 rf3 mpnn
foundry --version
\`\`\`

## Step 2 — Tell the UI to use the real CLI

Open **Settings** (\`G S\`) and toggle **Use real CLI** (or set the
environment variable \`FOUNDRY_USE_REAL_CLI=1\` before starting the dev
server).

The UI will:

1. Check that \`foundry\`, \`rfd3\`, \`rf3\`, \`mpnn\`, and \`ligandmpnn\`
   are all on \`$PATH\`. If any is missing, you'll see a warning banner.
2. Read \`FOUNDRY_CHECKPOINT_DIRS\` and pre-populate the Checkpoints view
   from \`foundry list-installed\`.

## Step 3 — Run a job

Run any job as usual. Under the hood, the UI now does:

\`\`\`bash
subprocess.Popen(['rfd3', 'design', 'out_dir=...', 'inputs=...', ...])
\`\`\`

and streams \`stdout\` / \`stderr\` line-by-line into the job's log field.
The progress bar is inferred from log heuristics (e.g. \`Designing N/M\`
lines).

## Differences from simulation mode

| Aspect | Simulated | Real CLI |
| --- | --- | --- |
| Speed          | Instant          | Minutes to hours (depends on GPU) |
| Metrics        | Sampled          | Real model outputs |
| GPU required   | No               | Yes (8 GB+ VRAM recommended) |
| Network access | No               | Yes (first run downloads checkpoints) |
| Reproducible   | Yes (seeded)     | Only with explicit \`seed=\` overrides |

## Troubleshooting

- **\`command not found\`**: ensure the conda env is activated when you start
  the dev server. The UI inherits the server's \`$PATH\`.
- **Permission denied**: check that the checkpoint files are readable.
- **Jobs stuck in \`queued\`**: the real CLI runs serially by default. Set
  \`FOUNDRY_MAX_PARALLEL_JOBS=2\` (or higher) to allow concurrent jobs.

## Going back to simulation

Toggle **Use real CLI** off in Settings, or unset \`FOUNDRY_USE_REAL_CLI\`.
The UI returns to instant simulated jobs immediately.`,
  },
];

// ---------------------------------------------------------------------------
// Helpers (also consumed by the HelpOverlay component)
// ---------------------------------------------------------------------------

/** Articles grouped by category, with stable ordering matching HELP_CATEGORY_LABELS keys. */
export const HELP_ARTICLES_BY_CATEGORY: Record<HelpCategory, HelpArticle[]> =
  HELP_ARTICLES.reduce<Record<HelpCategory, HelpArticle[]>>(
    (acc, a) => {
      (acc[a.category] ??= []).push(a);
      return acc;
    },
    {
      'getting-started': [],
      rfd3: [],
      rf3: [],
      mpnn: [],
      pipeline: [],
      cli: [],
      troubleshooting: [],
      faq: [],
    },
  );

/** Top-N articles by the `popularity` heuristic, for the empty-state "Popular articles" list. */
export function getPopularArticles(n = 5): HelpArticle[] {
  return [...HELP_ARTICLES]
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, n);
}

/** Resolve an article id to its object. Returns undefined if not found. */
export function getArticleById(id: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.id === id);
}
