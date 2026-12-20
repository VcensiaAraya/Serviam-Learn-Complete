import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loadKaryaState, previewKaryaState, renderKaryaPage } from '@/lib/karya';
import { publicUrl } from '@/lib/http';

// The ORIGINAL Karya Ilmiah page (see docs/CONTENT_INTEGRATION.md):
// - Students get their own DB-backed state (RLS: own rows only; answer key never shipped before finish).
// - Teachers get read-only preview mode (empty state, no student data, no answer keys, all /belajar/api/* writes rejected with 403).
const CSP = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'", "img-src 'self' data: https://i.ytimg.com",
  'frame-src https://www.youtube-nocookie.com', "connect-src 'self'", "font-src 'self' data:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'",
].join('; ');

export async function GET(req: NextRequest) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.redirect(publicUrl(req, '/login'));
  const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const role = (p as { role?: string } | null)?.role;
  if (role !== 'student' && role !== 'teacher') return NextResponse.redirect(publicUrl(req, '/login'));
  const state = role === 'teacher' ? previewKaryaState() : await loadKaryaState(sb, user.id);
  const html = renderKaryaPage(state);
  return new NextResponse(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': CSP,
      'x-frame-options': 'SAMEORIGIN',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    },
  });
}
