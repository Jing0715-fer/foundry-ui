import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseJob, ts } from '@/lib/job-utils';
import type { ModelType, JobResult } from '@/lib/types';
import { getModel } from '@/lib/foundry-data';

// POST /api/jobs/[id]/run
// Starts a simulated CLI execution in the background.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await db.job.findUnique({ where: { id } });
  if (!job) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (job.status === 'running') {
    return NextResponse.json({ error: 'already running' }, { status: 409 });
  }

  // Mark as running immediately
  await db.job.update({
    where: { id },
    data: {
      status: 'running',
      progress: 0,
      startedAt: new Date(),
      logs:
        job.logs +
        `[${ts()}] Loading checkpoint for ${job.modelType}...\n` +
        `[${ts()}] Foundry env: FOUNDRY_CHECKPOINT_DIRS=~/.foundry/checkpoints\n` +
        `[${ts()}] CLI: ${buildCli(job.modelType as ModelType, job.outDir, job.cliArgs)}\n`,
    },
  });

  // Run the simulation asynchronously (do not await)
  void simulateRun(id, job.modelType as ModelType, job.outDir).catch((err) => {
    console.error('simulateRun failed', err);
  });

  const updated = await db.job.findUnique({ where: { id } });
  return NextResponse.json(parseJob(updated!));
}

