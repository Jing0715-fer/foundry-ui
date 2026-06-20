import type {
  ModelInfo,
  ModelType,
  Rfd3Example,
  Rf3Example,
  MpnnWeightVariant,
  Checkpoint,
} from './types';

// ---------------------------------------------------------------------------
// Job Templates — curated gallery of pre-configured starter jobs
// ---------------------------------------------------------------------------
export type JobTemplateCategory =
  | 'binder'
  | 'enzyme'
  | 'scaffold'
  | 'symmetric'
  | 'folding'
  | 'inverse-fold'
  | 'na-design'
  | 'motif'
  | 'thermostable'
  | 'general';

export type JobTemplateDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface JobTemplate {
  id: string;
  title: string;
  description: string;
  modelType: ModelType;
  category: JobTemplateCategory;
  difficulty: JobTemplateDifficulty;
  estimatedRuntime: string;
  tags: string[];
  inputPayload: string;
  cliArgs: string;
  icon: string;
  sourceExample?: string;
  authorNote?: string;
}

export const JOB_TEMPLATES: JobTemplate[] = [
  // -------------------------------------------------------------------------
  // RFD3 — 5 templates
  // -------------------------------------------------------------------------
  {
    id: 'tpl-rfd3-pdl1-binder',
    title: 'De novo binder to PD-L1',
    description:
      'Design a 100-residue de novo protein binder to the PD-L1 surface hotspot. Inpaints the target chain interface residues to lock the binder against a known epitope.',
    modelType: 'rfd3',
    category: 'binder',
    difficulty: 'advanced',
    estimatedRuntime: '~25 min on A100 (8 designs)',
    tags: ['binder', 'pd-l1', 'immuno-oncology', 'inpaint', 'rigid-target'],
    icon: 'Atom',
    sourceExample: 'rfd3-protein-binder',
    authorNote:
      'Pre-compute the target hotspot residues (chain B residues 1–10 in this demo) from a co-crystal or known paratope. Use num_designs ≥ 16 and screen the top 8 by predicted pLDDT + iPAE.',
    inputPayload: JSON.stringify(
      {
        name: 'pdl1_binder_demo',
        components: [
          {
            contig: 'A1-100/0 B1-10',
            sequence: '',
            predict: true,
            inpaint: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True\nskip_existing=False',
  },
  {
    id: 'tpl-rfd3-homotrimer',
    title: 'Symmetric homotrimer scaffold',
    description:
      'Generate a C3-symmetric homotrimeric assembly from a single 80-residue asymmetric unit. Symmetry is enforced by the cyclic C3 operator during diffusion.',
    modelType: 'rfd3',
    category: 'symmetric',
    difficulty: 'intermediate',
    estimatedRuntime: '~20 min on A100 (8 designs)',
    tags: ['symmetric', 'c3', 'homotrimer', 'assembly', 'scaffold'],
    icon: 'Boxes',
    sourceExample: 'rfd3-symmetric',
    authorNote:
      'Inspect the symmetry-completed structure (3 copies) in your favourite viewer. Designs with high pLDDT at the inter-chain interface are likely to express and trimerize.',
    inputPayload: JSON.stringify(
      {
        name: 'c3_homotrimer_demo',
        components: [
          {
            contig: 'A1-80',
            sequence: '',
            predict: true,
          },
        ],
        symmetry: {
          kind: 'cyclic',
          order: 3,
        },
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True',
  },
  {
    id: 'tpl-rfd3-enzyme-graft',
    title: 'Enzyme active site grafting',
    description:
      'Graft a His-Asp-His catalytic triad motif into a de novo α/β fold. The motif is held fixed via inpainting while flanking scaffolds are designed around it.',
    modelType: 'rfd3',
    category: 'enzyme',
    difficulty: 'advanced',
    estimatedRuntime: '~30 min on A100 (16 designs)',
    tags: ['enzyme', 'catalytic-triad', 'graft', 'motif', 'inpaint'],
    icon: 'Beaker',
    sourceExample: 'rfd3-enzyme',
    authorNote:
      'After design, validate the geometry of the catalytic triad (His-Asp-His distances/angles) with Rosetta or a geom-check script before ordering DNA.',
    inputPayload: JSON.stringify(
      {
        name: 'enzyme_graft_demo',
        components: [
          {
            contig: 'A1-30/10-30 A31-40 A41-50/10-30 A51-70',
            sequence:
              'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXGHXDXHXXXXXXXXXXXXXXXXXXXXXX',
            predict: true,
            inpaint: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
          },
        ],
        defaults: {
          num_designs: 16,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True\nskip_existing=False',
  },
  {
    id: 'tpl-rfd3-motif-scaffold',
    title: 'Motif scaffolding with fixed backbone',
    description:
      'Scaffold a 10-residue functional motif (Gly-His-X-Asp-X-His) into a stable de novo fold. Free linker loops flank the fixed motif to allow backbone diversity.',
    modelType: 'rfd3',
    category: 'motif',
    difficulty: 'intermediate',
    estimatedRuntime: '~15 min on A100 (16 designs)',
    tags: ['motif', 'scaffold', 'fixed-backbone', 'inpaint', 'linker'],
    icon: 'Workflow',
    sourceExample: 'rfd3-motif-scaffold',
    authorNote:
      'The "10-30" linker in the contig tells RFD3 to insert a 10–30 residue free loop between the fixed motif and the scaffold. Increase for more diversity, decrease for compactness.',
    inputPayload: JSON.stringify(
      {
        name: 'motif_scaffold_demo',
        components: [
          {
            contig: 'A1-50/10-30 A51-60 A61-110/10-30',
            sequence:
              'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXGHXDXHXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
            predict: true,
            inpaint: [51, 52, 53, 54, 55, 56, 57, 58, 59, 60],
          },
        ],
        defaults: {
          num_designs: 16,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True',
  },
  {
    id: 'tpl-rfd3-dna-helix-binder',
    title: 'Binder to DNA helix',
    description:
      'Design a protein binder that wraps a 12-bp B-form DNA helix. The DNA chain (B) is treated as a fixed target while the protein (A) is diffused de novo around it.',
    modelType: 'rfd3',
    category: 'binder',
    difficulty: 'advanced',
    estimatedRuntime: '~35 min on A100 (8 designs)',
    tags: ['dna', 'na-binder', 'helix', 'protein-dna', 'rigid-target'],
    icon: 'Dna',
    sourceExample: 'rfd3-nucleic-acid-binder',
    authorNote:
      'For joint protein–NA design with full all-atom NA context (including backbone torsion flexibility), switch the model type to RFD3NA via the tab at the top of the designer.',
    inputPayload: JSON.stringify(
      {
        name: 'na_binder_demo',
        components: [
          {
            contig: 'A1-80/0 B1-12',
            sequence: '',
            predict: true,
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True',
  },

  // -------------------------------------------------------------------------
  // RFD3NA — 2 templates
  // -------------------------------------------------------------------------
  {
    id: 'tpl-rfd3na-dna-binder',
    title: 'DNA-binding protein design',
    description:
      'Jointly design a protein and its bound DNA target using RFD3NA. The DNA chain (12 bp) is treated as an all-atom component so its backbone and base geometry can flex during diffusion.',
    modelType: 'rfd3na',
    category: 'na-design',
    difficulty: 'intermediate',
    estimatedRuntime: '~25 min on A100 (8 designs)',
    tags: ['dna', 'rfd3na', 'na-design', 'joint-design', 'all-atom'],
    icon: 'Dna',
    authorNote:
      'Define the NA chain length and any base-pairing constraints under components. RFD3NA can also be used for protein-only designs — just drop the NA component.',
    inputPayload: JSON.stringify(
      {
        name: 'rfd3na_dna_binder',
        components: [
          {
            contig: 'A1-90/0 B1-12',
            sequence: '',
            predict: true,
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True',
  },
  {
    id: 'tpl-rfd3na-rna-binder',
    title: 'RNA-binding protein design',
    description:
      'Design a de novo protein that binds a structured RNA motif (e.g. stem-loop). Uses RFD3NA all-atom context to model RNA 2\'-OH and base-specific contacts.',
    modelType: 'rfd3na',
    category: 'na-design',
    difficulty: 'advanced',
    estimatedRuntime: '~30 min on A100 (8 designs)',
    tags: ['rna', 'rfd3na', 'na-design', 'stem-loop', 'all-atom'],
    icon: 'Dna',
    authorNote:
      'Provide an RNA target chain (typically 12–24 nt) as the second component. The designer will keep the protein sequence blank so RFD3NA generates both fold and sequence.',
    inputPayload: JSON.stringify(
      {
        name: 'rfd3na_rna_binder',
        components: [
          {
            contig: 'A1-100/0 B1-24',
            sequence: '',
            predict: true,
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 250,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
    cliArgs: 'dump_trajectories=True\nprevalidate_inputs=True\nskip_existing=False',
  },

  // -------------------------------------------------------------------------
  // RF3 — 4 templates
  // -------------------------------------------------------------------------
  {
    id: 'tpl-rf3-monomer-fold',
    title: 'Monomer fold from sequence',
    description:
      'Predict the structure of a single 56-residue sequence with no MSA. A quick sanity-check fold that runs in minutes on an A100.',
    modelType: 'rf3',
    category: 'folding',
    difficulty: 'beginner',
    estimatedRuntime: '~5 min on A100 (1 seed)',
    tags: ['monomer', 'no-msa', 'folding', 'quick-test'],
    icon: 'Boxes',
    sourceExample: 'rf3-5vht',
    authorNote:
      'Set the chain_id field to "A". Add an MSA (.a3m) for higher-accuracy folds — see the "Fold with MSA coupling" template.',
    inputPayload: JSON.stringify(
      {
        name: 'monomer_fold_demo',
        components: [
          {
            seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK',
            chain_id: 'A',
          },
        ],
      },
      null,
      2,
    ),
    cliArgs: 'dump_summary_confidences=True\nnum_seeds=1\nnum_samples=1',
  },
  {
    id: 'tpl-rf3-multichain',
    title: 'Multi-chain complex fold',
    description:
      'Fold a two-chain complex from component sequences. RF3 predicts the joint assembly, including the inter-chain interface.',
    modelType: 'rf3',
    category: 'folding',
    difficulty: 'intermediate',
    estimatedRuntime: '~12 min on A100 (2 seeds)',
    tags: ['complex', 'multichain', 'interface', 'folding'],
    icon: 'Boxes',
    authorNote:
      'Add MSAs for each chain to improve interface confidence. With no MSAs, expect lower PAE at the interface — useful for de novo designs.',
    inputPayload: JSON.stringify(
      {
        name: 'multichain_fold_demo',
        components: [
          {
            seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK',
            chain_id: 'A',
          },
          {
            seq: 'GIVEQCCTSICSLYQLENYCNFVNQHLCGSHLVEALYLVCGERGFFYTPKT',
            chain_id: 'B',
          },
        ],
      },
      null,
      2,
    ),
    cliArgs: 'dump_summary_confidences=True\nnum_seeds=2\nnum_samples=1',
  },
  {
    id: 'tpl-rf3-msa-fold',
    title: 'Fold with MSA coupling',
    description:
      'Fold a sequence using an MSA (.a3m). MSA coupling dramatically improves accuracy for sequences with homologs in the database.',
    modelType: 'rf3',
    category: 'folding',
    difficulty: 'intermediate',
    estimatedRuntime: '~10 min on A100 (1 seed)',
    tags: ['msa', 'a3m', 'coupling', 'folding'],
    icon: 'Boxes',
    sourceExample: 'rf3-3en2-msa',
    authorNote:
      'Replace the msa_path with a real .a3m file generated by jackhmmer/HHblits. RF3 reads .a3m and .fasta formats; pre-paired MSAs are not supported yet.',
    inputPayload: JSON.stringify(
      {
        name: 'msa_fold_demo',
        components: [
          {
            seq: 'AINRLQLVATLVEREV(MSE)RYTPAGVPIVNCLLSYSGQA(MSE)EAQAARQVEFSIEALGAGK(MSE)ASVLDRIAPGTVLECVGFLARKHRSSKALVFHISGLEHHHHHH',
            msa_path: '/path/to/msa.a3m',
            chain_id: 'A',
          },
        ],
      },
      null,
      2,
    ),
    cliArgs: 'dump_summary_confidences=True\nnum_seeds=1',
  },
  {
    id: 'tpl-rf3-benchmark',
    title: 'Confidence-benchmark fold',
    description:
      'Fold the same target with the Benchmark checkpoint (09/21 cutoff) for fair comparison against published baselines. Includes early stopping and confidence dumps.',
    modelType: 'rf3',
    category: 'folding',
    difficulty: 'advanced',
    estimatedRuntime: '~15 min on A100 (2 seeds)',
    tags: ['benchmark', 'confidence', 'early-stopping', 'folding'],
    icon: 'Boxes',
    authorNote:
      'Compare pLDDT/PAE between Latest (01/24) and Benchmark (09/21) checkpoints to quantify the impact of training-cutoff advancement on your target.',
    inputPayload: JSON.stringify(
      {
        name: 'benchmark_fold_demo',
        components: [
          {
            seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK',
            chain_id: 'A',
          },
        ],
      },
      null,
      2,
    ),
    cliArgs: 'ckpt_variant=Benchmark\ndump_summary_confidences=True\nnum_seeds=2\nearly_stopping_plddt_threshold=70.0',
  },

  // -------------------------------------------------------------------------
  // MPNN family — 4 templates
  // -------------------------------------------------------------------------
  {
    id: 'tpl-mpnn-default',
    title: 'Inverse fold backbone (default)',
    description:
      'Design 4 sequences for a fixed backbone using ProteinMPNN with σ=0.20 and sampling temperature 0.1 (near-greedy). The default sweet-spot configuration.',
    modelType: 'protein_mpnn',
    category: 'inverse-fold',
    difficulty: 'beginner',
    estimatedRuntime: '~2 min on A100 (4 sequences)',
    tags: ['protein-mpnn', 'default', 'fixed-backbone', 'inverse-folding'],
    icon: 'Workflow',
    authorNote:
      'Pair this with an RFD3 backbone for a complete design pipeline: RFD3 generates the structure, ProteinMPNN generates the sequence, RF3 verifies the fold.',
    inputPayload: JSON.stringify(
      {
        input_pdb: '/path/to/backbone.pdb',
        num_seqs: 4,
        sampling_temp: 0.1,
        backbone_noise: 0.2,
        ca_only: false,
      },
      null,
      2,
    ),
    cliArgs: 'model_type=protein_mpnn\nis_legacy_weights=True\nbatch_size=1\nseed=42',
  },
  {
    id: 'tpl-ligand-mpnn',
    title: 'Ligand-aware inverse fold',
    description:
      'Design sequences for a backbone in the context of a bound small molecule / ion / cofactor using LigandMPNN. The 25-atom ligand context window lets the model "see" the ligand when choosing residues.',
    modelType: 'ligand_mpnn',
    category: 'inverse-fold',
    difficulty: 'intermediate',
    estimatedRuntime: '~3 min on A100 (4 sequences)',
    tags: ['ligand-mpnn', 'context-aware', 'small-molecule', 'ion', 'cofactor'],
    icon: 'Beaker',
    authorNote:
      'LigandMPNN is ideal for designing around a cofactor (e.g. NAD+, FAD, heme) or metal ion. Use designed_residues to focus the design on the ligand-binding pocket.',
    inputPayload: JSON.stringify(
      {
        input_pdb: '/path/to/complex.pdb',
        num_seqs: 4,
        sampling_temp: 0.1,
        backbone_noise: 0.1,
        ca_only: false,
        ligand_context: 25,
        designed_residues: 'A30,A31,A32,A33,A34,A35,A36,A37,A38,A39,A40',
      },
      null,
      2,
    ),
    cliArgs: 'model_type=ligand_mpnn\nis_legacy_weights=True\nbatch_size=1\nseed=42',
  },
  {
    id: 'tpl-soluble-mpnn',
    title: 'Soluble-biased inverse fold',
    description:
      'Design a soluble analogue of a membrane-protein backbone using SolubleMPNN. Preserves functional sites while substituting surface hydrophobics for solubility.',
    modelType: 'soluble_mpnn',
    category: 'thermostable',
    difficulty: 'advanced',
    estimatedRuntime: '~3 min on A100 (4 sequences)',
    tags: ['soluble-mpnn', 'membrane-protein', 'soluble-analogue', 'surface-redesign'],
    icon: 'FlaskConical',
    authorNote:
      'Mark transmembrane residues as fixed_residues so SolubleMPNN preserves them — only redesign the soluble-facing surface. Then validate with RF3 self-fold + solubility predictors.',
    inputPayload: JSON.stringify(
      {
        input_pdb: '/path/to/membrane_backbone.pdb',
        num_seqs: 4,
        sampling_temp: 0.1,
        backbone_noise: 0.2,
        ca_only: false,
        designed_residues: 'A1-180',
        fixed_residues: 'A181-260',
      },
      null,
      2,
    ),
    cliArgs: 'model_type=soluble_mpnn\nis_legacy_weights=True\nbatch_size=1\nseed=42',
  },
  {
    id: 'tpl-mpnn-diverse',
    title: 'Diverse sequence sampling',
    description:
      'Sample 16 diverse sequences from a fixed backbone using a higher sampling temperature (0.3) and σ=0.20 backbone noise. Great for generating design candidates for downstream filtering.',
    modelType: 'protein_mpnn',
    category: 'inverse-fold',
    difficulty: 'intermediate',
    estimatedRuntime: '~5 min on A100 (16 sequences)',
    tags: ['protein-mpnn', 'diversity', 'sampling', 'high-temperature'],
    icon: 'Workflow',
    authorNote:
      'sampling_temp=0.3 increases diversity but may lower per-sequence quality. Filter the 16 outputs by RF3 self-fold pLDDT and pick the top 4–8 for experimental screening.',
    inputPayload: JSON.stringify(
      {
        input_pdb: '/path/to/backbone.pdb',
        num_seqs: 16,
        sampling_temp: 0.3,
        backbone_noise: 0.2,
        ca_only: false,
      },
      null,
      2,
    ),
    cliArgs: 'model_type=protein_mpnn\nis_legacy_weights=True\nbatch_size=1\nseed=42',
  },
];

// ---------------------------------------------------------------------------
// Model registry
// ---------------------------------------------------------------------------
export const MODELS: ModelInfo[] = [
  {
    type: 'rfd3',
    name: 'RFdiffusion3',
    shortName: 'RFD3',
    tagline: 'All-atom generative protein design under complex constraints',
    description:
      'RFdiffusion3 (RFD3) is a diffusion method that can design protein structures under complex constraints. Design protein binders, enzymes, scaffolds, and symmetric assemblies with full all-atom context.',
    category: 'design',
    cliCommand: 'rfd3 design',
    paperUrl: 'https://www.biorxiv.org/content/10.1101/2025.09.18.676967v2',
    paperTitle: 'De novo Design of All-atom Biomolecular Interactions with RFdiffusion3',
    color: 'emerald',
    icon: 'Atom',
    features: [
      'Protein binder design (rigid/flexible targets)',
      'Small-molecule binder design',
      'Enzyme active-site scaffolding',
      'Symmetric assemblies (C/N/D symmetry)',
      'Motif scaffolding & inpainting',
      'Trajectory dumping for animations',
      'Hydra-based CLI overrides',
    ],
    defaultCheckpointVariant: 'Latest',
  },
  {
    type: 'rfd3na',
    name: 'RFdiffusion3NA',
    shortName: 'RFD3NA',
    tagline: 'Design nucleic acid & protein–NA structures under constraints',
    description:
      'RFdiffusion3NA extends RFD3 to jointly design nucleic acid structures and protein–nucleic-acid complexes under complex constraints.',
    category: 'nucleic-acid',
    cliCommand: 'rfd3 design',
    paperUrl: 'https://www.biorxiv.org/content/10.1101/2025.09.18.676967v3',
    paperTitle: 'De novo Design of All-atom Biomolecular Interactions with RFdiffusion3NA',
    color: 'teal',
    icon: 'Dna',
    features: [
      'DNA/RNA binder design',
      'Protein–nucleic-acid complex design',
      'All-atom nucleic acid representation',
      'Symmetric NA assemblies',
      'Compatible with RFD3 input specification',
    ],
    defaultCheckpointVariant: 'Latest',
  },
  {
    type: 'rf3',
    name: 'RosettaFold3',
    shortName: 'RF3',
    tagline: 'All-atom biomolecular structure prediction',
    description:
      'RoseTTAFold3 (RF3) is an all-atom biomolecular structure prediction network competitive with leading open-source models. Includes implicit chirality and atom-level geometric conditioning for chiral ligands and fixed-backbone docking.',
    category: 'folding',
    cliCommand: 'rf3 fold',
    paperUrl: 'https://doi.org/10.1101/2025.08.14.670328',
    paperTitle: 'Accelerating Biomolecular Modeling with AtomWorks and RF3',
    color: 'cyan',
    icon: 'Boxes',
    features: [
      'Single-chain & multi-chain folding',
      'MSA-guided folding (.a3m / .fasta)',
      'Chiral ligand prediction',
      'Fixed-backbone / fixed-conformer docking',
      'Early-stopping to save compute',
      'Batch processing (JSON list / folder)',
      'Three checkpoints: Latest / Preprint / Benchmark',
    ],
    defaultCheckpointVariant: 'Latest',
  },
  {
    type: 'protein_mpnn',
    name: 'ProteinMPNN',
    shortName: 'MPNN',
    tagline: 'Fixed-backbone sequence design',
    description:
      'ProteinMPNN enables protein sequence design given a fixed backbone structure. A lightweight, fast inverse-folding model that produces diverse sequences satisfying backbone geometry.',
    category: 'inverse-folding',
    cliCommand: 'mpnn',
    paperUrl: 'https://doi.org/10.1126/science.add2187',
    paperTitle: 'Robust deep learning–based protein sequence design using ProteinMPNN',
    color: 'violet',
    icon: 'Workflow',
    features: [
      'Fixed-backbone sequence design',
      'Designed-residue masking',
      'Tunable sampling temperature',
      'Multiple σ noise variants (0.02/0.10/0.20/0.30)',
      'Legacy weight compatibility',
    ],
    defaultCheckpointVariant: 'v_48_020',
  },
  {
    type: 'ligand_mpnn',
    name: 'LigandMPNN',
    shortName: 'LigandMPNN',
    tagline: 'Atomic context-conditioned sequence design',
    description:
      'LigandMPNN extends ProteinMPNN to enable fixed-backbone sequence design of proteins in the context of ligands — small molecules, ions, DNA/RNA.',
    category: 'inverse-folding',
    cliCommand: 'ligandmpnn',
    paperUrl: 'https://doi.org/10.1038/s41592-025-02626-1',
    paperTitle: 'Atomic context-conditioned protein sequence design using LigandMPNN',
    color: 'fuchsia',
    icon: 'Beaker',
    features: [
      'Small-molecule context awareness',
      'Ion & cofactor conditioning',
      'DNA/RNA context conditioning',
      '25-atom ligand context window',
      'Multiple σ noise variants',
    ],
    defaultCheckpointVariant: 'v_32_010_25',
  },
  {
    type: 'soluble_mpnn',
    name: 'SolubleMPNN',
    shortName: 'SolubleMPNN',
    tagline: 'Soluble & functional membrane-protein analogue design',
    description:
      'SolubleMPNN is a ProteinMPNN variant trained to design soluble analogues of membrane proteins while preserving function.',
    category: 'inverse-folding',
    cliCommand: 'mpnn',
    paperUrl: 'https://doi.org/10.1038/s41586-024-07601-y',
    paperTitle: 'Computational design of soluble and functional membrane protein analogues',
    color: 'amber',
    icon: 'FlaskConical',
    features: [
      'Soluble analogues of membrane proteins',
      'Preserves functional sites',
      'Same ProteinMPNN input format',
      'Multiple σ noise variants',
    ],
    defaultCheckpointVariant: 'v_48_020',
  },
];

export function getModel(type: string): ModelInfo | undefined {
  return MODELS.find((m) => m.type === type);
}

// ---------------------------------------------------------------------------
// Checkpoint registry (mirrors `foundry list-available`)
// ---------------------------------------------------------------------------
export const AVAILABLE_CHECKPOINTS: Omit<Checkpoint, 'id' | 'installed'>[] = [
  // RFD3
  {
    modelType: 'rfd3',
    name: 'rfd3-latest',
    variant: 'Latest',
    description: 'Latest RFD3 checkpoint with bugfixes and improvements',
    size: '1.2 GB',
    url: 'https://files.ipd.uw.edu/pub/rfd3/rfd3_latest.ckpt',
  },
  {
    modelType: 'rfd3',
    name: 'rfd3-preprint',
    variant: 'Preprint',
    description: 'Original preprint RFD3 checkpoint',
    size: '1.2 GB',
    url: 'https://files.ipd.uw.edu/pub/rfd3/rfd3_preprint.ckpt',
  },
  // RFD3NA
  {
    modelType: 'rfd3na',
    name: 'rfd3na-latest',
    variant: 'Latest',
    description: 'RFD3NA — joint protein/NA design checkpoint',
    size: '1.3 GB',
    url: 'https://files.ipd.uw.edu/pub/rfd3/rfd3na_latest.ckpt',
  },
  // RF3
  {
    modelType: 'rf3',
    name: 'rf3-foundry-01-24-latest',
    variant: 'Latest',
    description: 'Most recent RF3 model with bugfixes from preprint (training cutoff 01/24)',
    size: '1.8 GB',
    url: 'http://files.ipd.uw.edu/pub/rf3/rf3_foundry_01_24_latest_remapped.ckpt',
  },
  {
    modelType: 'rf3',
    name: 'rf3-foundry-01-24-preprint',
    variant: 'Preprint',
    description: 'Original preprint RF3 model (training cutoff 01/24)',
    size: '1.8 GB',
    url: 'http://files.ipd.uw.edu/pub/rf3/rf3_foundry_01_24_preprint.ckpt',
  },
  {
    modelType: 'rf3',
    name: 'rf3-foundry-09-21-preprint',
    variant: 'Benchmark',
    description: 'Benchmark RF3 model (training cutoff 09/21) for fair comparison',
    size: '1.8 GB',
    url: 'http://files.ipd.uw.edu/pub/rf3/rf3_foundry_09_21_preprint.ckpt',
  },
  // ProteinMPNN
  {
    modelType: 'protein_mpnn',
    name: 'proteinmpnn-v_48_020',
    variant: 'v_48_020',
    description: '48 neighbors, σ=0.20 Å (recommended)',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_020.pt',
  },
  {
    modelType: 'protein_mpnn',
    name: 'proteinmpnn-v_48_002',
    variant: 'v_48_002',
    description: '48 neighbors, σ=0.02 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_002.pt',
  },
  {
    modelType: 'protein_mpnn',
    name: 'proteinmpnn-v_48_010',
    variant: 'v_48_010',
    description: '48 neighbors, σ=0.10 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_010.pt',
  },
  {
    modelType: 'protein_mpnn',
    name: 'proteinmpnn-v_48_030',
    variant: 'v_48_030',
    description: '48 neighbors, σ=0.30 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_030.pt',
  },
  // LigandMPNN
  {
    modelType: 'ligand_mpnn',
    name: 'ligandmpnn-v_32_010_25',
    variant: 'v_32_010_25',
    description: '32 neighbors, σ=0.10 Å, 25-atom ligand context (recommended)',
    size: '14 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_010_25.pt',
  },
  {
    modelType: 'ligand_mpnn',
    name: 'ligandmpnn-v_32_005_25',
    variant: 'v_32_005_25',
    description: '32 neighbors, σ=0.05 Å, 25-atom ligand context',
    size: '14 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_005_25.pt',
  },
  {
    modelType: 'ligand_mpnn',
    name: 'ligandmpnn-v_32_020_25',
    variant: 'v_32_020_25',
    description: '32 neighbors, σ=0.20 Å, 25-atom ligand context',
    size: '14 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_020_25.pt',
  },
  {
    modelType: 'ligand_mpnn',
    name: 'ligandmpnn-v_32_030_25',
    variant: 'v_32_030_25',
    description: '32 neighbors, σ=0.30 Å, 25-atom ligand context',
    size: '14 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_030_25.pt',
  },
  // SolubleMPNN
  {
    modelType: 'soluble_mpnn',
    name: 'solublempnn-v_48_020',
    variant: 'v_48_020',
    description: '48 neighbors, σ=0.20 Å (recommended)',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_020.pt',
  },
  {
    modelType: 'soluble_mpnn',
    name: 'solublempnn-v_48_002',
    variant: 'v_48_002',
    description: '48 neighbors, σ=0.02 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_002.pt',
  },
  {
    modelType: 'soluble_mpnn',
    name: 'solublempnn-v_48_010',
    variant: 'v_48_010',
    description: '48 neighbors, σ=0.10 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_010.pt',
  },
  {
    modelType: 'soluble_mpnn',
    name: 'solublempnn-v_48_030',
    variant: 'v_48_030',
    description: '48 neighbors, σ=0.30 Å',
    size: '12 MB',
    url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_030.pt',
  },
];

// ---------------------------------------------------------------------------
// RFD3 example inputs (mirrors models/rfd3/docs/examples/*.json)
// ---------------------------------------------------------------------------
export const RFD3_EXAMPLES: Rfd3Example[] = [
  {
    id: 'rfd3-demo',
    name: 'Demo (basic)',
    description: 'Quick test to verify your RFD3 setup is working correctly.',
    category: 'demo',
    contigHint: 'Free hallucination, 100 residues',
    payload: JSON.stringify(
      {
        name: 'rfd3_demo',
        components: [
          {
            contig: '100-100',
            sequence: '',
            predict: true,
          },
        ],
        defaults: {
          num_designs: 1,
          num_timesteps: 50,
          n_recycle: 1,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-protein-binder',
    name: 'Protein binder design',
    description: 'Design a de novo protein binder to a rigid target protein.',
    category: 'protein-binder',
    contigHint: 'Inpaint binder around target hotspot residues',
    payload: JSON.stringify(
      {
        name: 'protein_binder_demo',
        components: [
          {
            contig: 'A1-100/0 B1-10',
            sequence: '',
            predict: true,
            inpaint: [101, 102, 103, 104, 105],
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-nucleic-acid-binder',
    name: 'Nucleic acid binder design',
    description: 'Design a protein binder to a DNA/RNA target helix.',
    category: 'nucleic-acid-binder',
    contigHint: 'Protein contig + DNA target chain',
    payload: JSON.stringify(
      {
        name: 'na_binder_demo',
        components: [
          {
            contig: 'A1-80/0 B1-12',
            sequence: '',
            predict: true,
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-small-molecule-binder',
    name: 'Small-molecule binder design',
    description: 'Design a protein binder around a small-molecule ligand.',
    category: 'small-molecule-binder',
    contigHint: 'Protein contig + ligand block',
    payload: JSON.stringify(
      {
        name: 'small_mol_binder_demo',
        components: [
          {
            contig: 'A1-100/0 [SMALL_MOLECULE:1]',
            sequence: '',
            predict: true,
            inpaint: [50, 51, 52, 53, 54, 55, 56, 57, 58],
          },
        ],
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-enzyme',
    name: 'Enzyme design',
    description: 'Scaffold an enzyme active-site motif into a de novo fold.',
    category: 'enzyme',
    contigHint: 'Motif inpainting with free linker',
    payload: JSON.stringify(
      {
        name: 'enzyme_demo',
        components: [
          {
            contig: 'A1-30/10-30 A31-40 A41-50/10-30 A51-70',
            sequence: 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXGHXDXHXXXXXXXXXXXXXXXXXXXXXX',
            predict: true,
            inpaint: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
          },
        ],
        defaults: {
          num_designs: 16,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-symmetric',
    name: 'Symmetric assembly (C3)',
    description: 'Design a C3-symmetric homooligomeric assembly.',
    category: 'symmetric',
    contigHint: 'Symmetric unit + C3 symmetry',
    payload: JSON.stringify(
      {
        name: 'symmetric_c3_demo',
        components: [
          {
            contig: 'A1-80',
            sequence: '',
            predict: true,
          },
        ],
        symmetry: {
          kind: 'cyclic',
          order: 3,
        },
        defaults: {
          num_designs: 8,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
  {
    id: 'rfd3-motif-scaffold',
    name: 'Motif scaffolding',
    description: 'Scaffold a short functional motif into a stable fold.',
    category: 'motif-scaffold',
    contigHint: 'Fixed motif with free flanking scaffold',
    payload: JSON.stringify(
      {
        name: 'motif_scaffold_demo',
        components: [
          {
            contig: 'A1-50/10-30 A51-60 A61-110/10-30',
            sequence: 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXGHXDXHXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
            predict: true,
            inpaint: [51, 52, 53, 54, 55, 56, 57, 58, 59, 60],
          },
        ],
        defaults: {
          num_designs: 16,
          num_timesteps: 200,
          n_recycle: 3,
        },
      },
      null,
      2,
    ),
  },
];

// ---------------------------------------------------------------------------
// RF3 example inputs
// ---------------------------------------------------------------------------
export const RF3_EXAMPLES: Rf3Example[] = [
  {
    id: 'rf3-5vht',
    name: '5VHT (single chain, no MSA)',
    description: 'Folding 5VHT from JSON without MSA — quick test of your RF3 setup.',
    hasMsa: false,
    payload: JSON.stringify(
      {
        name: '5vht_from_json',
        components: [
          {
            seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK',
            chain_id: 'A',
          },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: 'rf3-3en2-msa',
    name: '3EN2 (with MSA)',
    description: 'Fold 3EN2 using an MSA in .a3m format for higher accuracy.',
    hasMsa: true,
    payload: JSON.stringify(
      {
        name: 'example_with_msa',
        components: [
          {
            seq: 'AINRLQLVATLVEREV(MSE)RYTPAGVPIVNCLLSYSGQA(MSE)EAQAARQVEFSIEALGAGK(MSE)ASVLDRIAPGTVLECVGFLARKHRSSKALVFHISGLEHHHHHH',
            msa_path: '/path/to/msa.a3m',
            chain_id: 'A',
          },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: 'rf3-batch',
    name: 'Batch (multiple inputs)',
    description: 'Process multiple predictions in a single command to amortize startup cost.',
    hasMsa: false,
    payload: JSON.stringify(
      [
        {
          name: 'batch_example_1',
          components: [{ seq: 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK', chain_id: 'A' }],
        },
        {
          name: 'batch_example_2',
          components: [{ seq: 'GIVEQCCTSICSLYQLENYCNFVNQHLCGSHLVEALYLVCGERGFFYTPKT', chain_id: 'A' }],
        },
      ],
      null,
      2,
    ),
  },
];

// ---------------------------------------------------------------------------
// MPNN weight variants
// ---------------------------------------------------------------------------
export const MPNN_WEIGHT_VARIANTS: MpnnWeightVariant[] = [
  // ProteinMPNN
  { id: 'pmpnn-020', modelType: 'protein_mpnn', label: 'σ=0.20 (recommended)', filename: 'proteinmpnn_v_48_020.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_020.pt', sigma: '0.20', neighbors: 48 },
  { id: 'pmpnn-002', modelType: 'protein_mpnn', label: 'σ=0.02', filename: 'proteinmpnn_v_48_002.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_002.pt', sigma: '0.02', neighbors: 48 },
  { id: 'pmpnn-010', modelType: 'protein_mpnn', label: 'σ=0.10', filename: 'proteinmpnn_v_48_010.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_010.pt', sigma: '0.10', neighbors: 48 },
  { id: 'pmpnn-030', modelType: 'protein_mpnn', label: 'σ=0.30', filename: 'proteinmpnn_v_48_030.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/proteinmpnn_v_48_030.pt', sigma: '0.30', neighbors: 48 },
  // LigandMPNN
  { id: 'lmpnn-010-25', modelType: 'ligand_mpnn', label: 'σ=0.10, ctx=25 (recommended)', filename: 'ligandmpnn_v_32_010_25.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_010_25.pt', sigma: '0.10', neighbors: 32, notes: '25-atom ligand context' },
  { id: 'lmpnn-005-25', modelType: 'ligand_mpnn', label: 'σ=0.05, ctx=25', filename: 'ligandmpnn_v_32_005_25.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_005_25.pt', sigma: '0.05', neighbors: 32, notes: '25-atom ligand context' },
  { id: 'lmpnn-020-25', modelType: 'ligand_mpnn', label: 'σ=0.20, ctx=25', filename: 'ligandmpnn_v_32_020_25.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_020_25.pt', sigma: '0.20', neighbors: 32, notes: '25-atom ligand context' },
  { id: 'lmpnn-030-25', modelType: 'ligand_mpnn', label: 'σ=0.30, ctx=25', filename: 'ligandmpnn_v_32_030_25.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/ligandmpnn_v_32_030_25.pt', sigma: '0.30', neighbors: 32, notes: '25-atom ligand context' },
  // SolubleMPNN
  { id: 'smpnn-020', modelType: 'soluble_mpnn', label: 'σ=0.20 (recommended)', filename: 'solublempnn_v_48_020.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_020.pt', sigma: '0.20', neighbors: 48 },
  { id: 'smpnn-002', modelType: 'soluble_mpnn', label: 'σ=0.02', filename: 'solublempnn_v_48_002.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_002.pt', sigma: '0.02', neighbors: 48 },
  { id: 'smpnn-010', modelType: 'soluble_mpnn', label: 'σ=0.10', filename: 'solublempnn_v_48_010.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_010.pt', sigma: '0.10', neighbors: 48 },
  { id: 'smpnn-030', modelType: 'soluble_mpnn', label: 'σ=0.30', filename: 'solublempnn_v_48_030.pt', url: 'https://files.ipd.uw.edu/pub/ligandmpnn/solublempnn_v_48_030.pt', sigma: '0.30', neighbors: 48 },
];

// ---------------------------------------------------------------------------
// Quick FAQ / docs fragments
// ---------------------------------------------------------------------------
export const FOUNDRY_CLI_REFERENCE = [
  {
    command: 'foundry install base-models',
    description: 'Download the latest RFD3, RF3 and MPNN checkpoints to ~/.foundry/checkpoints',
  },
  {
    command: 'foundry install base-models --checkpoint-dir /data/ckpts',
    description: 'Install to a custom checkpoint directory; sets FOUNDRY_CHECKPOINT_DIRS',
  },
  {
    command: 'foundry list-available',
    description: 'List all checkpoints available in the registry',
  },
  {
    command: 'foundry list-installed',
    description: 'List checkpoints already downloaded locally',
  },
  {
    command: 'rfd3 design out_dir=logs/demo inputs=models/rfd3/docs/examples/demo.json skip_existing=False dump_trajectories=True prevalidate_inputs=True',
    description: 'Run RFD3 design with trajectory dumping and input pre-validation',
  },
  {
    command: "rf3 fold inputs='models/rf3/tests/data/5vht_from_json.json' out_dir='logs/rf3/5vht'",
    description: 'Fold 5VHT from a JSON input spec',
  },
  {
    command: "rf3 fold inputs='models/rf3/docs/examples/3en2_from_json_with_msa.json' ckpt_path='/path/to/rf3_921.pt'",
    description: 'Fold 3EN2 with an MSA using the benchmark checkpoint',
  },
  {
    command: 'mpnn model_type=protein_mpnn is_legacy_weights=True input_pdb=path/to/backbone.pdb out_dir=logs/mpnn',
    description: 'Run ProteinMPNN inverse folding with legacy weights',
  },
];

// Tiny sample CIF for the structure viewer demo
export const SAMPLE_CIF = `data_sample_protein
#
_entry.id   SAMPLE
#
_entity.id   1
_entity.type   polymer
_entity_poly.entity_id   1
_entity_poly.type   polypeptide(L)
_entity_poly.seq_one_letter_code   MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRVGDGTQDNLSGAEK
#
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_seq_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.occupancy
_atom_site.B_iso_or_equiv
ATOM   1  N  N   MET A 1   1.000   1.000   1.000  1.00 20.00
ATOM   2  CA C   MET A 1   1.458   2.078   1.000  1.00 20.00
ATOM   3  C  C   MET A 1   0.000   3.000   1.000  1.00 20.00
ATOM   4  O  O   MET A 1  -0.500   3.500   2.000  1.00 20.00
ATOM   5  N  N   LYS A 2   3.000   1.500   1.000  1.00 20.00
ATOM   6  CA C   LYS A 2   4.000   2.500   1.000  1.00 20.00
ATOM   7  C  C   LYS A 2   5.000   1.500   1.000  1.00 20.00
ATOM   8  O  O   LYS A 2   6.000   2.000   1.000  1.00 20.00
ATOM   9  N  N   THR A 3   5.500   0.500   1.000  1.00 20.00
ATOM  10  CA C   THR A 3   6.500   0.000   1.000  1.00 20.00
#
`;
