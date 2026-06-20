import type { Job, JobResult, ModelType } from '@/lib/types';

// Convert a DB row to a typed Job (parsing JSON fields safely).
export function parseJob(row: {
  id: string;
  modelType: string;
  title: string;
  inputPayload: string;
  cliArgs: string;
  outDir: string;
  status: string;
  progress: number;
  logs: string;
  result: string | null;
  outputStructure: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
}): Job {
  let result: JobResult | null = null;
  if (row.result) {
    try {
      result = JSON.parse(row.result) as JobResult;
    } catch {
      result = null;
    }
  }
  return {
    id: row.id,
    modelType: row.modelType as ModelType,
    title: row.title,
    inputPayload: row.inputPayload,
    cliArgs: row.cliArgs,
    outDir: row.outDir,
    status: row.status as Job['status'],
    progress: row.progress,
    logs: row.logs,
    result,
    outputStructure: row.outputStructure,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function ts(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}
