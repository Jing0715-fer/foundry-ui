import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// DELETE /api/models/[id] — uninstall a checkpoint
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.checkpoint.update({ where: { id }, data: { installed: false } });
  return NextResponse.json({ ok: true });
}
