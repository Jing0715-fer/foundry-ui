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

// Sample CIF (1ubq — ubiquitin, 76 residues) for the structure viewer demo
export const SAMPLE_CIF = `data_1ubq_b0_d0
#
_entry.id       1ubq_b0_d0
_entry.author   unknown_user
_entry.date     2026-06-23
_entry.time     17:16:56
#
_entity_poly.entity_id                      0
_entity_poly.type                           polypeptide(l)
_entity_poly.nstd_linkage                   no
_entity_poly.nstd_monomer                   no
_entity_poly.pdbx_seq_one_letter_code       MKIKVKFEDGKTLTLEVEDSDTIKELKEKIQEKTGIPPEEQVLIYKGKELEDDKTLADYNIKEGDTIELKLKPKGG
_entity_poly.pdbx_seq_one_letter_code_can   MKIKVKFEDGKTLTLEVEDSDTIKELKEKIQEKTGIPPEEQVLIYKGKELEDDKTLADYNIKEGDTIELKLKPKGG
_entity_poly.pdbx_strand_id                 A
_entity_poly.pdbx_target_identifier         ?
#
loop_
_chem_comp_bond.pdbx_ordinal 
_chem_comp_bond.comp_id 
_chem_comp_bond.atom_id_1 
_chem_comp_bond.atom_id_2 
_chem_comp_bond.value_order 
_chem_comp_bond.pdbx_aromatic_flag 
_chem_comp_bond.pdbx_stereo_config 
1  MET N  CA  SING N ?
2  MET CA C   SING N ?
3  MET C  O   DOUB N ?
4  LYS N  CA  SING N ?
5  LYS CA C   SING N ?
6  LYS C  O   DOUB N ?
7  ILE N  CA  SING N ?
8  ILE CA C   SING N ?
9  ILE C  O   DOUB N ?
10 VAL N  CA  SING N ?
11 VAL CA C   SING N ?
12 VAL C  O   DOUB N ?
13 PHE N  CA  SING N ?
14 PHE CA C   SING N ?
15 PHE C  O   DOUB N ?
16 GLU N  CA  SING N ?
17 GLU CA C   SING N ?
18 GLU C  O   DOUB N ?
19 ASP N  CA  SING N ?
20 ASP CA C   SING N ?
21 ASP C  O   DOUB N ?
22 GLY N  CA  SING N ?
23 GLY CA C   SING N ?
24 GLY C  O   DOUB N ?
25 THR N  CA  SING N ?
26 THR CA C   SING N ?
27 THR C  O   DOUB N ?
28 LEU N  CA  SING N ?
29 LEU CA C   SING N ?
30 LEU C  O   DOUB N ?
31 SER N  CA  SING N ?
32 SER CA C   SING N ?
33 SER C  O   DOUB N ?
34 GLN N  CA  SING N ?
35 GLN CA C   SING N ?
36 GLN C  O   DOUB N ?
37 PRO N  CA  SING N ?
38 PRO CA C   SING N ?
39 PRO C  O   DOUB N ?
40 TYR N  CA  SING N ?
41 TYR CA C   SING N ?
42 TYR C  O   DOUB N ?
43 ALA N  CA  SING N ?
44 ALA CA C   SING N ?
45 ALA C  O   DOUB N ?
46 ASN N  CA  SING N ?
47 ASN CA C   SING N ?
48 ASN C  O   DOUB N ?
49 GLY C  OXT SING N ?
#
loop_
_atom_site.group_PDB 
_atom_site.type_symbol 
_atom_site.label_atom_id 
_atom_site.label_alt_id 
_atom_site.label_comp_id 
_atom_site.label_asym_id 
_atom_site.label_entity_id 
_atom_site.label_seq_id 
_atom_site.pdbx_PDB_ins_code 
_atom_site.auth_seq_id 
_atom_site.auth_comp_id 
_atom_site.auth_asym_id 
_atom_site.auth_atom_id 
_atom_site.B_iso_or_equiv 
_atom_site.occupancy 
_atom_site.pdbx_formal_charge 
_atom_site.mpnn_temperature 
_atom_site.Cartn_x 
_atom_site.Cartn_y 
_atom_site.Cartn_z 
_atom_site.pdbx_PDB_model_num 
_atom_site.id 
ATOM N N   . MET A 0 1  . 1  MET A N   9.67  1.0  ? 0.1 27.34  24.43  2.614  1 1
ATOM C CA  . MET A 0 1  . 1  MET A CA  10.38 1.0  ? 0.1 26.266 25.413 2.842  1 2
ATOM C C   . MET A 0 1  . 1  MET A C   9.62  1.0  ? 0.1 26.913 26.639 3.531  1 3
ATOM O O   . MET A 0 1  . 1  MET A O   9.62  1.0  ? 0.1 27.886 26.463 4.263  1 4
ATOM N N   . LYS A 0 2  . 2  LYS A N   9.27  1.0  ? 0.1 26.335 27.77  3.258  1 5
ATOM C CA  . LYS A 0 2  . 2  LYS A CA  9.07  1.0  ? 0.1 26.85  29.021 3.898  1 6
ATOM C C   . LYS A 0 2  . 2  LYS A C   8.72  1.0  ? 0.1 26.1   29.253 5.202  1 7
ATOM O O   . LYS A 0 2  . 2  LYS A O   8.22  1.0  ? 0.1 24.865 29.024 5.33   1 8
ATOM N N   . ILE A 0 3  . 3  ILE A N   5.87  1.0  ? 0.1 26.849 29.656 6.217  1 9
ATOM C CA  . ILE A 0 3  . 3  ILE A CA  5.07  1.0  ? 0.1 26.235 30.058 7.497  1 10
ATOM C C   . ILE A 0 3  . 3  ILE A C   4.01  1.0  ? 0.1 26.882 31.428 7.862  1 11
ATOM O O   . ILE A 0 3  . 3  ILE A O   4.61  1.0  ? 0.1 27.906 31.711 7.264  1 12
ATOM N N   . LYS A 0 4  . 4  LYS A N   4.55  1.0  ? 0.1 26.214 32.097 8.771  1 13
ATOM C CA  . LYS A 0 4  . 4  LYS A CA  4.68  1.0  ? 0.1 26.772 33.436 9.197  1 14
ATOM C C   . LYS A 0 4  . 4  LYS A C   5.3   1.0  ? 0.1 27.151 33.362 10.65  1 15
ATOM O O   . LYS A 0 4  . 4  LYS A O   5.58  1.0  ? 0.1 26.35  32.778 11.395 1 16
ATOM N N   . VAL A 0 5  . 5  VAL A N   4.44  1.0  ? 0.1 28.26  33.943 11.096 1 17
ATOM C CA  . VAL A 0 5  . 5  VAL A CA  3.87  1.0  ? 0.1 28.605 33.965 12.503 1 18
ATOM C C   . VAL A 0 5  . 5  VAL A C   4.93  1.0  ? 0.1 28.638 35.461 12.9   1 19
ATOM O O   . VAL A 0 5  . 5  VAL A O   6.84  1.0  ? 0.1 29.522 36.103 12.32  1 20
ATOM N N   . LYS A 0 6  . 6  LYS A N   6.04  1.0  ? 0.1 27.751 35.867 13.74  1 21
ATOM C CA  . LYS A 0 6  . 6  LYS A CA  6.12  1.0  ? 0.1 27.691 37.315 14.143 1 22
ATOM C C   . LYS A 0 6  . 6  LYS A C   6.57  1.0  ? 0.1 28.469 37.475 15.42  1 23
ATOM O O   . LYS A 0 6  . 6  LYS A O   5.76  1.0  ? 0.1 28.213 36.753 16.411 1 24
ATOM N N   . PHE A 0 7  . 7  PHE A N   7.41  1.0  ? 0.1 29.426 38.43  15.446 1 25
ATOM C CA  . PHE A 0 7  . 7  PHE A CA  7.48  1.0  ? 0.1 30.225 38.643 16.662 1 26
ATOM C C   . PHE A 0 7  . 7  PHE A C   8.75  1.0  ? 0.1 29.664 39.839 17.434 1 27
ATOM O O   . PHE A 0 7  . 7  PHE A O   8.58  1.0  ? 0.1 28.85  40.565 16.859 1 28
ATOM N N   . GLU A 0 8  . 8  GLU A N   9.84  1.0  ? 0.1 30.132 40.069 18.642 1 29
ATOM C CA  . GLU A 0 8  . 8  GLU A CA  14.15 1.0  ? 0.1 29.607 41.18  19.467 1 30
ATOM C C   . GLU A 0 8  . 8  GLU A C   17.37 1.0  ? 0.1 30.075 42.538 18.984 1 31
ATOM O O   . GLU A 0 8  . 8  GLU A O   17.01 1.0  ? 0.1 29.586 43.57  19.483 1 32
ATOM N N   . ASP A 0 9  . 9  ASP A N   18.33 1.0  ? 0.1 30.991 42.571 17.998 1 33
ATOM C CA  . ASP A 0 9  . 9  ASP A CA  19.24 1.0  ? 0.1 31.422 43.94  17.553 1 34
ATOM C C   . ASP A 0 9  . 9  ASP A C   19.48 1.0  ? 0.1 30.755 44.351 16.277 1 35
ATOM O O   . ASP A 0 9  . 9  ASP A O   23.14 1.0  ? 0.1 31.207 45.268 15.566 1 36
ATOM N N   . GLY A 0 10 . 10 GLY A N   19.43 1.0  ? 0.1 29.721 43.673 15.885 1 37
ATOM C CA  . GLY A 0 10 . 10 GLY A CA  18.74 1.0  ? 0.1 28.978 43.96  14.678 1 38
ATOM C C   . GLY A 0 10 . 10 GLY A C   17.62 1.0  ? 0.1 29.604 43.507 13.393 1 39
ATOM O O   . GLY A 0 10 . 10 GLY A O   19.74 1.0  ? 0.1 29.219 43.981 12.301 1 40
ATOM N N   . LYS A 0 11 . 11 LYS A N   13.56 1.0  ? 0.1 30.563 42.623 13.495 1 41
ATOM C CA  . LYS A 0 11 . 11 LYS A CA  11.91 1.0  ? 0.1 31.191 42.012 12.331 1 42
ATOM C C   . LYS A 0 11 . 11 LYS A C   10.18 1.0  ? 0.1 30.459 40.666 12.13  1 43
ATOM O O   . LYS A 0 11 . 11 LYS A O   9.1   1.0  ? 0.1 30.253 39.991 13.133 1 44
ATOM N N   . THR A 0 12 . 12 THR A N   9.63  1.0  ? 0.1 30.163 40.338 10.886 1 45
ATOM C CA  . THR A 0 12 . 12 THR A CA  9.85  1.0  ? 0.1 29.542 39.02  10.653 1 46
ATOM C C   . THR A 0 12 . 12 THR A C   11.66 1.0  ? 0.1 30.494 38.261 9.729  1 47
ATOM O O   . THR A 0 12 . 12 THR A O   12.33 1.0  ? 0.1 30.849 38.85  8.706  1 48
ATOM N N   . LEU A 0 13 . 13 LEU A N   10.42 1.0  ? 0.1 30.795 37.015 10.095 1 49
ATOM C CA  . LEU A 0 13 . 13 LEU A CA  11.84 1.0  ? 0.1 31.72  36.289 9.176  1 50
ATOM C C   . LEU A 0 13 . 13 LEU A C   10.55 1.0  ? 0.1 30.955 35.211 8.459  1 51
ATOM O O   . LEU A 0 13 . 13 LEU A O   11.92 1.0  ? 0.1 30.025 34.618 9.04   1 52
ATOM N N   . THR A 0 14 . 14 THR A N   9.39  1.0  ? 0.1 31.244 34.986 7.197  1 53
ATOM C CA  . THR A 0 14 . 14 THR A CA  9.63  1.0  ? 0.1 30.505 33.884 6.512  1 54
ATOM C C   . THR A 0 14 . 14 THR A C   11.2  1.0  ? 0.1 31.409 32.68  6.446  1 55
ATOM O O   . THR A 0 14 . 14 THR A O   11.63 1.0  ? 0.1 32.619 32.812 6.125  1 56
ATOM N N   . LEU A 0 15 . 15 LEU A N   8.29  1.0  ? 0.1 30.884 31.485 6.666  1 57
ATOM C CA  . LEU A 0 15 . 15 LEU A CA  9.03  1.0  ? 0.1 31.677 30.275 6.639  1 58
ATOM C C   . LEU A 0 15 . 15 LEU A C   8.59  1.0  ? 0.1 31.022 29.288 5.665  1 59
ATOM O O   . LEU A 0 15 . 15 LEU A O   7.79  1.0  ? 0.1 29.809 29.395 5.545  1 60
ATOM N N   . GLU A 0 16 . 16 GLU A N   11.04 1.0  ? 0.1 31.834 28.412 5.125  1 61
ATOM C CA  . GLU A 0 16 . 16 GLU A CA  11.5  1.0  ? 0.1 31.22  27.341 4.275  1 62
ATOM C C   . GLU A 0 16 . 16 GLU A C   10.13 1.0  ? 0.1 31.44  26.079 5.08   1 63
ATOM O O   . GLU A 0 16 . 16 GLU A O   9.83  1.0  ? 0.1 32.576 25.802 5.461  1 64
ATOM N N   . VAL A 0 17 . 17 VAL A N   8.99  1.0  ? 0.1 30.31  25.458 5.384  1 65
ATOM C CA  . VAL A 0 17 . 17 VAL A CA  8.85  1.0  ? 0.1 30.288 24.245 6.193  1 66
ATOM C C   . VAL A 0 17 . 17 VAL A C   8.04  1.0  ? 0.1 29.279 23.227 5.641  1 67
ATOM O O   . VAL A 0 17 . 17 VAL A O   8.99  1.0  ? 0.1 28.478 23.522 4.725  1 68
ATOM N N   . GLU A 0 18 . 18 GLU A N   7.29  1.0  ? 0.1 29.38  22.057 6.232  1 69
ATOM C CA  . GLU A 0 18 . 18 GLU A CA  7.08  1.0  ? 0.1 28.468 20.94  5.98   1 70
ATOM C C   . GLU A 0 18 . 18 GLU A C   6.45  1.0  ? 0.1 27.819 20.609 7.316  1 71
ATOM O O   . GLU A 0 18 . 18 GLU A O   5.28  1.0  ? 0.1 28.449 20.674 8.36   1 72
ATOM N N   . ASP A 0 19 . 19 ASP A N   7.24  1.0  ? 0.1 26.559 20.22  7.288  1 73
ATOM C CA  . ASP A 0 19 . 19 ASP A CA  7.07  1.0  ? 0.1 25.829 19.825 8.494  1 74
ATOM C C   . ASP A 0 19 . 19 ASP A C   6.65  1.0  ? 0.1 26.541 18.732 9.251  1 75
ATOM O O   . ASP A 0 19 . 19 ASP A O   6.37  1.0  ? 0.1 26.333 18.536 10.457 1 76
ATOM N N   . SER A 0 20 . 20 SER A N   6.8   1.0  ? 0.1 27.361 17.959 8.559  1 77
ATOM C CA  . SER A 0 20 . 20 SER A CA  6.28  1.0  ? 0.1 28.054 16.835 9.21   1 78
ATOM C C   . SER A 0 20 . 20 SER A C   8.45  1.0  ? 0.1 29.258 17.318 9.984  1 79
ATOM O O   . SER A 0 20 . 20 SER A O   7.26  1.0  ? 0.1 29.93  16.477 10.606 1 80
ATOM N N   . ASP A 0 21 . 21 ASP A N   7.5   1.0  ? 0.1 29.599 18.599 9.828  1 81
ATOM C CA  . ASP A 0 21 . 21 ASP A CA  7.7   1.0  ? 0.1 30.796 19.083 10.566 1 82
ATOM C C   . ASP A 0 21 . 21 ASP A C   7.08  1.0  ? 0.1 30.491 19.162 12.04  1 83
ATOM O O   . ASP A 0 21 . 21 ASP A O   8.11  1.0  ? 0.1 29.367 19.523 12.441 1 84
ATOM N N   . THR A 0 22 . 22 THR A N   5.37  1.0  ? 0.1 31.51  18.936 12.852 1 85
ATOM C CA  . THR A 0 22 . 22 THR A CA  6.01  1.0  ? 0.1 31.398 19.064 14.286 1 86
ATOM C C   . THR A 0 22 . 22 THR A C   8.01  1.0  ? 0.1 31.593 20.553 14.655 1 87
ATOM O O   . THR A 0 22 . 22 THR A O   8.11  1.0  ? 0.1 32.159 21.311 13.861 1 88
ATOM N N   . ILE A 0 23 . 23 ILE A N   8.32  1.0  ? 0.1 31.113 20.863 15.86  1 89
ATOM C CA  . ILE A 0 23 . 23 ILE A CA  9.92  1.0  ? 0.1 31.288 22.201 16.417 1 90
ATOM C C   . ILE A 0 23 . 23 ILE A C   10.01 1.0  ? 0.1 32.776 22.519 16.577 1 91
ATOM O O   . ILE A 0 23 . 23 ILE A O   8.71  1.0  ? 0.1 33.233 23.659 16.384 1 92
ATOM N N   . LYS A 0 24 . 24 LYS A N   9.54  1.0  ? 0.1 33.548 21.526 16.95  1 93
ATOM C CA  . LYS A 0 24 . 24 LYS A CA  11.81 1.0  ? 0.1 35.031 21.722 17.069 1 94
ATOM C C   . LYS A 0 24 . 24 LYS A C   11.14 1.0  ? 0.1 35.615 22.19  15.759 1 95
ATOM O O   . LYS A 0 24 . 24 LYS A O   10.62 1.0  ? 0.1 36.532 23.046 15.724 1 96
ATOM N N   . GLU A 0 25 . 25 GLU A N   9.43  1.0  ? 0.1 35.139 21.624 14.662 1 97
ATOM C CA  . GLU A 0 25 . 25 GLU A CA  10.96 1.0  ? 0.1 35.59  21.945 13.302 1 98
ATOM C C   . GLU A 0 25 . 25 GLU A C   9.68  1.0  ? 0.1 35.238 23.382 12.92  1 99
ATOM O O   . GLU A 0 25 . 25 GLU A O   9.33  1.0  ? 0.1 36.066 24.109 12.333 1 100
ATOM N N   . LEU A 0 26 . 26 LEU A N   6.52  1.0  ? 0.1 34.007 23.745 13.25  1 101
ATOM C CA  . LEU A 0 26 . 26 LEU A CA  5.53  1.0  ? 0.1 33.533 25.097 12.978 1 102
ATOM C C   . LEU A 0 26 . 26 LEU A C   4.42  1.0  ? 0.1 34.441 26.099 13.684 1 103
ATOM O O   . LEU A 0 26 . 26 LEU A O   3.4   1.0  ? 0.1 34.883 27.09  13.093 1 104
ATOM N N   . LYS A 0 27 . 27 LYS A N   2.64  1.0  ? 0.1 34.734 25.822 14.949 1 105
ATOM C CA  . LYS A 0 27 . 27 LYS A CA  4.14  1.0  ? 0.1 35.596 26.715 15.736 1 106
ATOM C C   . LYS A 0 27 . 27 LYS A C   5.58  1.0  ? 0.1 36.975 26.826 15.107 1 107
ATOM O O   . LYS A 0 27 . 27 LYS A O   4.11  1.0  ? 0.1 37.579 27.926 15.159 1 108
ATOM N N   . GLU A 0 28 . 28 GLU A N   6.61  1.0  ? 0.1 37.499 25.743 14.571 1 109
ATOM C CA  . GLU A 0 28 . 28 GLU A CA  7.74  1.0  ? 0.1 38.794 25.761 13.88  1 110
ATOM C C   . GLU A 0 28 . 28 GLU A C   9.17  1.0  ? 0.1 38.728 26.591 12.611 1 111
ATOM O O   . GLU A 0 28 . 28 GLU A O   11.45 1.0  ? 0.1 39.704 27.346 12.277 1 112
ATOM N N   . LYS A 0 29 . 29 LYS A N   8.96  1.0  ? 0.1 37.633 26.543 11.867 1 113
ATOM C CA  . LYS A 0 29 . 29 LYS A CA  7.9   1.0  ? 0.1 37.471 27.391 10.668 1 114
ATOM C C   . LYS A 0 29 . 29 LYS A C   6.92  1.0  ? 0.1 37.441 28.882 11.052 1 115
ATOM O O   . LYS A 0 29 . 29 LYS A O   6.87  1.0  ? 0.1 38.02  29.772 10.382 1 116
ATOM N N   . ILE A 0 30 . 30 ILE A N   4.57  1.0  ? 0.1 36.811 29.17  12.192 1 117
ATOM C CA  . ILE A 0 30 . 30 ILE A CA  5.58  1.0  ? 0.1 36.731 30.57  12.645 1 118
ATOM C C   . ILE A 0 30 . 30 ILE A C   7.26  1.0  ? 0.1 38.148 30.981 13.069 1 119
ATOM O O   . ILE A 0 30 . 30 ILE A O   9.46  1.0  ? 0.1 38.544 32.15  12.856 1 120
ATOM N N   . GLN A 0 31 . 31 GLN A N   7.06  1.0  ? 0.1 38.883 30.11  13.713 1 121
ATOM C CA  . GLN A 0 31 . 31 GLN A CA  8.67  1.0  ? 0.1 40.269 30.508 14.115 1 122
ATOM C C   . GLN A 0 31 . 31 GLN A C   10.9  1.0  ? 0.1 41.092 30.808 12.851 1 123
ATOM O O   . GLN A 0 31 . 31 GLN A O   9.63  1.0  ? 0.1 41.828 31.808 12.681 1 124
ATOM N N   . GLU A 0 32 . 32 GLU A N   10.93 1.0  ? 0.1 41.001 29.878 11.931 1 125
ATOM C CA  . GLU A 0 32 . 32 GLU A CA  14.01 1.0  ? 0.1 41.718 30.022 10.643 1 126
ATOM C C   . GLU A 0 32 . 32 GLU A C   14.04 1.0  ? 0.1 41.399 31.338 9.967  1 127
ATOM O O   . GLU A 0 32 . 32 GLU A O   13.39 1.0  ? 0.1 42.26  32.036 9.381  1 128
ATOM N N   . LYS A 0 33 . 33 LYS A N   14.22 1.0  ? 0.1 40.117 31.75  9.988  1 129
ATOM C CA  . LYS A 0 33 . 33 LYS A CA  14.0  1.0  ? 0.1 39.808 32.994 9.233  1 130
ATOM C C   . LYS A 0 33 . 33 LYS A C   12.37 1.0  ? 0.1 39.837 34.271 9.995  1 131
ATOM O O   . LYS A 0 33 . 33 LYS A O   12.17 1.0  ? 0.1 40.164 35.323 9.345  1 132
ATOM N N   . THR A 0 34 . 34 THR A N   10.11 1.0  ? 0.1 39.655 34.335 11.285 1 133
ATOM C CA  . THR A 0 34 . 34 THR A CA  10.07 1.0  ? 0.1 39.676 35.547 12.072 1 134
ATOM C C   . THR A 0 34 . 34 THR A C   9.32  1.0  ? 0.1 40.675 35.527 13.2   1 135
ATOM O O   . THR A 0 34 . 34 THR A O   11.61 1.0  ? 0.1 40.814 36.528 13.911 1 136
ATOM N N   . GLY A 0 35 . 35 GLY A N   7.22  1.0  ? 0.1 41.317 34.393 13.432 1 137
ATOM C CA  . GLY A 0 35 . 35 GLY A CA  6.29  1.0  ? 0.1 42.345 34.269 14.431 1 138
ATOM C C   . GLY A 0 35 . 35 GLY A C   6.93  1.0  ? 0.1 41.949 34.076 15.842 1 139
ATOM O O   . GLY A 0 35 . 35 GLY A O   7.41  1.0  ? 0.1 42.829 34.0   16.739 1 140
ATOM N N   . ILE A 0 36 . 36 ILE A N   5.86  1.0  ? 0.1 40.642 33.916 16.112 1 141
ATOM C CA  . ILE A 0 36 . 36 ILE A CA  6.07  1.0  ? 0.1 40.226 33.716 17.509 1 142
ATOM C C   . ILE A 0 36 . 36 ILE A C   6.36  1.0  ? 0.1 40.449 32.278 17.945 1 143
ATOM O O   . ILE A 0 36 . 36 ILE A O   6.18  1.0  ? 0.1 39.936 31.336 17.315 1 144
ATOM N N   . PRO A 0 37 . 37 PRO A N   8.65  1.0  ? 0.1 41.189 32.085 19.031 1 145
ATOM C CA  . PRO A 0 37 . 37 PRO A CA  9.18  1.0  ? 0.1 41.461 30.751 19.594 1 146
ATOM C C   . PRO A 0 37 . 37 PRO A C   9.85  1.0  ? 0.1 40.168 30.026 19.918 1 147
ATOM O O   . PRO A 0 37 . 37 PRO A O   8.51  1.0  ? 0.1 39.264 30.662 20.521 1 148
ATOM N N   . PRO A 0 38 . 38 PRO A N   8.71  1.0  ? 0.1 40.059 28.758 19.607 1 149
ATOM C CA  . PRO A 0 38 . 38 PRO A CA  9.08  1.0  ? 0.1 38.817 28.02  19.889 1 150
ATOM C C   . PRO A 0 38 . 38 PRO A C   9.28  1.0  ? 0.1 38.421 28.048 21.341 1 151
ATOM O O   . PRO A 0 38 . 38 PRO A O   6.5   1.0  ? 0.1 37.213 28.036 21.704 1 152
ATOM N N   . GLU A 0 39 . 39 GLU A N   11.2  1.0  ? 0.1 39.374 28.09  22.24  1 153
ATOM C CA  . GLU A 0 39 . 39 GLU A CA  14.96 1.0  ? 0.1 39.063 28.063 23.695 1 154
ATOM C C   . GLU A 0 39 . 39 GLU A C   13.99 1.0  ? 0.1 38.365 29.335 24.159 1 155
ATOM O O   . GLU A 0 39 . 39 GLU A O   13.75 1.0  ? 0.1 37.684 29.39  25.221 1 156
ATOM N N   . GLU A 0 40 . 40 GLU A N   11.6  1.0  ? 0.1 38.419 30.373 23.341 1 157
ATOM C CA  . GLU A 0 40 . 40 GLU A CA  10.76 1.0  ? 0.1 37.738 31.637 23.712 1 158
ATOM C C   . GLU A 0 40 . 40 GLU A C   8.01  1.0  ? 0.1 36.334 31.742 23.087 1 159
ATOM O O   . GLU A 0 40 . 40 GLU A O   8.96  1.0  ? 0.1 35.574 32.618 23.483 1 160
ATOM N N   . GLN A 0 41 . 41 GLN A N   6.52  1.0  ? 0.1 36.0   30.86  22.172 1 161
ATOM C CA  . GLN A 0 41 . 41 GLN A CA  3.87  1.0  ? 0.1 34.738 30.875 21.473 1 162
ATOM C C   . GLN A 0 41 . 41 GLN A C   4.79  1.0  ? 0.1 33.589 30.189 22.181 1 163
ATOM O O   . GLN A 0 41 . 41 GLN A O   6.34  1.0  ? 0.1 33.58  29.009 22.499 1 164
ATOM N N   . VAL A 0 42 . 42 VAL A N   5.73  1.0  ? 0.1 32.478 30.917 22.269 1 165
ATOM C CA  . VAL A 0 42 . 42 VAL A CA  6.97  1.0  ? 0.1 31.2   30.329 22.78  1 166
ATOM C C   . VAL A 0 42 . 42 VAL A C   7.15  1.0  ? 0.1 30.21  30.509 21.65  1 167
ATOM O O   . VAL A 0 42 . 42 VAL A O   7.33  1.0  ? 0.1 29.978 31.726 21.269 1 168
ATOM N N   . LEU A 0 43 . 43 LEU A N   4.65  1.0  ? 0.1 29.694 29.436 21.054 1 169
ATOM C CA  . LEU A 0 43 . 43 LEU A CA  3.51  1.0  ? 0.1 28.762 29.573 19.906 1 170
ATOM C C   . LEU A 0 43 . 43 LEU A C   5.56  1.0  ? 0.1 27.331 29.317 20.364 1 171
ATOM O O   . LEU A 0 43 . 43 LEU A O   4.19  1.0  ? 0.1 27.101 28.346 21.097 1 172
ATOM N N   . ILE A 0 44 . 44 ILE A N   4.58  1.0  ? 0.1 26.436 30.232 20.004 1 173
ATOM C CA  . ILE A 0 44 . 44 ILE A CA  5.55  1.0  ? 0.1 25.034 30.17  20.401 1 174
ATOM C C   . ILE A 0 44 . 44 ILE A C   5.46  1.0  ? 0.1 24.101 30.149 19.196 1 175
ATOM O O   . ILE A 0 44 . 44 ILE A O   6.04  1.0  ? 0.1 24.196 30.948 18.287 1 176
ATOM N N   . TYR A 0 45 . 45 TYR A N   6.75  1.0  ? 0.1 23.141 29.187 19.241 1 177
ATOM C CA  . TYR A 0 45 . 45 TYR A CA  4.7   1.0  ? 0.1 22.126 29.062 18.183 1 178
ATOM C C   . TYR A 0 45 . 45 TYR A C   6.34  1.0  ? 0.1 20.835 28.629 18.904 1 179
ATOM O O   . TYR A 0 45 . 45 TYR A O   5.45  1.0  ? 0.1 20.821 27.734 19.749 1 180
ATOM N N   . LYS A 0 46 . 46 LYS A N   6.53  1.0  ? 0.1 19.81  29.378 18.578 1 181
ATOM C CA  . LYS A 0 46 . 46 LYS A CA  7.15  1.0  ? 0.1 18.443 29.143 19.083 1 182
ATOM C C   . LYS A 0 46 . 46 LYS A C   9.0   1.0  ? 0.1 18.453 28.941 20.591 1 183
ATOM O O   . LYS A 0 46 . 46 LYS A O   11.15 1.0  ? 0.1 17.86  27.994 21.128 1 184
ATOM N N   . GLY A 0 47 . 47 GLY A N   9.35  1.0  ? 0.1 19.172 29.808 21.243 1 185
ATOM C CA  . GLY A 0 47 . 47 GLY A CA  11.68 1.0  ? 0.1 19.399 29.894 22.655 1 186
ATOM C C   . GLY A 0 47 . 47 GLY A C   11.14 1.0  ? 0.1 20.083 28.729 23.321 1 187
ATOM O O   . GLY A 0 47 . 47 GLY A O   13.93 1.0  ? 0.1 19.991 28.584 24.561 1 188
ATOM N N   . LYS A 0 48 . 48 LYS A N   10.47 1.0  ? 0.1 20.801 27.931 22.578 1 189
ATOM C CA  . LYS A 0 48 . 48 LYS A CA  8.82  1.0  ? 0.1 21.55  26.796 23.133 1 190
ATOM C C   . LYS A 0 48 . 48 LYS A C   7.68  1.0  ? 0.1 23.046 27.087 22.913 1 191
ATOM O O   . LYS A 0 48 . 48 LYS A O   6.47  1.0  ? 0.1 23.383 27.627 21.87  1 192
ATOM N N   . GLU A 0 49 . 49 GLU A N   8.89  1.0  ? 0.1 23.88  26.727 23.851 1 193
ATOM C CA  . GLU A 0 49 . 49 GLU A CA  7.18  1.0  ? 0.1 25.349 26.872 23.643 1 194
ATOM C C   . GLU A 0 49 . 49 GLU A C   8.23  1.0  ? 0.1 25.743 25.586 22.922 1 195
ATOM O O   . GLU A 0 49 . 49 GLU A O   9.7   1.0  ? 0.1 25.325 24.489 23.378 1 196
ATOM N N   . LEU A 0 50 . 50 LEU A N   6.51  1.0  ? 0.1 26.465 25.689 21.833 1 197
ATOM C CA  . LEU A 0 50 . 50 LEU A CA  7.41  1.0  ? 0.1 26.826 24.521 21.012 1 198
ATOM C C   . LEU A 0 50 . 50 LEU A C   8.27  1.0  ? 0.1 27.994 23.781 21.643 1 199
ATOM O O   . LEU A 0 50 . 50 LEU A O   8.34  1.0  ? 0.1 28.904 24.444 22.098 1 200
ATOM N N   . GLU A 0 51 . 51 GLU A N   9.43  1.0  ? 0.1 27.942 22.448 21.648 1 201
ATOM C CA  . GLU A 0 51 . 51 GLU A CA  11.9  1.0  ? 0.1 29.015 21.657 22.288 1 202
ATOM C C   . GLU A 0 51 . 51 GLU A C   11.49 1.0  ? 0.1 29.942 21.106 21.24  1 203
ATOM O O   . GLU A 0 51 . 51 GLU A O   9.88  1.0  ? 0.1 29.47  20.677 20.19  1 204
ATOM N N   . ASP A 0 52 . 52 ASP A N   12.71 1.0  ? 0.1 31.233 21.09  21.459 1 205
ATOM C CA  . ASP A 0 52 . 52 ASP A CA  16.56 1.0  ? 0.1 32.262 20.67  20.514 1 206
ATOM C C   . ASP A 0 52 . 52 ASP A C   15.83 1.0  ? 0.1 32.128 19.364 19.75  1 207
ATOM O O   . ASP A 0 52 . 52 ASP A O   17.21 1.0  ? 0.1 32.546 19.317 18.558 1 208
ATOM N N   . ASP A 0 53 . 53 ASP A N   15.0  1.0  ? 0.1 31.697 18.311 20.406 1 209
ATOM C CA  . ASP A 0 53 . 53 ASP A CA  11.77 1.0  ? 0.1 31.568 16.962 19.825 1 210
ATOM C C   . ASP A 0 53 . 53 ASP A C   11.1  1.0  ? 0.1 30.32  16.698 19.051 1 211
ATOM O O   . ASP A 0 53 . 53 ASP A O   11.25 1.0  ? 0.1 30.198 15.657 18.366 1 212
ATOM N N   . LYS A 0 54 . 54 LYS A N   8.53  1.0  ? 0.1 29.34  17.594 19.076 1 213
ATOM C CA  . LYS A 0 54 . 54 LYS A CA  9.05  1.0  ? 0.1 28.108 17.439 18.276 1 214
ATOM C C   . LYS A 0 54 . 54 LYS A C   8.96  1.0  ? 0.1 28.375 17.999 16.887 1 215
ATOM O O   . LYS A 0 54 . 54 LYS A O   11.6  1.0  ? 0.1 29.326 18.786 16.69  1 216
ATOM N N   . THR A 0 55 . 55 THR A N   9.05  1.0  ? 0.1 27.51  17.689 15.954 1 217
ATOM C CA  . THR A 0 55 . 55 THR A CA  9.03  1.0  ? 0.1 27.574 18.192 14.563 1 218
ATOM C C   . THR A 0 55 . 55 THR A C   8.15  1.0  ? 0.1 26.482 19.28  14.432 1 219
ATOM O O   . THR A 0 55 . 55 THR A O   5.91  1.0  ? 0.1 25.609 19.388 15.287 1 220
ATOM N N   . LEU A 0 56 . 56 LEU A N   6.91  1.0  ? 0.1 26.585 20.063 13.378 1 221
ATOM C CA  . LEU A 0 56 . 56 LEU A CA  8.29  1.0  ? 0.1 25.594 21.109 13.072 1 222
ATOM C C   . LEU A 0 56 . 56 LEU A C   8.05  1.0  ? 0.1 24.241 20.436 12.857 1 223
ATOM O O   . LEU A 0 56 . 56 LEU A O   10.17 1.0  ? 0.1 23.264 20.951 13.329 1 224
ATOM N N   . ALA A 0 57 . 57 ALA A N   8.92  1.0  ? 0.1 24.24  19.233 12.246 1 225
ATOM C CA  . ALA A 0 57 . 57 ALA A CA  9.0   1.0  ? 0.1 22.924 18.583 12.025 1 226
ATOM C C   . ALA A 0 57 . 57 ALA A C   9.44  1.0  ? 0.1 22.229 18.244 13.325 1 227
ATOM O O   . ALA A 0 57 . 57 ALA A O   10.91 1.0  ? 0.1 20.963 18.253 13.395 1 228
ATOM N N   . ASP A 0 58 . 58 ASP A N   9.11  1.0  ? 0.1 22.997 17.978 14.366 1 229
ATOM C CA  . ASP A 0 58 . 58 ASP A CA  7.91  1.0  ? 0.1 22.418 17.638 15.693 1 230
ATOM C C   . ASP A 0 58 . 58 ASP A C   9.12  1.0  ? 0.1 21.46  18.737 16.163 1 231
ATOM O O   . ASP A 0 58 . 58 ASP A O   8.61  1.0  ? 0.1 20.497 18.506 16.9   1 232
ATOM N N   . TYR A 0 59 . 59 TYR A N   7.97  1.0  ? 0.1 21.846 19.954 15.905 1 233
ATOM C CA  . TYR A 0 59 . 59 TYR A CA  8.45  1.0  ? 0.1 21.079 21.149 16.251 1 234
ATOM C C   . TYR A 0 59 . 59 TYR A C   10.98 1.0  ? 0.1 20.142 21.59  15.149 1 235
ATOM O O   . TYR A 0 59 . 59 TYR A O   12.95 1.0  ? 0.1 19.499 22.645 15.321 1 236
ATOM N N   . ASN A 0 60 . 60 ASN A N   12.38 1.0  ? 0.1 19.993 20.884 14.049 1 237
ATOM C CA  . ASN A 0 60 . 60 ASN A CA  13.94 1.0  ? 0.1 19.065 21.352 12.999 1 238
ATOM C C   . ASN A 0 60 . 60 ASN A C   14.16 1.0  ? 0.1 19.442 22.745 12.51  1 239
ATOM O O   . ASN A 0 60 . 60 ASN A O   14.26 1.0  ? 0.1 18.571 23.61  12.289 1 240
ATOM N N   . ILE A 0 61 . 61 ILE A N   11.08 1.0  ? 0.1 20.717 22.964 12.26  1 241
ATOM C CA  . ILE A 0 61 . 61 ILE A CA  11.78 1.0  ? 0.1 21.184 24.263 11.69  1 242
ATOM C C   . ILE A 0 61 . 61 ILE A C   13.74 1.0  ? 0.1 21.11  24.111 10.173 1 243
ATOM O O   . ILE A 0 61 . 61 ILE A O   14.6  1.0  ? 0.1 21.841 23.198 9.686  1 244
ATOM N N   . LYS A 0 62 . 62 LYS A N   13.97 1.0  ? 0.1 20.291 24.875 9.507  1 245
ATOM C CA  . LYS A 0 62 . 62 LYS A CA  15.52 1.0  ? 0.1 20.081 24.773 8.033  1 246
ATOM C C   . LYS A 0 62 . 62 LYS A C   13.94 1.0  ? 0.1 20.822 25.914 7.332  1 247
ATOM O O   . LYS A 0 62 . 62 LYS A O   12.15 1.0  ? 0.1 21.323 26.83  8.008  1 248
ATOM N N   . GLU A 0 63 . 63 GLU A N   11.73 1.0  ? 0.1 20.924 25.862 6.006  1 249
ATOM C CA  . GLU A 0 63 . 63 GLU A CA  11.97 1.0  ? 0.1 21.656 26.847 5.24   1 250
ATOM C C   . GLU A 0 63 . 63 GLU A C   10.41 1.0  ? 0.1 21.127 28.24  5.574  1 251
ATOM O O   . GLU A 0 63 . 63 GLU A O   9.59  1.0  ? 0.1 19.958 28.465 5.842  1 252
ATOM N N   . GLY A 0 64 . 64 GLY A N   10.04 1.0  ? 0.1 22.099 29.163 5.605  1 253
ATOM C CA  . GLY A 0 64 . 64 GLY A CA  10.94 1.0  ? 0.1 21.907 30.563 5.881  1 254
ATOM C C   . GLY A 0 64 . 64 GLY A C   9.74  1.0  ? 0.1 21.466 30.953 7.261  1 255
ATOM O O   . GLY A 0 64 . 64 GLY A O   9.42  1.0  ? 0.1 21.066 32.112 7.533  1 256
ATOM N N   . ASP A 0 65 . 65 ASP A N   6.85  1.0  ? 0.1 21.674 30.034 8.191  1 257
ATOM C CA  . ASP A 0 65 . 65 ASP A CA  6.9   1.0  ? 0.1 21.419 30.253 9.62   1 258
ATOM C C   . ASP A 0 65 . 65 ASP A C   4.72  1.0  ? 0.1 22.504 31.228 10.136 1 259
ATOM O O   . ASP A 0 65 . 65 ASP A O   3.91  1.0  ? 0.1 23.579 31.321 9.554  1 260
ATOM N N   . THR A 0 66 . 66 THR A N   4.48  1.0  ? 0.1 22.241 31.873 11.241 1 261
ATOM C CA  . THR A 0 66 . 66 THR A CA  3.8   1.0  ? 0.1 23.212 32.762 11.891 1 262
ATOM C C   . THR A 0 66 . 66 THR A C   4.6   1.0  ? 0.1 23.509 32.224 13.29  1 263
ATOM O O   . THR A 0 66 . 66 THR A O   5.33  1.0  ? 0.1 22.544 31.942 14.034 1 264
ATOM N N   . ILE A 0 67 . 67 ILE A N   4.17  1.0  ? 0.1 24.79  32.021 13.618 1 265
ATOM C CA  . ILE A 0 67 . 67 ILE A CA  3.85  1.0  ? 0.1 25.149 31.609 14.98  1 266
ATOM C C   . ILE A 0 67 . 67 ILE A C   3.8   1.0  ? 0.1 25.698 32.876 15.669 1 267
ATOM O O   . ILE A 0 67 . 67 ILE A O   5.54  1.0  ? 0.1 26.158 33.73  14.894 1 268
ATOM N N   . GLU A 0 68 . 68 GLU A N   2.94  1.0  ? 0.1 25.621 32.945 16.95  1 269
ATOM C CA  . GLU A 0 68 . 68 GLU A CA  4.17  1.0  ? 0.1 26.179 34.127 17.65  1 270
ATOM C C   . GLU A 0 68 . 68 GLU A C   5.32  1.0  ? 0.1 27.475 33.651 18.304 1 271
ATOM O O   . GLU A 0 68 . 68 GLU A O   7.7   1.0  ? 0.1 27.507 32.587 18.958 1 272
ATOM N N   . LEU A 0 69 . 69 LEU A N   5.29  1.0  ? 0.1 28.525 34.447 18.189 1 273
ATOM C CA  . LEU A 0 69 . 69 LEU A CA  3.97  1.0  ? 0.1 29.801 34.145 18.829 1 274
ATOM C C   . LEU A 0 69 . 69 LEU A C   5.07  1.0  ? 0.1 30.052 35.042 20.004 1 275
ATOM O O   . LEU A 0 69 . 69 LEU A O   4.34  1.0  ? 0.1 30.105 36.305 19.788 1 276
ATOM N N   . LYS A 0 70 . 70 LYS A N   4.29  1.0  ? 0.1 30.124 34.533 21.191 1 277
ATOM C CA  . LYS A 0 70 . 70 LYS A CA  6.26  1.0  ? 0.1 30.479 35.369 22.374 1 278
ATOM C C   . LYS A 0 70 . 70 LYS A C   9.22  1.0  ? 0.1 31.901 34.91  22.728 1 279
ATOM O O   . LYS A 0 70 . 70 LYS A O   9.36  1.0  ? 0.1 32.19  33.696 22.635 1 280
ATOM N N   . LEU A 0 71 . 71 LEU A N   12.71 1.0  ? 0.1 32.763 35.831 23.09  1 281
ATOM C CA  . LEU A 0 71 . 71 LEU A CA  16.06 1.0  ? 0.1 34.145 35.472 23.481 1 282
ATOM C C   . LEU A 0 71 . 71 LEU A C   18.09 1.0  ? 0.1 34.239 35.353 24.979 1 283
ATOM O O   . LEU A 0 71 . 71 LEU A O   19.26 1.0  ? 0.1 33.707 36.197 25.728 1 284
ATOM N N   . LYS A 0 72 . 72 LYS A N   21.47 1.0  ? 0.1 34.93  34.384 25.451 1 285
ATOM C CA  . LYS A 0 72 . 72 LYS A CA  25.83 1.0  ? 0.1 35.161 34.174 26.896 1 286
ATOM C C   . LYS A 0 72 . 72 LYS A C   27.74 1.0  ? 0.1 36.671 34.296 27.089 1 287
ATOM O O   . LYS A 0 72 . 72 LYS A O   30.65 1.0  ? 0.1 37.305 33.233 26.795 1 288
ATOM N N   . PRO A 0 73 . 73 PRO A N   28.93 0.45 ? 0.1 37.197 35.397 27.513 1 289
ATOM C CA  . PRO A 0 73 . 73 PRO A CA  30.76 0.45 ? 0.1 38.668 35.502 27.68  1 290
ATOM C C   . PRO A 0 73 . 73 PRO A C   32.18 0.45 ? 0.1 39.076 34.931 29.031 1 291
ATOM O O   . PRO A 0 73 . 73 PRO A O   32.31 0.45 ? 0.1 38.297 34.946 29.996 1 292
ATOM N N   . LYS A 0 74 . 74 LYS A N   33.82 0.45 ? 0.1 40.294 34.412 29.045 1 293
ATOM C CA  . LYS A 0 74 . 74 LYS A CA  35.33 0.45 ? 0.1 40.873 33.802 30.253 1 294
ATOM C C   . LYS A 0 74 . 74 LYS A C   36.22 0.45 ? 0.1 41.765 34.829 30.944 1 295
ATOM O O   . LYS A 0 74 . 74 LYS A O   36.7  0.45 ? 0.1 42.945 34.994 30.583 1 296
ATOM N N   . GLY A 0 75 . 75 GLY A N   36.31 0.25 ? 0.1 41.165 35.531 31.898 1 297
ATOM C CA  . GLY A 0 75 . 75 GLY A CA  36.07 0.25 ? 0.1 41.845 36.55  32.686 1 298
ATOM C C   . GLY A 0 75 . 75 GLY A C   36.16 0.25 ? 0.1 41.251 37.941 32.588 1 299
ATOM O O   . GLY A 0 75 . 75 GLY A O   36.26 0.25 ? 0.1 41.102 38.523 31.5   1 300
ATOM N N   . GLY A 0 76 . 76 GLY A N   36.05 0.25 ? 0.1 40.946 38.472 33.757 1 301
ATOM C CA  . GLY A 0 76 . 76 GLY A CA  36.19 0.25 ? 0.1 40.373 39.813 33.944 1 302
ATOM C C   . GLY A 0 76 . 76 GLY A C   36.2  0.25 ? 0.1 40.031 39.992 35.432 1 303
ATOM O O   . GLY A 0 76 . 76 GLY A O   36.13 0.25 ? 0.1 38.933 40.525 35.687 1 304
ATOM O OXT . GLY A 0 76 . 76 GLY A OXT 36.27 0.25 ? 0.1 40.862 39.575 36.251 1 305
#
_mpnn_input.structure_path                                    /mnt/c/Users/lijin/AppData/Local/Temp/1ubq.cif
_mpnn_input.name                                              1ubq
_mpnn_input.seed                                              42
_mpnn_input.batch_size                                        1
_mpnn_input.number_of_batches                                 1
_mpnn_input.remove_ccds                                       []
_mpnn_input.remove_waters                                     null
_mpnn_input.occupancy_threshold_sidechain                     0.0
_mpnn_input.occupancy_threshold_backbone                      0.0
_mpnn_input.undesired_res_names                               []
_mpnn_input.structure_noise                                   0.0
_mpnn_input.decode_type                                       auto_regressive
_mpnn_input.causality_pattern                                 auto_regressive
_mpnn_input.initialize_sequence_embedding_with_ground_truth   False
_mpnn_input.features_to_return                                null
_mpnn_input.atomize_side_chains                               False
_mpnn_input.fixed_residues                                    null
_mpnn_input.designed_residues                                 null
_mpnn_input.fixed_chains                                      null
_mpnn_input.designed_chains                                   null
_mpnn_input.bias                                              null
_mpnn_input.bias_per_residue                                  null
_mpnn_input.omit                                              '["UNK"]'
_mpnn_input.omit_per_residue                                  null
_mpnn_input.pair_bias                                         null
_mpnn_input.pair_bias_per_residue_pair                        null
_mpnn_input.temperature                                       0.1
_mpnn_input.temperature_per_residue                           null
_mpnn_input.symmetry_residues                                 null
_mpnn_input.symmetry_residues_weights                         null
_mpnn_input.homo_oligomer_chains                              null
_mpnn_input.repeat_sample_num                                 1
#
_mpnn_output.batch_idx                            0
_mpnn_output.design_idx                           0
_mpnn_output.designed_sequence                    MKIKVKFEDGKTLTLEVEDSDTIKELKEKIQEKTGIPPEEQVLIYKGKELEDDKTLADYNIKEGDTIELKLKPKGG
_mpnn_output.sequence_recovery                    0.5789473652839661
_mpnn_output.ligand_interface_sequence_recovery   null
_mpnn_output.model_type                           protein_mpnn
_mpnn_output.checkpoint_path                      /mnt/c/Users/lijin/.foundry/checkpoints/proteinmpnn_v_48_020.pt
_mpnn_output.is_legacy_weights                    True
#
`
;