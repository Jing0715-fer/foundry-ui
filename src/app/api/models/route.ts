import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { AVAILABLE_CHECKPOINTS } from '@/lib/foundry-data';
import type { Checkpoint, ModelType } from '@/lib/types';

// GET /api/models — list all checkpoints (registry + installed flag from db)
export async function GET() {
  // Ensure the db has the registry rows (idempotent upsert).
  // Wrap in try/catch: in some sandboxed environments the SQLite file may be
  // briefly read-only (e.g. after a Kata memory-pressure event). We don't want
  // a transient write failure to 500 the entire list endpoint — instead we
  // log and fall through to the read-only findMany below, which serves the
  // last-known-good state.
  try {
    for (const c of AVAILABLE_CHECKPOINTS) {
      try {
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
      } catch (err) {
        // Single-row upsert failure shouldn't abort the whole loop.
        console.error('[/api/models] upsert failed for', c.name, err);
      }
    }
  } catch (err) {
    // Whole upsert phase failed (DB locked / read-only). Log and continue.
    console.error('[/api/models] upsert loop failed, serving cached rows:', err);
  }

  let rows: Checkpoint[] = [];
  try {
    rows = (await db.checkpoint.findMany({
      orderBy: [{ modelType: 'asc' }, { name: 'asc' }],
    })) as Checkpoint[];
  } catch (err) {
    console.error('[/api/models] findMany failed:', err);
    // Last-resort fallback: return the static registry so the UI still works.
    rows = AVAILABLE_CHECKPOINTS.map((c) => ({
      ...c,
      id: `${c.modelType}_${c.name}`,
      installed: false,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    })) as Checkpoint[];
  }
  return NextResponse.json(rows);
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
