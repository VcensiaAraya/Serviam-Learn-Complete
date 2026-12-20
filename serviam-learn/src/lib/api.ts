import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { sameOrigin } from '@/lib/http';

export type ApiCtx = { sb: SupabaseClient; uid: string; body: Record<string, unknown> };
const json = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Allow-listed, user-facing messages for database errors (never raw DB text). */
export function apiMessage(raw: string): { status: number; message: string } {
  const m = raw.toLowerCase();
  if (m.includes('jawab semua soal')) return { status: 409, message: 'Jawab semua soal terlebih dahulu.' };
  if (m.includes('selesaikan kuis')) return { status: 409, message: 'Selesaikan kuis terlebih dahulu.' };
  if (m.includes('simpan refleksi')) return { status: 409, message: 'Simpan refleksi terlebih dahulu.' };
  if (m.includes('sudah diselesaikan')) return { status: 409, message: 'Kuis sudah diselesaikan.' };
  if (m.includes('kunci jawaban')) return { status: 503, message: 'Kunci jawaban belum dimuat. Hubungi pengelola.' };
  if (/tidak diizinkan|row-level security|permission denied/.test(m)) return { status: 403, message: 'Tidak diizinkan.' };
  if (/check constraint|invalid input/.test(m)) return { status: 400, message: 'Data tidak valid.' };
  return { status: 500, message: 'Terjadi gangguan. Coba lagi.' };
}
export const fromError = (message: string) => { const e = apiMessage(message); return json(e.status, { ok: false, message: e.message }); };
export const ok = (extra: Record<string, unknown> = {}) => json(200, { ok: true, ...extra });
export const badRequest = (message = 'Data tidak valid.') => json(400, { ok: false, message });

/** JSON endpoints for the learning page: same-origin only, signed-in STUDENTS only (role re-checked against the DB). */
export async function studentApi(req: NextRequest, fn: (c: ApiCtx) => Promise<NextResponse>) {
  if (!sameOrigin(req)) return json(403, { ok: false, message: 'Forbidden' });
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json(401, { ok: false, message: 'Silakan masuk kembali.' });
  const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if ((p as { role?: string } | null)?.role !== 'student') return json(403, { ok: false, message: 'Hanya untuk siswa.' });
  let body: Record<string, unknown> = {};
  try { const b = await req.json(); if (b && typeof b === 'object' && !Array.isArray(b)) body = b as Record<string, unknown>; } catch { /* empty body */ }
  try { return await fn({ sb, uid: user.id, body }); } catch { return json(500, { ok: false, message: 'Terjadi gangguan. Coba lagi.' }); }
}
