import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { publicUrl } from '@/lib/http';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from '@/lib/env';

const PUBLIC = (p: string) => p === '/login' || p.startsWith('/auth/');

/**
 * 1) refreshes the session cookie, 2) blocks anonymous access, 3) keeps each role on its own area.
 * The role comes from app_metadata (admin-only). Pages re-check the role against the database (profiles) as well.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const role = (user?.app_metadata as { role?: string } | undefined)?.role === 'teacher' ? 'teacher' : 'student';

  const redirectTo = (to: string) => {
    const r = NextResponse.redirect(publicUrl(request, to));
    response.cookies.getAll().forEach((c) => r.cookies.set(c)); // keep refreshed auth cookies
    return r;
  };

  if (!user && path.startsWith('/api/')) {
    const r = NextResponse.json({ ok: false, error: 'login', message: 'Silakan masuk kembali.' }, { status: 401 });
    response.cookies.getAll().forEach((c) => r.cookies.set(c)); return r;
  }
  if (!user && request.method !== 'GET' && !PUBLIC(path) && (request.headers.get('accept') ?? '').includes('application/json')) {
    const r = NextResponse.json({ ok: false, error: 'login', message: 'Silakan masuk kembali.' }, { status: 401 });
    response.cookies.getAll().forEach((c) => r.cookies.set(c)); return r;
  }
  if (!user) return PUBLIC(path) || path === '/' ? (path === '/' ? redirectTo('/login') : response) : redirectTo('/login');
  const home = role === 'teacher' ? '/guru' : '/siswa';
  if (path === '/login' || path === '/') return redirectTo(home);
  if (path.startsWith('/guru') && role !== 'teacher') return redirectTo('/siswa');
  if (path.startsWith('/siswa') && role !== 'student') return redirectTo('/guru');
  return response;
}
