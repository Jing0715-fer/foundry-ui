import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { AVAILABLE_CHECKPOINTS } from '@/lib/foundry-data';

// POST /api/models/seed — populate the registry (idempotent)
export async function POST() {
  for (const c of AVAILABLE_CHECKPOINTS) {
    await db.checkpoint.upsert({
      where: { modelType_name: { modelType: c.modelType, name: c.name } },
      create: { ...c },
      update: {},
    });
  }
  const count = await db.checkpoint.count();
  return NextResponse.json({ ok: true, count });
}
