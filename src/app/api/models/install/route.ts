import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import type { ModelType } from '@/lib/types';

// POST /api/models/install
// Body: { name: string, modelType: ModelType }
// Simulates `foundry install <modelType> --checkpoint-dir <dir>`
export async function POST(req: NextRequest) {
  const { name, modelType } = (await req.json()) as { name: string; modelType: ModelType };
  if (!name || !modelType) {
    return NextResponse.json({ error: 'name and modelType required' }, { status: 400 });
  }

  // Simulate network/install latency
  await new Promise((r) => setTimeout(r, 800));

  const updated = await db.checkpoint.update({
    where: { modelType_name: { modelType, name } },
    data: { installed: true },
  });

  return NextResponse.json({ ok: true, checkpoint: updated });
}
