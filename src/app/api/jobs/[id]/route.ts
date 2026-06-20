import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseJob } from '@/lib/job-utils';

// GET /api/jobs/[id]
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await db.job.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json(parseJob(row));
}

// DELETE /api/jobs/[id]
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.job.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
