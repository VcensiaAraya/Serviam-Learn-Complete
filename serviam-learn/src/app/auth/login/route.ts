import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { forbidden, go, sameOrigin } from '@/lib/http';
import { homeFor, type Role } from '@/lib/auth';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return forbidden();
  const form = await req.formData();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!email || !password || email.length > 254 || password.length > 200) return go(req, '/login?error=kosong');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const badCreds = !error || error.status === 400 || error.status === 401 || /invalid/i.test(error.message);
    return go(req, badCreds ? '/login?error=salah' : '/login?error=layanan');
  }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  if (!profile) { await supabase.auth.signOut(); return go(req, '/login?error=profil'); }
  return go(req, homeFor((profile as { role: Role }).role));
}
export const GET = () => new NextResponse('Method Not Allowed', { status: 405 });
