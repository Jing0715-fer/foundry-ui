import { NextRequest, NextResponse } from 'next/server';
import type { ModelType } from '@/lib/types';

// POST /api/validate
// Body: { input: string, modelType: ModelType }
// Returns ok=true if JSON parses, else ok=false with the parse error.
export async function POST(req: NextRequest) {
  const { input, modelType } = (await req.json()) as { input: string; modelType: ModelType };

  let trimmed = input.trim();
  if (!trimmed) {
    return NextResponse.json({ ok: false, error: 'Input is empty.' });
  }

  // Try JSON first
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON syntax.', modelType });
  }

  // Light semantic checks
  const issues: string[] = [];

  if (modelType === 'rfd3' || modelType === 'rfd3na') {
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof obj !== 'object' || obj === null) {
      issues.push('Expected a JSON object (or array of objects) with a `components` field.');
    } else {
      const o = obj as Record<string, unknown>;
      if (!o['components']) issues.push('RFD3 input requires a `components` array.');
      if (!o['name']) issues.push('RFD3 input should include a `name` field.');
    }
  } else if (modelType === 'rf3') {
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof obj !== 'object' || obj === null) {
      issues.push('Expected a JSON object (or array of objects) with a `components` field.');
    } else {
      const o = obj as Record<string, unknown>;
      if (!o['components']) issues.push('RF3 input requires a `components` array.');
      const comps = o['components'];
      if (Array.isArray(comps)) {
        for (let i = 0; i < comps.length; i++) {
          const c = comps[i] as Record<string, unknown>;
          if (!c['seq']) issues.push(`components[${i}] is missing a \`seq\` field.`);
        }
      }
    }
  } else if (modelType === 'protein_mpnn' || modelType === 'ligand_mpnn' || modelType === 'soluble_mpnn') {
    // For MPNN the editor stores a JSON object of params; just ensure it parses.
    if (typeof parsed !== 'object' || parsed === null) {
      issues.push('Expected a JSON object of MPNN parameters.');
    }
  }

  if (issues.length > 0) {
    return NextResponse.json({ ok: false, error: issues.join(' '), parsed, modelType });
  }
  return NextResponse.json({ ok: true, parsed, modelType });
}
