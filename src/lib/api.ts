// Client-side fetch helpers for the Foundry API.

import type { Job, Checkpoint, Preset, ModelType } from './types';

async function jsonOrThrow<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${res.statusText} — ${text}`);
  }
  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------
export interface CreateJobInput {
  modelType: ModelType;
  title: string;
  inputPayload: string;
  cliArgs: string;
  outDir: string;
}

export const jobsApi = {
  async list(): Promise<Job[]> {
    return jsonOrThrow(await fetch('/api/jobs'));
  },
  async get(id: string): Promise<Job> {
    return jsonOrThrow(await fetch(`/api/jobs/${id}`));
  },
  async create(input: CreateJobInput): Promise<Job> {
    return jsonOrThrow(
      await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  },
  async run(id: string): Promise<Job> {
    return jsonOrThrow(await fetch(`/api/jobs/${id}/run`, { method: 'POST' }));
  },
  async cancel(id: string): Promise<Job> {
    return jsonOrThrow(await fetch(`/api/jobs/${id}/cancel`, { method: 'POST' }));
  },
  async remove(id: string): Promise<{ ok: true }> {
    return jsonOrThrow(await fetch(`/api/jobs/${id}`, { method: 'DELETE' }));
  },
  async logs(id: string): Promise<{ logs: string }> {
    return jsonOrThrow(await fetch(`/api/jobs/${id}/logs`));
  },
};

// ---------------------------------------------------------------------------
// Checkpoints
// ---------------------------------------------------------------------------
export const checkpointsApi = {
  async list(): Promise<Checkpoint[]> {
    return jsonOrThrow(await fetch('/api/models'));
  },
  async install(name: string, modelType: ModelType): Promise<{ ok: true; checkpoint: Checkpoint }> {
    return jsonOrThrow(
      await fetch('/api/models/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, modelType }),
      }),
    );
  },
  async uninstall(id: string): Promise<{ ok: true }> {
    return jsonOrThrow(await fetch(`/api/models/${id}`, { method: 'DELETE' }));
  },
  async seed(): Promise<{ ok: true; count: number }> {
    return jsonOrThrow(await fetch('/api/models/seed', { method: 'POST' }));
  },
};

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------
export const presetsApi = {
  async list(modelType?: ModelType): Promise<Preset[]> {
    const q = modelType ? `?modelType=${modelType}` : '';
    return jsonOrThrow(await fetch(`/api/presets${q}`));
  },
  async create(input: { name: string; modelType: ModelType; description?: string; payload: string }): Promise<Preset> {
    return jsonOrThrow(
      await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  },
  async remove(id: string): Promise<{ ok: true }> {
    return jsonOrThrow(await fetch(`/api/presets/${id}`, { method: 'DELETE' }));
  },
};

// ---------------------------------------------------------------------------
// Validate input JSON
// ---------------------------------------------------------------------------
export const validateApi = {
  async validate(input: string, modelType: ModelType): Promise<{ ok: boolean; error?: string; parsed?: unknown }> {
    return jsonOrThrow(
      await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, modelType }),
      }),
    );
  },
};
