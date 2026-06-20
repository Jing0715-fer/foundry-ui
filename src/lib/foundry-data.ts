import type {
  ModelInfo,
  Rfd3Example,
  Rf3Example,
  MpnnWeightVariant,
  Checkpoint,
} from './types';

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
