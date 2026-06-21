import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseJob, ts } from '@/lib/job-utils';

// POST /api/jobs/[id]/cancel — cancel a queued/running job
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await db.job.findUnique({ where: { id } });
  if (!job) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return NextResponse.json({ error: `cannot cancel job in status: ${job.status}` }, { status: 409 });
  }
  const updated = await db.job.update({
    where: { id },
    data: {
      status: 'cancelled',
      completedAt: new Date(),
      logs: { append: `[${ts()}] ⏹ Job cancelled by user\n` },
    },
  });
  return NextResponse.json(parseJob(updated));
}
