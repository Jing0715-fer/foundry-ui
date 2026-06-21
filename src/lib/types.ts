// Shared TypeScript types for the Foundry UI

export type ModelType =
  | 'rfd3'
  | 'rfd3na'
  | 'rf3'
  | 'protein_mpnn'
  | 'ligand_mpnn'
  | 'soluble_mpnn';

export type JobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface Job {
  id: string;
  modelType: ModelType;
  title: string;
  inputPayload: string;
  cliArgs: string;
  outDir: string;
  status: JobStatus;
  progress: number;
  logs: string;
  result: JobResult | null;
  outputStructure: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface JobResult {
  summary: string;
  metrics: { label: string; value: string; hint?: string }[];
  outputFiles: { name: string; kind: 'cif' | 'csv' | 'json' | 'pdb' | 'log' | 'txt'; sizeBytes: number }[];
  durationSec: number;
  seed?: number;
  sampleCount?: number;
  /** Optional sample sequences for MPNN-family results */
  sequences?: { label: string; sequence: string; description?: string }[];
  /** Optional confidence timeseries for sparkline visualization */
  confidenceTrace?: number[];
  /** Optional metric history (one entry per design/sample) for sparklines */
  metricTrace?: { label: string; values: number[] }[];
}

export interface Checkpoint {
  id: string;
  modelType: ModelType;
  name: string;
  variant?: string;
  description?: string;
  size?: string;
  url?: string;
  installed: boolean;
}

export interface Preset {
  id: string;
  name: string;
  modelType: ModelType;
  description?: string;
  payload: string;
}

export interface ModelInfo {
  type: ModelType;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  category: 'design' | 'folding' | 'inverse-folding' | 'nucleic-acid';
  cliCommand: string;
  paperUrl: string;
  paperTitle: string;
  color: string; // tailwind gradient color name
  icon: string; // lucide icon name
  features: string[];
  defaultCheckpointVariant?: string;
}

export interface Rfd3Example {
  id: string;
  name: string;
  description: string;
  category: 'protein-binder' | 'nucleic-acid-binder' | 'small-molecule-binder' | 'enzyme' | 'symmetric' | 'motif-scaffold' | 'demo';
  payload: string;
  contigHint: string;
}

export interface Rf3Example {
  id: string;
  name: string;
  description: string;
  payload: string;
  hasMsa: boolean;
}

export interface MpnnWeightVariant {
  id: string;
  modelType: ModelType;
  label: string;
  filename: string;
  url: string;
  sigma: string;
  neighbors: number;
  notes?: string;
}
