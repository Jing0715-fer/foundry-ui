import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import type { ModelType } from '@/lib/types';
import { getModel } from '@/lib/foundry-data';
import { parseJob, ts } from '@/lib/job-utils';

// GET /api/jobs — list all jobs (newest first)
export async function GET() {
  const rows = await db.job.findMany({ orderBy: { createdAt: 'desc' } });
  return NextResponse.json(rows.map(parseJob));
}

// POST /api/jobs — create a new job (queued, not yet running)
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    modelType: ModelType;
    title: string;
    inputPayload: string;
    cliArgs: string;
    outDir: string;
  };

  if (!body.modelType || !body.title) {
    return NextResponse.json({ error: 'modelType and title required' }, { status: 400 });
  }

  const model = getModel(body.modelType);
  if (!model) {
    return NextResponse.json({ error: `Unknown model type: ${body.modelType}` }, { status: 400 });
  }

  const created = await db.job.create({
    data: {
      modelType: body.modelType,
      title: body.title,
      inputPayload: body.inputPayload ?? '',
      cliArgs: body.cliArgs ?? '',
      outDir: body.outDir || `logs/${body.modelType}/${Date.now()}`,
      status: 'queued',
      progress: 0,
      logs: `[${ts()}] Job queued — model=${model.cliCommand} out_dir=${body.outDir || 'auto'}\n`,
    },
  });

  return NextResponse.json(parseJob(created), { status: 201 });
}
