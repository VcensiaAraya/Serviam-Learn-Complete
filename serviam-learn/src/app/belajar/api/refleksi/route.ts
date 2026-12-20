import type { NextRequest } from 'next/server';
import { badRequest, fromError, ok, studentApi } from '@/lib/api';

const MAX = 5000;
export const POST = (req: NextRequest) => studentApi(req, async ({ sb, uid, body }) => {
  const { m, c, t, saved } = body as { m?: unknown; c?: unknown; t?: unknown; saved?: unknown };
  if (!Number.isInteger(m) || (m as number) < -1 || (m as number) > 3) return badRequest();
  if (!Array.isArray(c) || c.length !== 5 || c.some((x) => typeof x !== 'boolean')) return badRequest();
  if (!Array.isArray(t) || t.length !== 4 || t.some((x) => typeof x !== 'string' || x.length > MAX)) return badRequest();
  if (typeof saved !== 'boolean' || (saved && (m as number) < 0)) return badRequest();   // original: saving requires a mood
  // saved:true = "Simpan refleksi"; saved:false = the original "Hapus" (blank values, hidden from teachers until saved again)
  const { error } = await sb.from('reflections').upsert({ student_id: uid, mood: (m as number) < 0 ? null : m, checks: c, answers: t, saved_at: saved ? new Date().toISOString() : null }, { onConflict: 'student_id' });
  return error ? fromError(error.message) : ok();
});
