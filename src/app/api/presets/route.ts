import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import type { ModelType, Preset } from '@/lib/types';

// GET /api/presets?modelType=...
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const modelType = searchParams.get('modelType') as ModelType | null;
  const rows = await db.preset.findMany({
    where: modelType ? { modelType } : undefined,
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json(rows as Preset[]);
}

// POST /api/presets
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    name: string;
    modelType: ModelType;
    description?: string;
    payload: string;
  };
  if (!body.name || !body.modelType || !body.payload) {
    return NextResponse.json({ error: 'name, modelType, payload required' }, { status: 400 });
  }
  const created = await db.preset.create({
    data: {
      name: body.name,
      modelType: body.modelType,
      description: body.description,
      payload: body.payload,
    },
  });
  return NextResponse.json(created as Preset, { status: 201 });
}
