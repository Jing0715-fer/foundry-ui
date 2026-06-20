import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { AVAILABLE_CHECKPOINTS } from '@/lib/foundry-data';
import type { Checkpoint, ModelType } from '@/lib/types';

// GET /api/models — list all checkpoints (registry + installed flag from db)
export async function GET() {
  // Ensure the db has the registry rows (idempotent upsert)
  for (const c of AVAILABLE_CHECKPOINTS) {
    await db.checkpoint.upsert({
      where: { modelType_name: { modelType: c.modelType, name: c.name } },
      create: { ...c },
      update: {
        variant: c.variant,
        description: c.description,
        size: c.size,
        url: c.url,
      },
    });
  }
  const rows = await db.checkpoint.findMany({ orderBy: [{ modelType: 'asc' }, { name: 'asc' }] });
  return NextResponse.json(rows as Checkpoint[]);
}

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
