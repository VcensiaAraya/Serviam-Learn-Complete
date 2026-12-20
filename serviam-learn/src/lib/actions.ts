import { NextResponse, type NextRequest } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { forbidden, go, sameOrigin } from '@/lib/http';
import { ERR, errKey } from '@/lib/messages';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Ctx = { sb: SupabaseClient; user: User; form: FormData };
/** `to` = internal path to land on (success or failure). Exactly one of ok/error is a flash KEY. */
export type Result = { to: string; ok?: string; error?: string };

/** Single-line text field, whitespace-collapsed. */
export const field = (f: FormData, k: string) => String(f.get(k) ?? '').replace(/\s+/g, ' ').trim();
export const fail = (to: string, message: string): Result => ({ to, error: errKey(message) });

/**
 * Wrapper for every mutating route: CSRF (Origin) check, session check, then the action.
 * Real authorization is NEVER decided here — it is enforced by RLS / SECURITY DEFINER functions in the database;
 * handlers only validate input shape and translate errors. Browsers with JS get JSON; plain forms get a redirect.
 */
export async function handle(req: NextRequest, fn: (c: Ctx) => Promise<Result>) {
  if (!sameOrigin(req)) return forbidden();
  const json = (req.headers.get('accept') ?? '').includes('application/json');
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json ? NextResponse.json({ ok: false, error: 'login', message: 'Silakan masuk kembali.' }, { status: 401 }) : go(req, '/login');
  const cl = Number(req.headers.get('content-length') ?? 0);
  if (Number.isFinite(cl) && cl > 10485760 + 262144) {
    const back = req.headers.get('referer') ? new URL(req.headers.get('referer')!).pathname : '/';
    if (json) return NextResponse.json({ ok: false, error: 'file_size', message: ERR.file_size }, { status: 400 });
    return go(req, `${back}?error=file_size`);
  }
  let form: FormData; try { form = await req.formData(); } catch { form = new FormData(); }
  let r: Result;
  try { r = await fn({ sb, user, form }); } catch { r = { to: '/', error: 'failed' }; }
  const q = r.error ? `error=${r.error}` : r.ok ? `ok=${r.ok}` : '';
  const to = r.to + (q ? `?${q}` : '');
  if (json) {
    const status = !r.error ? 200 : r.error === 'forbidden' ? 403 : 400;
    return NextResponse.json({ ok: !r.error, error: r.error, message: r.error ? (ERR[r.error] ?? ERR.failed) : undefined, redirect: r.error ? undefined : to }, { status });
  }
  return go(req, to);
}
/** A write refused by RLS on an ARCHIVED class is reported as "archived" (clearer than "forbidden") — only to viewers who can see the class. */
export async function explain(sb: SupabaseClient, classId: string, r: Result): Promise<Result> {
  if (r.error !== 'forbidden') return r;
  const { data } = await sb.from('classes').select('archived').eq('id', classId).maybeSingle();
  return (data as { archived?: boolean } | null)?.archived ? { ...r, error: 'archived' } : r;
}
export const bad = (to: string): Result => ({ to, error: 'invalid' });