function buildCli(modelType: ModelType, outDir: string, cliArgs: string): string {
  const model = getModel(modelType)!;
  const base = model.cliCommand;
  const argList = cliArgs
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na':
      return `${base} out_dir=${outDir} ${argList.join(' ')}`.trim();
    case 'rf3':
      return `${base} out_dir=${outDir} ${argList.join(' ')}`.trim();
    case 'protein_mpnn':
    case 'ligand_mpnn':
    case 'soluble_mpnn':
      return `${base} out_dir=${outDir} ${argList.join(' ')}`.trim();
    default:
      return base;
  }
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// Simulate a model run: emit log lines over time, then produce a fake result.
async function simulateRun(id: string, modelType: ModelType, outDir: string) {
  const startedAt = Date.now();

  // SQLite doesn't support Prisma's `append` shorthand; read-modify-write.
  const appendLog = async (line: string) => {
    const current = await db.job.findUnique({ where: { id }, select: { logs: true } });
    const next = (current?.logs ?? '') + `[${ts()}] ${line}\n`;
    await db.job.update({ where: { id }, data: { logs: next } });
  };

  try {
    await appendLog('Initializing AtomWorks structure pipeline...');
    await sleep(500);
    await appendLog('Parsing input specification (JSON/YAML)...');
    await sleep(500);
    await appendLog('Featurizing input structures (tokenization, atom encoding)...');
    await sleep(800);

    // Model-specific phases
    const phases = modelPhases(modelType);
    const totalSteps = phases.length;
    for (let i = 0; i < totalSteps; i++) {
      const phase = phases[i];
      await appendLog(phase.label);
      await sleep(phase.durationMs);
      const progress = Math.round(((i + 1) / totalSteps) * 95);
      await db.job.update({ where: { id }, data: { progress } });
    }

    // Build the result
    const result = buildResult(modelType, outDir, startedAt);
    await appendLog(`Writing outputs to ${outDir}/ ...`);
    await sleep(400);
    for (const f of result.outputFiles) {
      await appendLog(`  • ${f.name} (${f.kind.toUpperCase()}, ${formatBytes(f.sizeBytes)})`);
    }
    await sleep(300);

    const finalLogs = await db.job.findUnique({ where: { id }, select: { logs: true } });
    await db.job.update({
      where: { id },
      data: {
        status: 'completed',
        progress: 100,
        completedAt: new Date(),
        result: JSON.stringify(result),
        outputStructure: `${outDir}/model.cif`,
        logs: (finalLogs?.logs ?? '') + `[${ts()}] ✓ Job completed in ${result.durationSec.toFixed(1)}s\n`,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const failLogs = await db.job.findUnique({ where: { id }, select: { logs: true } });
    await db.job.update({
      where: { id },
      data: {
        status: 'failed',
        completedAt: new Date(),
        logs: (failLogs?.logs ?? '') + `[${ts()}] ✗ Job failed: ${msg}\n`,
      },
    });
  }
}

function modelPhases(modelType: ModelType): { label: string; durationMs: number }[] {
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na':
      return [
        { label: 'Loading RFdiffusion3 checkpoint...', durationMs: 900 },
        { label: 'Building diffusion sampler (num_timesteps=200, n_recycle=3)...', durationMs: 700 },
        { label: 'Running timestep   0/200 (x_t ≈ noise)', durationMs: 300 },
        { label: 'Running timestep  50/200 ...', durationMs: 300 },
        { label: 'Running timestep 100/200 ...', durationMs: 300 },
        { label: 'Running timestep 150/200 ...', durationMs: 300 },
        { label: 'Running timestep 200/200 (x_0 ≈ structure)', durationMs: 300 },
        { label: 'Relaxing sidechains & resolving clashes...', durationMs: 700 },
        { label: 'Validating output structure (AtomWorks checks)...', durationMs: 500 },
      ];
    case 'rf3':
      return [
        { label: 'Loading RF3 checkpoint (Latest, 01/24)...', durationMs: 900 },
        { label: 'Extracting input components & MSAs...', durationMs: 600 },
        { label: 'Building trunk (MSA pair stack)...', durationMs: 800 },
        { label: 'Running recycling iteration 1/3 ...', durationMs: 600 },
        { label: 'Running recycling iteration 2/3 ...', durationMs: 600 },
        { label: 'Running recycling iteration 3/3 ...', durationMs: 600 },
        { label: 'Running structure module (diffusion head)...', durationMs: 900 },
        { label: 'Computing confidence metrics (pTM, ipTM, pLDDT)...', durationMs: 500 },
      ];
    case 'protein_mpnn':
    case 'ligand_mpnn':
    case 'soluble_mpnn':
      return [
        { label: 'Loading MPNN checkpoint (legacy weights)...', durationMs: 600 },
        { label: 'Building kNN graph (48 neighbors)...', durationMs: 400 },
        { label: 'Encoding backbone coordinates...', durationMs: 500 },
        { label: 'Sampling sequence (T=0.1, N=4)...', durationMs: 700 },
        { label: 'Computing recovery & diversity metrics...', durationMs: 400 },
      ];
    default:
      return [{ label: 'Running...', durationMs: 500 }];
  }
}

function buildResult(modelType: ModelType, outDir: string, startedAt: number): JobResult {
  const durationSec = (Date.now() - startedAt) / 1000 + Math.random() * 5 + 2;
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na': {
      const plddtTrace = Array.from({ length: 8 }, (_, i) =>
        Math.round((78 + Math.random() * 12 - i * 0.4) * 10) / 10,
      );
      const ptmTrace = plddtTrace.map((p) => Math.round((p / 100 - 0.05) * 100) / 100);
      return {
        summary: `Generated 8 de novo backbone designs via RFdiffusion3 (${modelType === 'rfd3na' ? 'joint protein–NA' : 'all-atom protein'} diffusion).`,
        metrics: [
          { label: 'Designs', value: '8', hint: 'num_designs' },
          { label: 'Backbone clash rate', value: '0.4%', hint: 'target < 1%' },
          { label: 'Mean pLDDT (RF3 self-fold)', value: '83.2', hint: 'target > 80' },
          { label: 'Mean pTM', value: '0.78', hint: 'target > 0.7' },
          { label: 'Mean complexity', value: '0.41' },
        ],
        outputFiles: [
          { name: `${outDir}/design_0.cif`, kind: 'cif', sizeBytes: 184_000 },
          { name: `${outDir}/design_1.cif`, kind: 'cif', sizeBytes: 178_000 },
          { name: `${outDir}/design_2.cif`, kind: 'cif', sizeBytes: 181_000 },
          { name: `${outDir}/design_3.cif`, kind: 'cif', sizeBytes: 179_000 },
          { name: `${outDir}/trajectories/`, kind: 'txt', sizeBytes: 2_400_000 },
          { name: `${outDir}/summary.csv`, kind: 'csv', sizeBytes: 4_200 },
        ],
        durationSec,
        seed: 42,
        sampleCount: 8,
        metricTrace: [
          { label: 'pLDDT', values: plddtTrace },
          { label: 'pTM', values: ptmTrace },
        ],
      };
    }
    case 'rf3': {
      // 100 residue-level confidence values, mimicking per-residue pLDDT
      const confidenceTrace = Array.from({ length: 100 }, (_, i) => {
        const base = 88 + Math.sin(i / 8) * 6;
        return Math.max(50, Math.min(99, Math.round((base + (Math.random() - 0.5) * 4) * 10) / 10));
      });
      return {
        summary: 'Predicted 1 structure via RF3 (Latest checkpoint). High confidence (pTM > 0.8).',
        metrics: [
          { label: 'pTM', value: '0.86', hint: 'predicted TM-score' },
          { label: 'ipTM', value: '0.82', hint: 'interface pTM' },
          { label: 'Mean pLDDT', value: '87.4', hint: 'confidence' },
          { label: 'Ranking score', value: '0.91' },
          { label: 'Early-stopped', value: 'false' },
        ],
        outputFiles: [
          { name: `${outDir}/model.cif`, kind: 'cif', sizeBytes: 210_000 },
          { name: `${outDir}/confidences.csv`, kind: 'csv', sizeBytes: 12_400 },
          { name: `${outDir}/ranking_scores.csv`, kind: 'csv', sizeBytes: 1_800 },
          { name: `${outDir}/summary_confidences.json`, kind: 'json', sizeBytes: 8_900 },
        ],
        durationSec,
        seed: 0,
        sampleCount: 1,
        confidenceTrace,
      };
    }
    case 'protein_mpnn':
    case 'ligand_mpnn':
    case 'soluble_mpnn': {
      const aaPool =
        modelType === 'soluble_mpnn'
          ? 'ACDEFGHIKLMNPQRSTVWY'
          : modelType === 'ligand_mpnn'
            ? 'ACDEFGHIKLMNPQRSTVWY'
            : 'ACDEFGHIKLMNPQRSTVWY';
      const seqs = Array.from({ length: 4 }, (_, i) => {
        const len = 56 + Math.floor(Math.random() * 16);
        const seq = Array.from(
          { length: len },
          () => aaPool[Math.floor(Math.random() * aaPool.length)],
        ).join('');
        return {
          label: `${modelType}_seq_${i + 1}`,
          sequence: seq,
          description: `T=0.1, sample ${i + 1}, ${len} residues`,
        };
      });
      return {
        summary: `Sampled 4 sequences via ${modelType.replace('_', ' ').toUpperCase()} (legacy weights, T=0.1).`,
        metrics: [
          { label: 'Sequences', value: '4' },
          { label: 'Mean recovery', value: '0.42', hint: 'vs. native' },
          { label: 'Mean scTM', value: '0.71' },
          { label: 'Diversity', value: '0.38' },
          { label: 'Soluble bias', value: modelType === 'soluble_mpnn' ? 'active' : 'n/a' },
        ],
        outputFiles: [
          { name: `${outDir}/seqs.fa`, kind: 'txt', sizeBytes: 3_200 },
          { name: `${outDir}/backbone_with_seq.cif`, kind: 'cif', sizeBytes: 96_000 },
          { name: `${outDir}/scores.csv`, kind: 'csv', sizeBytes: 2_100 },
        ],
        durationSec,
        sampleCount: 4,
        sequences: seqs,
      };
    }
    default:
      return {
        summary: 'Job completed.',
        metrics: [],
        outputFiles: [],
        durationSec,
      };
  }
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
